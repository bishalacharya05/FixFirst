from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.models import Category, PhotoKind, Status
from app.schemas.user import UserPublic

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class ReportCreate(BaseModel):
    """Form fields sent with the photo (multipart/form-data)."""

    title: Title
    description: Note = ""
    category: Category
    severity: int = Field(ge=1, le=5)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    address_hint: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None


class PhotoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: PhotoKind
    url: str
    created_at: datetime


class HistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_status: Status | None
    to_status: Status
    note: str
    created_at: datetime
    changer: UserPublic | None = None


class PriorityOut(BaseModel):
    """Score 0-100 and how it was built (see app/services/priority.py)."""

    score: float
    severity_points: float
    support_points: float
    age_points: float
    days_open: int


class ReportSummary(BaseModel):
    """Light version for lists and map markers."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    category: Category
    severity: int
    status: Status
    latitude: float
    longitude: float
    supporter_count: int
    created_at: datetime
    thumbnail_url: str | None = None
    priority: PriorityOut | None = None


class ReportDetail(ReportSummary):
    description: str
    address_hint: str | None
    reporter: UserPublic
    photos: list[PhotoOut]
    history: list[HistoryOut]
    merged_into_id: int | None
    ai_suggested: dict | None = None
    # Viewer-specific / workflow info, filled in by the route.
    viewer_supports: bool = False
    is_assigned: bool = False
    updated_at: datetime
    fixed_at: datetime | None


class ReportPage(BaseModel):
    items: list[ReportSummary]
    total: int
    limit: int
    offset: int


class DuplicateOut(ReportSummary):
    distance_m: float
