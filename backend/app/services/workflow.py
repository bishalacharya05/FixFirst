"""Status flow, supports, merging and assignment. All rules live here, not in the routes."""

from datetime import UTC, datetime

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.orm import Session

from app.models import Assignment, Report, Role, Status, StatusHistory, Support, User

ORDER = [Status.reported, Status.verified, Status.in_progress, Status.fixed]


class WorkflowError(ValueError):
    """A rule was broken. The message is safe to show to users. `code` is the HTTP status."""

    def __init__(self, message: str, code: int = 409) -> None:
        super().__init__(message)
        self.code = code


def now() -> datetime:
    return datetime.now(UTC)


def _ensure_open(report: Report) -> None:
    if report.merged_into_id is not None:
        raise WorkflowError(f"This report was merged into #{report.merged_into_id}")


# ---------- status ----------

def change_status(db: Session, report: Report, to: Status, by: User, note: str = "") -> None:
    """Move a report one or more steps forward. Never backwards; history is always written."""
    _ensure_open(report)
    if to == report.status:
        raise WorkflowError(f"The report is already {to.value.replace('_', ' ')}")
    if ORDER.index(to) < ORDER.index(report.status):
        raise WorkflowError("Status can only move forward (reported → verified → in progress → fixed)")
    db.add(StatusHistory(report_id=report.id, from_status=report.status, to_status=to, changed_by=by.id, note=note))
    report.status = to
    if to == Status.fixed:
        report.fixed_at = now()
        # Fixing closes any open assignment.
        db.execute(
            update(Assignment)
            .where(Assignment.report_id == report.id, Assignment.completed_at.is_(None))
            .values(completed_at=now())
        )


def add_note(db: Session, report: Report, by: User, note: str) -> None:
    """History entry without a status change (merges, assignments)."""
    db.add(
        StatusHistory(report_id=report.id, from_status=report.status, to_status=report.status, changed_by=by.id, note=note)
    )


# ---------- supports ----------

def recount_supporters(db: Session, report_id: int) -> None:
    count = select(func.count()).select_from(Support).where(Support.report_id == report_id).scalar_subquery()
    db.execute(update(Report).where(Report.id == report_id).values(supporter_count=count))


def support(db: Session, report: Report, user: User) -> None:
    """Idempotent: supporting twice is fine (unique per user and report)."""
    _ensure_open(report)
    if report.reporter_id == user.id:
        raise WorkflowError("You reported this problem, so you already follow it", 400)
    if report.status == Status.fixed:
        raise WorkflowError("This problem is already fixed")
    exists = db.scalar(select(Support.id).where(Support.user_id == user.id, Support.report_id == report.id))
    if not exists:
        db.add(Support(user_id=user.id, report_id=report.id))
        db.flush()
        recount_supporters(db, report.id)


def unsupport(db: Session, report: Report, user: User) -> None:
    db.execute(delete(Support).where(Support.user_id == user.id, Support.report_id == report.id))
    recount_supporters(db, report.id)


# ---------- merge ----------

def merge(db: Session, duplicate: Report, into: Report, by: User) -> None:
    """Fold a duplicate into another report: its supporters (and reporter) now support the target."""
    if duplicate.id == into.id:
        raise WorkflowError("A report can't be merged into itself", 400)
    _ensure_open(duplicate)
    if into.merged_into_id is not None:
        raise WorkflowError(f"Report #{into.id} was itself merged into #{into.merged_into_id}; merge into that one")
    if into.status == Status.fixed:
        raise WorkflowError(f"Report #{into.id} is already fixed")

    # Everyone who backed the duplicate, plus its reporter, now supports the target
    # (except the target's own reporter). ON CONFLICT-free: filter existing first.
    backers = set(db.scalars(select(Support.user_id).where(Support.report_id == duplicate.id)))
    backers.add(duplicate.reporter_id)
    backers.discard(into.reporter_id)
    already = set(db.scalars(select(Support.user_id).where(Support.report_id == into.id)))
    new = sorted(backers - already)
    if new:
        db.execute(insert(Support), [{"user_id": u, "report_id": into.id} for u in new])

    duplicate.merged_into_id = into.id
    db.execute(
        update(Assignment)
        .where(Assignment.report_id == duplicate.id, Assignment.completed_at.is_(None))
        .values(completed_at=now())
    )
    add_note(db, duplicate, by, f"Merged into report #{into.id} as a duplicate")
    add_note(db, into, by, f"Report #{duplicate.id} merged into this one")
    db.flush()
    recount_supporters(db, into.id)


# ---------- assignment ----------

def active_assignment(db: Session, report_id: int) -> Assignment | None:
    return db.scalar(select(Assignment).where(Assignment.report_id == report_id, Assignment.completed_at.is_(None)))


def assign(db: Session, report: Report, worker: User, by: User, note: str = "") -> Assignment:
    """Give the job to a field worker. A verified report moves to in progress."""
    _ensure_open(report)
    if worker.role != Role.worker:
        raise WorkflowError("Jobs can only be assigned to field workers", 400)
    if report.status not in (Status.verified, Status.in_progress):
        raise WorkflowError("Verify the report before assigning it" if report.status == Status.reported else "This report is already fixed")

    current = active_assignment(db, report.id)
    if current and current.worker_id == worker.id:
        raise WorkflowError(f"Already assigned to {worker.full_name}")
    if current:  # reassignment: close the old one
        current.completed_at = now()
        db.flush()

    job = Assignment(report_id=report.id, worker_id=worker.id, assigned_by=by.id, note=note)
    db.add(job)
    if report.status == Status.verified:
        change_status(db, report, Status.in_progress, by, f"Assigned to {worker.full_name}")
    else:
        add_note(db, report, by, f"Reassigned to {worker.full_name}")
    db.flush()
    return job
