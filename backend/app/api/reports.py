from typing import Annotated

from enum import Enum

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.exceptions import RequestValidationError
from geoalchemy2 import Geography, WKTElement
from pydantic import ValidationError
from sqlalchemy import cast, func, select

from app.core.deps import DB, ResidentUser
from app.core.rate_limit import REPORT_LIMIT, limiter, user_or_ip
from app.models import Category, Photo, PhotoKind, Report, Status, StatusHistory
from app.schemas.report import ReportCreate, ReportDetail, ReportPage, ReportSummary
from app.services.ai import AISuggestion
from app.services.images import MAX_UPLOAD_BYTES, ImageTooLarge, InvalidImage, clean_image
from app.services.storage import PhotoStorage, StorageError, get_storage

router = APIRouter(prefix="/api", tags=["reports"])


def to_summary(r: Report) -> ReportSummary:
    out = ReportSummary.model_validate(r)
    first = next((p for p in r.photos if p.kind == PhotoKind.report), None)
    out.thumbnail_url = first.url if first else None
    return out


def to_detail(r: Report) -> ReportDetail:
    out = ReportDetail.model_validate(r)
    out.thumbnail_url = r.photos[0].url if r.photos else None
    return out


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
    return to_detail(report)


class SortBy(str, Enum):
    newest = "newest"
    oldest = "oldest"
    severity = "severity"
    supporters = "supporters"


SORTS = {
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
    return ReportPage(items=[to_summary(r) for r in rows], total=total, limit=limit, offset=offset)


@router.get("/reports/{report_id}", response_model=ReportDetail)
def get_report(report_id: int, db: DB) -> ReportDetail:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found")
    return to_detail(report)


@router.get("/me/reports", response_model=list[ReportSummary])
def my_reports(user: ResidentUser, db: DB) -> list[ReportSummary]:
    rows = db.scalars(select(Report).where(Report.reporter_id == user.id).order_by(Report.created_at.desc()))
    return [to_summary(r) for r in rows]
