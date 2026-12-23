import enum

from sqlalchemy import Enum as SAEnum


class Role(str, enum.Enum):
    resident = "resident"
    admin = "admin"
    worker = "worker"


class Category(str, enum.Enum):
    # Values are stored as text (max 20 characters) with a CHECK constraint; adding one needs a migration.
    pothole = "pothole"
    streetlight = "streetlight"
    water_leak = "water_leak"
    garbage = "garbage"
    drainage = "drainage"
    waterlogging = "waterlogging"
    footpath = "footpath"
    electric_wire = "electric_wire"
    traffic_signal = "traffic_signal"
    fallen_tree = "fallen_tree"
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
