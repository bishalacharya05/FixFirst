from enum import Enum
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.exceptions import RequestValidationError
from geoalchemy2 import Geography, WKTElement
from pydantic import ValidationError
from sqlalchemy import cast, func, select, union

from app.core.deps import DB, OptionalUser, ResidentUser
from app.core.rate_limit import REPORT_LIMIT, limiter, user_or_ip
from app.models import Category, Comment, Photo, PhotoKind, Report, Role, Status, StatusHistory, Support, User
from app.schemas.report import (
    DuplicateOut,
    PriorityOut,
    PublicStats,
    ReportCreate,
    ReportDetail,
    ReportPage,
    ReportSummary,
)
from app.services import priority, workflow
from app.services.ai import AISuggestion
from app.services.duplicates import DUPLICATE_RADIUS_M, find_duplicates
from app.services.images import MAX_UPLOAD_BYTES, ImageTooLarge, InvalidImage, clean_image
from app.services.storage import PhotoStorage, StorageError, get_storage

router = APIRouter(prefix="/api", tags=["reports"])


def priority_out(r: Report) -> PriorityOut:
    return PriorityOut(**priority.for_report(r).__dict__)


def to_summary(r: Report) -> ReportSummary:
    out = ReportSummary.model_validate(r)
    first = next((p for p in r.photos if p.kind == PhotoKind.report), None)
    out.thumbnail_url = first.url if first else None
    out.priority = priority_out(r)
    return out


def to_detail(r: Report, db: DB | None = None, viewer: User | None = None) -> ReportDetail:
    out = ReportDetail.model_validate(r)
    first = next((p for p in r.photos if p.kind == PhotoKind.report), None)
    out.thumbnail_url = first.url if first else None
    out.priority = priority_out(r)
    if db is not None:
        out.is_assigned = workflow.active_assignment(db, r.id) is not None
        if viewer is not None:
            out.viewer_supports = (
                db.scalar(select(Support.id).where(Support.user_id == viewer.id, Support.report_id == r.id)) is not None
            )
    return out


def get_report_or_404(db: DB, report_id: int) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found")
    return report


def read_photo(photo: UploadFile) -> bytes:
    """Read the upload, refusing to buffer more than the size limit."""
    data = photo.file.read(MAX_UPLOAD_BYTES + 1)
    try:
        return clean_image(data)
    except ImageTooLarge as exc:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, str(exc)) from exc
    except InvalidImage as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc


def storage_dep() -> PhotoStorage:
    try:
        return get_storage()
    except StorageError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Photo uploads are not available right now") from exc


@router.post("/reports", response_model=ReportDetail, status_code=status.HTTP_201_CREATED)
@limiter.limit(REPORT_LIMIT, key_func=user_or_ip)
def create_report(
    request: Request,
    user: ResidentUser,
    db: DB,
    storage: Annotated[PhotoStorage, Depends(storage_dep)],
    title: Annotated[str, Form()],
    category: Annotated[Category, Form()],
    severity: Annotated[int, Form()],
    latitude: Annotated[float, Form()],
    longitude: Annotated[float, Form()],
    photo: Annotated[UploadFile, File(description="JPEG, PNG or WebP, max 5 MB")],
    description: Annotated[str, Form()] = "",
    address_hint: Annotated[str | None, Form()] = None,
    ai_suggestion: Annotated[
        str | None, Form(description="JSON of the AI suggestion the user started from, if any")
    ] = None,
    force: Annotated[bool, Form(description="Submit even if a similar report is nearby")] = False,
) -> ReportDetail:
    try:
        form = ReportCreate(
            title=title, description=description, category=category, severity=severity,
            latitude=latitude, longitude=longitude, address_hint=address_hint,
        )
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_url=False)) from exc
    ai_data = None
    if ai_suggestion:
        try:
            ai_data = AISuggestion.model_validate_json(ai_suggestion).model_dump(mode="json")
        except ValidationError as exc:
            raise HTTPException(422, "ai_suggestion is not a valid suggestion") from exc

    # Checked before the upload so we don't store photos for refused duplicates.
    if not force:
        dups = find_duplicates(db, form.category, form.latitude, form.longitude)
        if dups:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail={
                    "message": f"A similar report is already open within {DUPLICATE_RADIUS_M} m. "
                    "Support it instead, or confirm yours is a different problem.",
                    "duplicates": [dup_out(r, d).model_dump(mode="json") for r, d in dups],
                },
            )
    image = read_photo(photo)
    try:
        stored = storage.upload(image, folder="fixfirst/reports")
    except StorageError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not save the photo. Please try again.") from exc

    report = Report(
        reporter_id=user.id,
        title=form.title,
        description=form.description,
        category=form.category,
        severity=form.severity,
        status=Status.reported,
        location=WKTElement(f"POINT({form.longitude} {form.latitude})", srid=4326),
        address_hint=form.address_hint or None,
        ai_suggested=ai_data,
    )
    report.photos.append(
        Photo(uploaded_by=user.id, kind=PhotoKind.report, url=stored.url, cloudinary_public_id=stored.public_id)
    )
    report.history.append(StatusHistory(from_status=None, to_status=Status.reported, changed_by=user.id, note=""))
    try:
        db.add(report)
        db.commit()
    except Exception:
        db.rollback()
        storage.delete(stored.public_id)  # don't leave an orphan photo behind
        raise
    db.refresh(report)
    return to_detail(report, db, user)


class SortBy(str, Enum):
    newest = "newest"
    oldest = "oldest"
    severity = "severity"
    supporters = "supporters"
    priority = "priority"


