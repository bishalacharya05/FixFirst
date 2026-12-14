"""Duplicate detection: same category, within 50 m, not fixed, not merged."""

from geoalchemy2 import Geography
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session

from app.models import Category, Report, Status

DUPLICATE_RADIUS_M = 50


def point(lat: float, lng: float):
    return cast(func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326), Geography)


def find_duplicates(
    db: Session,
    category: Category,
    lat: float,
    lng: float,
    *,
    radius_m: float = DUPLICATE_RADIUS_M,
    exclude_id: int | None = None,
    limit: int = 5,
) -> list[tuple[Report, float]]:
    """Open reports of the same category near a point, nearest first, with distance in metres."""
    here = point(lat, lng)
    distance = func.ST_Distance(Report.location, here)
    q = (
        select(Report, distance.label("distance_m"))
        .where(
            Report.category == category,
            Report.status != Status.fixed,
            Report.merged_into_id.is_(None),
            func.ST_DWithin(Report.location, here, radius_m),  # geography: metres, uses GiST index
        )
        .order_by(distance, Report.id)
        .limit(limit)
    )
    if exclude_id is not None:
        q = q.where(Report.id != exclude_id)
    return [(r, float(d)) for r, d in db.execute(q).all()]
