from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select

from app.api.reports import read_photo, storage_dep, to_detail, to_summary
from app.core.deps import DB, WorkerUser
from app.models import Assignment, Photo, PhotoKind, Status, User
from app.schemas.report import ReportDetail
from app.schemas.user import UserPublic
from app.schemas.workflow import JobReport, WorkerJob
from app.services import workflow
from app.services.storage import PhotoStorage, StorageError

router = APIRouter(prefix="/api/worker", tags=["worker"])


def to_job(a: Assignment, db: DB) -> WorkerJob:
    r = a.report
    assigner = db.get(User, a.assigned_by) if a.assigned_by else None
    return WorkerJob(
        assignment_id=a.id,
        note=a.note,
        assigned_at=a.assigned_at,
        completed_at=a.completed_at,
        assigned_by=UserPublic.model_validate(assigner) if assigner else None,
        report=JobReport(**to_summary(r).model_dump(), description=r.description, address_hint=r.address_hint),
    )


@router.get("/jobs", response_model=list[WorkerJob])
def my_jobs(user: WorkerUser, db: DB, include_done: bool = False) -> list[WorkerJob]:
    """Jobs assigned to me: open ones first (oldest first), then recently completed."""
    q = select(Assignment).where(Assignment.worker_id == user.id)
    if not include_done:
        q = q.where(Assignment.completed_at.is_(None))
    q = q.order_by(Assignment.completed_at.is_not(None), Assignment.completed_at.desc(), Assignment.assigned_at)
    return [to_job(a, db) for a in db.scalars(q.limit(100))]


@router.post("/jobs/{assignment_id}/complete", response_model=ReportDetail)
def complete_job(
    assignment_id: int,
    user: WorkerUser,
    db: DB,
    storage: Annotated[PhotoStorage, Depends(storage_dep)],
    photo: Annotated[UploadFile, File(description="Proof of the fix: JPEG, PNG or WebP, max 5 MB")],
    note: Annotated[str, Form(max_length=500)] = "",
) -> ReportDetail:
    """Upload proof of the fix and mark the report fixed."""
    job = db.get(Assignment, assignment_id)
    if job is None or job.worker_id != user.id:
        raise HTTPException(404, "Job not found")  # don't reveal other workers' jobs
    if job.completed_at is not None:
        raise HTTPException(409, "This job is already closed")
    report = job.report
    if report.status != Status.in_progress:
        raise HTTPException(409, "Only jobs in progress can be marked fixed")

    image = read_photo(photo)
    try:
        stored = storage.upload(image, folder="fixfirst/proof")
    except StorageError as exc:
        raise HTTPException(502, "Could not save the photo. Please try again.") from exc
    try:
        db.add(Photo(report_id=report.id, uploaded_by=user.id, kind=PhotoKind.proof, url=stored.url,
                     cloudinary_public_id=stored.public_id))
        workflow.change_status(db, report, Status.fixed, user, note.strip() or "Fixed, proof photo uploaded")
        db.commit()
    except Exception:
        db.rollback()
        storage.delete(stored.public_id)
        raise
    db.refresh(report)
    return to_detail(report, db)