SORTS = {
    SortBy.priority: (priority.sql_score().desc(), Report.created_at.asc()),
    SortBy.newest: (Report.created_at.desc(),),
    SortBy.oldest: (Report.created_at.asc(),),
    SortBy.severity: (Report.severity.desc(), Report.created_at.desc()),
    SortBy.supporters: (Report.supporter_count.desc(), Report.created_at.desc()),
}


def parse_bbox(bbox: str) -> tuple[float, float, float, float]:
    """"minLng,minLat,maxLng,maxLat" (the order Leaflet's toBBoxString() uses)."""
    try:
        min_lng, min_lat, max_lng, max_lat = (float(x) for x in bbox.split(","))
    except ValueError:
        raise HTTPException(422, "bbox must be 'minLng,minLat,maxLng,maxLat'") from None
    if not (-180 <= min_lng <= max_lng <= 180 and -90 <= min_lat <= max_lat <= 90):
        raise HTTPException(422, "bbox is out of range or min > max")
    return min_lng, min_lat, max_lng, max_lat


@router.get("/reports", response_model=ReportPage)
def list_reports(
    db: DB,
    viewer: OptionalUser,
    category: Annotated[list[Category] | None, Query()] = None,
    status_: Annotated[list[Status] | None, Query(alias="status")] = None,
    min_severity: Annotated[int, Query(ge=1, le=5)] = 1,
    bbox: Annotated[str | None, Query(description="minLng,minLat,maxLng,maxLat")] = None,
    sort: SortBy = SortBy.newest,
    limit: Annotated[int, Query(ge=1, le=500)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ReportPage:
    """Public list for the map and list views. Merged duplicates are hidden."""
    where = [Report.merged_into_id.is_(None), Report.severity >= min_severity]
    if category:
        where.append(Report.category.in_(category))
    if status_:
        where.append(Report.status.in_(status_))
    if bbox:
        min_lng, min_lat, max_lng, max_lat = parse_bbox(bbox)
        envelope = cast(func.ST_MakeEnvelope(min_lng, min_lat, max_lng, max_lat, 4326), Geography)
        where.append(func.ST_Intersects(Report.location, envelope))  # uses the GiST index

    total = db.scalar(select(func.count()).select_from(Report).where(*where)) or 0
    rows = db.scalars(select(Report).where(*where).order_by(*SORTS[sort], Report.id.desc()).limit(limit).offset(offset))
    items = [to_summary(r) for r in rows]
    if viewer is not None and items:
        supported = set(
            db.scalars(
                select(Support.report_id).where(Support.user_id == viewer.id, Support.report_id.in_([i.id for i in items]))
            )
        )
        for i in items:
            i.viewer_supports = i.id in supported
    return ReportPage(items=items, total=total, limit=limit, offset=offset)


@router.get("/stats", response_model=PublicStats)
def public_stats(db: DB) -> PublicStats:
    """Public community impact numbers for the homepage (no login, no personal data)."""
    open_reports = Report.merged_into_id.is_(None)
    counts = db.execute(
        select(
            func.count(),
            func.count().filter(Report.status == Status.fixed),
            func.count().filter(Report.status == Status.in_progress),
        ).where(open_reports)
    ).one()
    participants = union(
        select(Report.reporter_id.label("user_id")),
        select(Support.user_id),
        select(Comment.user_id),
    ).subquery()
    citizens = db.scalar(
        select(func.count()).select_from(participants).join(User, User.id == participants.c.user_id)
        .where(User.role == Role.resident)
    )
    return PublicStats(total_reports=counts[0], fixed=counts[1], in_progress=counts[2], active_citizens=citizens or 0)


def dup_out(r: Report, distance_m: float) -> DuplicateOut:
    return DuplicateOut(**to_summary(r).model_dump(), distance_m=round(distance_m, 1))


@router.get("/reports/duplicates", response_model=list[DuplicateOut])
def check_duplicates(
    db: DB,
    category: Category,
    latitude: Annotated[float, Query(ge=-90, le=90)],
    longitude: Annotated[float, Query(ge=-180, le=180)],
    exclude_id: int | None = None,
) -> list[DuplicateOut]:
    """Open reports of the same category within 100 m, nearest first."""
    return [dup_out(r, d) for r, d in find_duplicates(db, category, latitude, longitude, exclude_id=exclude_id)]


@router.get("/reports/{report_id}", response_model=ReportDetail)
def get_report(report_id: int, db: DB, viewer: OptionalUser) -> ReportDetail:
    return to_detail(get_report_or_404(db, report_id), db, viewer)


@router.post("/reports/{report_id}/support", response_model=ReportDetail)
def support_report(report_id: int, user: ResidentUser, db: DB) -> ReportDetail:
    """Support (and follow) a report. Safe to call twice."""
    report = get_report_or_404(db, report_id)
    workflow.support(db, report, user)
    db.commit()
    db.refresh(report)
    return to_detail(report, db, user)


@router.delete("/reports/{report_id}/support", response_model=ReportDetail)
def unsupport_report(report_id: int, user: ResidentUser, db: DB) -> ReportDetail:
    report = get_report_or_404(db, report_id)
    workflow.unsupport(db, report, user)
    db.commit()
    db.refresh(report)
    return to_detail(report, db, user)


@router.get("/me/reports", response_model=list[ReportSummary])
def my_reports(user: ResidentUser, db: DB) -> list[ReportSummary]:
    rows = db.scalars(select(Report).where(Report.reporter_id == user.id).order_by(Report.created_at.desc()))
    return [to_summary(r) for r in rows]


@router.get("/me/following", response_model=list[ReportSummary])
def my_following(user: ResidentUser, db: DB) -> list[ReportSummary]:
    """Reports I support (support = follow)."""
    rows = db.scalars(
        select(Report).join(Support, Support.report_id == Report.id).where(Support.user_id == user.id)
        .order_by(Support.created_at.desc())
    )
    return [to_summary(r) for r in rows]
