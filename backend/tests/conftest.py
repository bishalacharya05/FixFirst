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

TABLES = "assignments, status_history, supports, photos, reports, users"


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
