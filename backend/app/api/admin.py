from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import case, func, select

from app.api.reports import get_report_or_404, to_detail, to_summary
from app.core.deps import DB, AdminUser
from app.models import Assignment, Category, Report, Role, Status, User
from app.schemas.report import ReportDetail
from app.schemas.user import UserOut, UserPublic
from app.schemas.workflow import AdminReportPage, AdminReportRow, AssignIn, MergeIn, StatusChangeIn
from app.services import workflow

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/users", response_model=list[UserOut])
def list_users(_: AdminUser, db: DB, role: Role | None = None) -> list[User]:
    """Admin only. Used to pick a field worker when assigning a job."""
    q = select(User).order_by(User.id)
    if role:
        q = q.where(User.role == role)
    return list(db.scalars(q))


# Open work first, in flow order; then most severe, most supported, oldest.
STATUS_RANK = case(
    {Status.reported: 0, Status.verified: 1, Status.in_progress: 2, Status.fixed: 3}, value=Report.status
)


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
            .order_by(STATUS_RANK, Report.severity.desc(), Report.supporter_count.desc(), Report.created_at)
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
            reporter=UserPublic.model_validate(r.reporter),
            assignee=UserPublic.model_validate(assignees[r.id]) if r.id in assignees else None,
            address_hint=r.address_hint,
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
