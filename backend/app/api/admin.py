from datetime import UTC, date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, select

from app.api.reports import get_report_or_404, to_detail, to_summary
from app.api.worker import to_job
from app.core.deps import DB, AdminUser
from app.core.rate_limit import limiter, user_or_ip
from app.core.security import hash_password, is_demo_email
from app.models import Assignment, Category, Report, Role, Status, User
from app.schemas.report import ReportDetail
from app.schemas.user import UserOut, UserPublic, WorkerCreateIn
from app.schemas.workflow import (
    AdminReportPage,
    AdminReportRow,
    AssignIn,
    CategoryCount,
    MergeIn,
    StatsOut,
    StatusChangeIn,
    WeekPoint,
    WorkerOverview,
)
from app.services import priority, workflow

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/users", response_model=list[UserOut])
def list_users(_: AdminUser, db: DB, role: Role | None = None) -> list[User]:
    """Admin only. Used to pick a field worker when assigning a job."""
    q = select(User).order_by(User.id)
    if role:
        q = q.where(User.role == role)
    return list(db.scalars(q))


# Fix-first order: open reports by priority score (highest first), fixed ones last.
QUEUE_ORDER = (
    (Report.status == Status.fixed).asc(),
    priority.sql_score().desc(),
    Report.created_at.asc(),
    Report.id.asc(),
)


@router.get("/workers", response_model=list[WorkerOverview])
def list_workers(_: AdminUser, db: DB) -> list[WorkerOverview]:
    """Every field worker with their open jobs and how many they've finished."""
    workers = list(db.scalars(select(User).where(User.role == Role.worker).order_by(User.full_name, User.id)))
    ids = [w.id for w in workers]
    open_jobs: dict[int, list[Assignment]] = {i: [] for i in ids}
    done: dict[int, int] = {}
    if ids:
        for a in db.scalars(
            select(Assignment)
            .where(Assignment.worker_id.in_(ids), Assignment.completed_at.is_(None))
            .order_by(Assignment.assigned_at)
        ):
            open_jobs[a.worker_id].append(a)
        done = dict(
            db.execute(
                select(Assignment.worker_id, func.count())
                .where(Assignment.worker_id.in_(ids), Assignment.completed_at.is_not(None))
                .group_by(Assignment.worker_id)
            ).all()
        )
    return [
        WorkerOverview(
            worker=UserOut.model_validate(w),
            open_jobs=[to_job(a, db) for a in open_jobs[w.id]],
            done_jobs=done.get(w.id, 0),
        )
        for w in workers
    ]


