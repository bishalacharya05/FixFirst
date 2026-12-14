from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.models import Status
from app.schemas.report import ReportSummary
from app.schemas.user import UserPublic

Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class StatusChangeIn(BaseModel):
    status: Status
    note: Note = ""


class AssignIn(BaseModel):
    worker_id: int
    note: Note = ""


class MergeIn(BaseModel):
    into_id: int


class AdminReportRow(ReportSummary):
    reporter: UserPublic
    assignee: UserPublic | None = None
    address_hint: str | None = None


class AdminReportPage(BaseModel):
    items: list[AdminReportRow]
    total: int
    limit: int
    offset: int


class JobReport(ReportSummary):
    description: str
    address_hint: str | None


class WorkerJob(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    assignment_id: int
    note: str
    assigned_at: datetime
    completed_at: datetime | None
    assigned_by: UserPublic | None
    report: JobReport


class CategoryCount(BaseModel):
    category: str
    count: int


class WeekPoint(BaseModel):
    week_start: date
    reported: int
    fixed: int


class StatsOut(BaseModel):
    by_status: dict[str, int]
    open_total: int
    fixed_last_30_days: int
    avg_days_to_fix: float | None
    merged_total: int
    open_by_category: list[CategoryCount]
    weekly: list[WeekPoint]
    top_priority: list[ReportSummary]
