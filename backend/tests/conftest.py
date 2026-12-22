"""Tests run against the separate Neon `test` branch (TEST_DATABASE_URL).

Every test starts from empty tables. Never point TEST_DATABASE_URL at real data.
"""

import os

import pytest

from app.config import Settings, get_settings

_base = Settings()  # type: ignore[call-arg]
if not _base.test_database_url:
    pytest.exit("TEST_DATABASE_URL is not set in backend/.env", returncode=2)
if _base.test_database_url == _base.database_url:
    pytest.exit("TEST_DATABASE_URL must be different from DATABASE_URL (tests delete all data)", returncode=2)

# Point the app at the test database BEFORE app.db creates its engine.
os.environ["DATABASE_URL"] = _base.test_database_url
os.environ["DATABASE_URL_UNPOOLED"] = _base.test_database_url  # never let anything reach production
get_settings.cache_clear()
assert get_settings().database_url == _base.test_database_url

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.rate_limit import limiter  # noqa: E402
from app.core.security import create_access_token, hash_password  # noqa: E402
from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Role, User  # noqa: E402

TABLES = "comments, assignments, status_history, supports, photos, reports, users"


@pytest.fixture(scope="session", autouse=True)
def migrated_db():
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.attributes["database_url"] = _base.test_database_url
    command.upgrade(cfg, "head")
    yield


@pytest.fixture(autouse=True)
def clean_db():
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
    limiter.reset()
    yield


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_user(db):
    def _make(role: Role = Role.resident, email: str | None = None, password: str = "password123") -> User:
        user = User(
            email=email or f"{role.value}{db.query(User).count() + 1}@test.local",
            password_hash=hash_password(password),
            full_name=f"Test {role.value}",
            role=role,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _make


@pytest.fixture
def auth_header():
    def _h(user: User) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}

    return _h


# ---------- photos ----------
from io import BytesIO  # noqa: E402

from PIL import Image  # noqa: E402

from app.api.reports import storage_dep  # noqa: E402
from app.services.storage import StorageError, StoredPhoto  # noqa: E402


class FakeStorage:
    """Records uploads instead of sending them to Cloudinary."""

    def __init__(self) -> None:
        self.uploads: list[bytes] = []
        self.deleted: list[str] = []
        self.fail = False

    def upload(self, data: bytes, folder: str) -> StoredPhoto:
        if self.fail:
            raise StorageError("simulated outage")
        self.uploads.append(data)
        n = len(self.uploads)
        return StoredPhoto(url=f"https://res.cloudinary.test/{folder}/{n}.jpg", public_id=f"{folder}/{n}")

    def delete(self, public_id: str) -> None:
        self.deleted.append(public_id)


@pytest.fixture(autouse=True)
def fake_storage():
    fake = FakeStorage()
    app.dependency_overrides[storage_dep] = lambda: fake
    yield fake
    app.dependency_overrides.pop(storage_dep, None)


def make_image(fmt: str = "PNG", size=(64, 48), exif: bytes | None = None) -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", size, (200, 80, 40))
    if exif is not None:
        img.save(buf, format=fmt, exif=exif)
    else:
        img.save(buf, format=fmt)
    return buf.getvalue()


KATHMANDU = (27.7172, 85.3240)


@pytest.fixture
def post_report(client, auth_header):
    def _post(user, *, photo: bytes | None = None, filename="photo.png", content_type="image/png", force=True, **fields):
        data = {
            "force": "true" if force else "false",
            "title": "Deep pothole near the bus stop",
            "description": "About 30 cm wide",
            "category": "pothole",
            "severity": "4",
            "latitude": str(KATHMANDU[0]),
            "longitude": str(KATHMANDU[1]),
        }
        data.update({k: str(v) for k, v in fields.items()})
        files = {"photo": (filename, photo if photo is not None else make_image(), content_type)}
        return client.post("/api/reports", data=data, files=files, headers=auth_header(user))

    return _post


# ---------- direct DB report factory (fast, no upload) ----------
from datetime import UTC, datetime, timedelta  # noqa: E402

from geoalchemy2 import WKTElement  # noqa: E402

from app.models import Category, Photo, PhotoKind, Report, Status  # noqa: E402


@pytest.fixture
def make_report(db, make_user):
    default_reporter: list[User] = []

    def _make(
        *,
        title: str = "Report",
        category: Category = Category.pothole,
        severity: int = 3,
        status: Status = Status.reported,
        lat: float = KATHMANDU[0],
        lng: float = KATHMANDU[1],
        days_old: float = 0,
        supporters: int = 0,
        reporter: User | None = None,
        merged_into: Report | None = None,
        fixed_days_ago: float | None = None,
    ) -> Report:
        if reporter is None:
            if not default_reporter:
                default_reporter.append(make_user())
            reporter = default_reporter[0]
        r = Report(
            reporter_id=reporter.id,
            title=title,
            description="",
            category=category,
            severity=severity,
            status=status,
            location=WKTElement(f"POINT({lng} {lat})", srid=4326),
            supporter_count=supporters,
            created_at=datetime.now(UTC) - timedelta(days=days_old),
            merged_into_id=merged_into.id if merged_into else None,
            fixed_at=datetime.now(UTC) - timedelta(days=fixed_days_ago) if fixed_days_ago is not None else None,
        )
        r.photos.append(Photo(uploaded_by=reporter.id, kind=PhotoKind.report, url="https://x.test/p.jpg", cloudinary_public_id="p"))
        db.add(r)
        db.commit()
        db.refresh(r)
        return r

    return _make


# ---------- AI (never call the real provider in tests) ----------
from app.services.ai import AISuggestion, AIUnavailable, get_analyzer  # noqa: E402


class FakeAnalyzer:
    def __init__(self) -> None:
        self.calls = 0
        self.result: AISuggestion | Exception = AISuggestion(category="pothole", severity=4, title="Deep pothole on main road")

    def analyze(self, jpeg: bytes) -> AISuggestion:
        self.calls += 1
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


@pytest.fixture(autouse=True)
def fake_ai():
    fake = FakeAnalyzer()
    app.dependency_overrides[get_analyzer] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_analyzer, None)