@router.post("/workers", response_model=UserOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/hour", key_func=user_or_ip)
def create_worker(request: Request, body: WorkerCreateIn, admin: AdminUser, db: DB) -> User:
    """Create a field-worker account. The admin gives the worker the temporary password;
    the worker logs in with their own email and should change it (POST /api/auth/change-password)."""
    if is_demo_email(body.email):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This email domain is reserved for demo accounts")
    if db.scalar(select(User.id).where(User.email == body.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    worker = User(
        email=body.email,
        full_name=body.full_name,
        password_hash=hash_password(body.password),
        role=Role.worker,
        created_by=admin.id,
    )
    db.add(worker)
    db.commit()
    db.refresh(worker)
    return worker


@router.get("/reports", response_model=AdminReportPage)
def admin_reports(
    _: AdminUser,
    db: DB,
    status_: Annotated[list[Status] | None, Query(alias="status")] = None,
    category: Annotated[list[Category] | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AdminReportPage:
    """The admin queue. Merged duplicates are hidden."""
    where = [Report.merged_into_id.is_(None)]
    if status_:
        where.append(Report.status.in_(status_))
    if category:
        where.append(Report.category.in_(category))
    total = db.scalar(select(func.count()).select_from(Report).where(*where)) or 0
    rows = list(
        db.scalars(
            select(Report)
            .where(*where)
            .order_by(*QUEUE_ORDER)
            .limit(limit)
            .offset(offset)
        )
    )
    ids = [r.id for r in rows]
    assignees = {
        a.report_id: a.worker
        for a in db.scalars(select(Assignment).where(Assignment.report_id.in_(ids), Assignment.completed_at.is_(None)))
    } if ids else {}
    items = [
        AdminReportRow(
            **to_summary(r).model_dump(),
            assignee=UserPublic.model_validate(assignees[r.id]) if r.id in assignees else None,
        )
        for r in rows
    ]
    return AdminReportPage(items=items, total=total, limit=limit, offset=offset)


@router.patch("/reports/{report_id}/status", response_model=ReportDetail)
def set_status(report_id: int, body: StatusChangeIn, admin: AdminUser, db: DB) -> ReportDetail:
    report = get_report_or_404(db, report_id)
    workflow.change_status(db, report, body.status, admin, body.note)
    db.commit()
    db.refresh(report)
    return to_detail(report, db)


@router.post("/reports/{report_id}/assign", response_model=ReportDetail)
def assign_report(report_id: int, body: AssignIn, admin: AdminUser, db: DB) -> ReportDetail:
    report = get_report_or_404(db, report_id)
    worker = db.get(User, body.worker_id)
    if worker is None:
        raise HTTPException(404, "Worker not found")
    workflow.assign(db, report, worker, admin, body.note)
    db.commit()
    db.refresh(report)
    return to_detail(report, db)


@router.post("/reports/{report_id}/merge", response_model=ReportDetail)
def merge_report(report_id: int, body: MergeIn, admin: AdminUser, db: DB) -> ReportDetail:
    """Merge this report (the duplicate) into `into_id`. Returns the target report."""
    duplicate = get_report_or_404(db, report_id)
    target = db.get(Report, body.into_id)
    if target is None:
        raise HTTPException(404, f"Report #{body.into_id} not found")
    workflow.merge(db, duplicate, target, admin)
    db.commit()
    db.refresh(target)
    return to_detail(target, db)


WEEKS = 8


@router.get("/stats", response_model=StatsOut)
def stats(_: AdminUser, db: DB) -> StatsOut:
    """Numbers for the admin dashboard charts. Merged duplicates are left out of every count."""
    live = Report.merged_into_id.is_(None)
    by_status = {s.value: 0 for s in Status}
    for st, n in db.execute(select(Report.status, func.count()).where(live).group_by(Report.status)):
        by_status[st.value] = n
    open_total = sum(n for s, n in by_status.items() if s != Status.fixed.value)

    now = datetime.now(UTC)
    fixed_30 = db.scalar(
        select(func.count()).select_from(Report).where(live, Report.fixed_at >= now - timedelta(days=30))
    ) or 0
    avg_secs = db.scalar(
        select(func.avg(func.extract("epoch", Report.fixed_at - Report.created_at))).where(
            live, Report.status == Status.fixed, Report.fixed_at.is_not(None)
        )
    )
    merged_total = db.scalar(select(func.count()).select_from(Report).where(Report.merged_into_id.is_not(None))) or 0

    by_cat = [
        CategoryCount(category=c.value, count=n)
        for c, n in db.execute(
            select(Report.category, func.count())
            .where(live, Report.status != Status.fixed)
            .group_by(Report.category)
            .order_by(func.count().desc())
        )
    ]

    # Weekly reported vs fixed for the last 8 weeks (weeks start on Monday, UTC).
    this_monday = (now - timedelta(days=now.weekday())).date()
    weeks = [this_monday - timedelta(weeks=i) for i in range(WEEKS - 1, -1, -1)]
    start = datetime.combine(weeks[0], datetime.min.time(), tzinfo=UTC)

    def weekly_counts(col) -> dict[date, int]:
        wk = func.date_trunc("week", func.timezone("UTC", col))
        rows = db.execute(select(wk, func.count()).where(live, col >= start).group_by(wk))
        return {w.date(): n for w, n in rows}

    reported, fixed = weekly_counts(Report.created_at), weekly_counts(Report.fixed_at)
    weekly = [WeekPoint(week_start=w, reported=reported.get(w, 0), fixed=fixed.get(w, 0)) for w in weeks]

    top = db.scalars(
        select(Report).where(live, Report.status != Status.fixed).order_by(*QUEUE_ORDER).limit(5)
    )
    return StatsOut(
        by_status=by_status,
        open_total=open_total,
        fixed_last_30_days=fixed_30,
        avg_days_to_fix=round(avg_secs / 86400, 1) if avg_secs is not None else None,
        merged_total=merged_total,
        open_by_category=by_cat,
        weekly=weekly,
        top_priority=[to_summary(r) for r in top],
    )
