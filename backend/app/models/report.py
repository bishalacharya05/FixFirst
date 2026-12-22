from datetime import datetime
from typing import Any

from geoalchemy2 import Geography, Geometry
from sqlalchemy import CheckConstraint, DateTime, Float, cast, ForeignKey, Index, Integer, SmallInteger, String, func, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.db import Base
from app.models.comment import Comment
from app.models.enums import Category, Status, str_enum


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (
        CheckConstraint("severity BETWEEN 1 AND 5", name="ck_reports_severity"),
        Index("ix_reports_category_status", "category", "status"),
        Index("ix_reports_location", "location", postgresql_using="gist"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[Category] = mapped_column(str_enum(Category, "report_category"))
    severity: Mapped[int] = mapped_column(SmallInteger)
    status: Mapped[Status] = mapped_column(str_enum(Status, "report_status"), default=Status.reported)
    # spatial_index=False: the GiST index is declared explicitly above.
    location: Mapped[Any] = mapped_column(Geography("POINT", srid=4326, spatial_index=False))
    address_hint: Mapped[str | None] = mapped_column(String(200))
    ai_suggested: Mapped[dict | None] = mapped_column(JSONB)
    merged_into_id: Mapped[int | None] = mapped_column(ForeignKey("reports.id", ondelete="SET NULL"))
    supporter_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    fixed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Read-only lat/lng pulled out of the PostGIS point.
    latitude: Mapped[float] = column_property(func.ST_Y(cast(location, Geometry)).cast(Float))
    longitude: Mapped[float] = column_property(func.ST_X(cast(location, Geometry)).cast(Float))

    reporter = relationship("User", lazy="joined")
    photos = relationship(
        "Photo", back_populates="report", cascade="all, delete-orphan", order_by="Photo.id", lazy="selectin"
    )
    history = relationship(
        "StatusHistory", back_populates="report", cascade="all, delete-orphan", order_by="StatusHistory.id",
        lazy="selectin",
    )


# Number of comments, loaded with each report (a correlated subquery; uses ix_comments_report_created).
Report.comment_count = column_property(
    select(func.count(Comment.id)).where(Comment.report_id == Report.id).correlate_except(Comment).scalar_subquery()
)
