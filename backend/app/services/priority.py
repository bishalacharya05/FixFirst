"""Priority score: which reports to fix first.

    score = severity points + support points + age points      (0-100)

    severity points = severity x 10                       1-5  -> 10-50
    support points  = min(supporters, 20) x 1.5           0-20 -> 0-30
    age points      = min(days open, 30) x 2/3            0-30 -> 0-20

Fixed and merged reports score 0. The same formula exists twice: in Python
(for the breakdown shown in the UI) and in SQL (for sorting). A test checks
that they agree.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import Float, case, cast, func
from sqlalchemy.sql.elements import ColumnElement

from app.models import Report, Status

SEVERITY_WEIGHT = 10
SUPPORT_WEIGHT = 1.5
SUPPORT_CAP = 20
AGE_CAP_DAYS = 30
AGE_MAX_POINTS = 20


@dataclass(frozen=True)
class Priority:
    score: float
    severity_points: float
    support_points: float
    age_points: float
    days_open: int


def days_open(created_at: datetime, now: datetime | None = None) -> int:
    now = now or datetime.now(UTC)
    return max(0, int((now - created_at).total_seconds() // 86400))


def compute(
    severity: int,
    supporters: int,
    created_at: datetime,
    status: Status,
    merged: bool = False,
    now: datetime | None = None,
) -> Priority:
    days = days_open(created_at, now)
    if status == Status.fixed or merged:
        return Priority(0.0, 0.0, 0.0, 0.0, days)
    sev = float(severity * SEVERITY_WEIGHT)
    sup = round(min(supporters, SUPPORT_CAP) * SUPPORT_WEIGHT, 1)
    age = round(min(days, AGE_CAP_DAYS) * AGE_MAX_POINTS / AGE_CAP_DAYS, 1)
    return Priority(round(sev + sup + age, 1), sev, sup, age, days)


def for_report(r: Report, now: datetime | None = None) -> Priority:
    return compute(r.severity, r.supporter_count, r.created_at, r.status, r.merged_into_id is not None, now)


def sql_score() -> ColumnElement[float]:
    """Same formula as compute(), as a SQL expression for ORDER BY."""
    whole_days = func.floor(func.extract("epoch", func.now() - Report.created_at) / 86400)
    age_days = func.least(func.greatest(whole_days, 0), AGE_CAP_DAYS)
    open_score = (
        Report.severity * SEVERITY_WEIGHT
        + func.least(Report.supporter_count, SUPPORT_CAP) * SUPPORT_WEIGHT
        + age_days * AGE_MAX_POINTS / AGE_CAP_DAYS
    )
    return cast(
        case(
            (Report.status == Status.fixed, 0),
            (Report.merged_into_id.is_not(None), 0),
            else_=open_score,
        ),
        Float,
    )
