from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import text

from app.config import get_settings
from app.models import User


def register(client, email="asha@example.com", password="password123", **extra):
    return client.post(
        "/api/auth/register", json={"email": email, "password": password, "full_name": "Asha Rai", **extra}
    )


def login(client, email, password):
    return client.post("/api/auth/login", data={"username": email, "password": password})


def test_postgis_is_installed(db):
    assert db.execute(text("SELECT PostGIS_Version()")).scalar()


def test_register_returns_token_and_resident(client):
    r = register(client)
    assert r.status_code == 201
    body = r.json()
    assert body["access_token"]
    assert body["user"]["email"] == "asha@example.com"
    assert body["user"]["role"] == "resident"
    assert "password" not in str(body)


def test_register_cannot_choose_admin_role(client):
    r = register(client, role="admin")
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "resident"


def test_password_is_hashed_with_argon2(client, db):
    register(client)
    user = db.query(User).one()
    assert user.password_hash != "password123"
    assert user.password_hash.startswith("$argon2id$")


def test_duplicate_email_rejected_case_insensitive(client):
    assert register(client, email="Asha@Example.com").status_code == 201
    assert register(client, email="asha@example.com").status_code == 409


def test_register_validation(client):
    assert register(client, password="short").status_code == 422
    assert register(client, email="not-an-email").status_code == 422


def test_login_success_and_me(client):
    register(client)
    r = login(client, "ASHA@example.com", "password123")
    assert r.status_code == 200
    token = r.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "asha@example.com"


def test_login_wrong_password_and_unknown_email_same_error(client):
    register(client)
    a = login(client, "asha@example.com", "wrong-password")
    b = login(client, "nobody@example.com", "password123")
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_me_requires_valid_token(client, make_user):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_expired_token_rejected(client, make_user):
    user = make_user()
    s = get_settings()
    expired = jwt.encode(
        {"sub": str(user.id), "exp": datetime.now(UTC) - timedelta(minutes=1)}, s.jwt_secret, algorithm="HS256"
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_token_signed_with_other_secret_rejected(client, make_user):
    user = make_user()
    forged = jwt.encode({"sub": str(user.id), "role": "admin"}, "not-the-real-secret-but-long-enough-for-hs256", algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_login_is_rate_limited(client):
    register(client)
    codes = [login(client, "asha@example.com", "wrong-password").status_code for _ in range(11)]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429
