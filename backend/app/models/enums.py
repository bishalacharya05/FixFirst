import enum

from sqlalchemy import Enum as SAEnum


class Role(str, enum.Enum):
    resident = "resident"
    admin = "admin"
    worker = "worker"


class Category(str, enum.Enum):
    pothole = "pothole"
    streetlight = "streetlight"
    water_leak = "water_leak"
    garbage = "garbage"
    other = "other"


class Status(str, enum.Enum):
    reported = "reported"
    verified = "verified"
    in_progress = "in_progress"
    fixed = "fixed"


class PhotoKind(str, enum.Enum):
    report = "report"
    proof = "proof"


def str_enum(py_enum: type[enum.Enum], name: str) -> SAEnum:
    """VARCHAR + CHECK constraint instead of a native PG enum (easier to migrate)."""
    return SAEnum(
        py_enum,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=20,
        values_callable=lambda e: [m.value for m in e],
    )
