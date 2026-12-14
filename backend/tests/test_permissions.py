import pytest

from app.models import Role


@pytest.mark.parametrize("role", [Role.resident, Role.worker])
def test_non_admin_cannot_list_users(client, make_user, auth_header, role):
    user = make_user(role)
    assert client.get("/api/admin/users", headers=auth_header(user)).status_code == 403


def test_anonymous_cannot_list_users(client):
    assert client.get("/api/admin/users").status_code == 401


def test_admin_can_list_and_filter_users(client, make_user, auth_header):
    admin = make_user(Role.admin)
    make_user(Role.worker)
    make_user(Role.resident)
    r = client.get("/api/admin/users", headers=auth_header(admin))
    assert r.status_code == 200
    assert len(r.json()) == 3
    r = client.get("/api/admin/users?role=worker", headers=auth_header(admin))
    assert [u["role"] for u in r.json()] == ["worker"]


def test_role_is_read_from_database_not_token(client, make_user, db):
    """A token claiming role=admin doesn't help if the user is a resident in the DB."""
    from app.core.security import create_access_token

    resident = make_user(Role.resident)
    token = create_access_token(resident.id, "admin")
    r = client.get("/api/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


def test_cors_only_allows_frontend_origin(client):
    ok = client.options(
        "/api/health", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"}
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = client.options(
        "/api/health", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"}
    )
    assert "access-control-allow-origin" not in bad.headers
