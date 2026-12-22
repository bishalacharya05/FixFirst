"""Separate logins: admins create field workers, every user can change their password."""

import pytest

from app.models import Assignment, Role, User

NEW_WORKER = {"email": "Kiran@Example.com", "full_name": "Kiran Shah", "password": "temp-pass-123"}


def login(client, email: str, password: str):
    return client.post("/api/auth/login", data={"username": email, "password": password})


# ---------- admin creates field workers ----------

def test_admin_creates_worker_who_can_log_in(client, db, make_user, auth_header):
    admin = make_user(Role.admin)
    res = client.post("/api/admin/workers", json=NEW_WORKER, headers=auth_header(admin))
    assert res.status_code == 201
    body = res.json()
    assert body["role"] == "worker" and body["email"] == "kiran@example.com"  # stored lower-case
    assert "password" not in str(body).lower()
    assert db.get(User, body["id"]).created_by == admin.id

    res = login(client, "kiran@example.com", NEW_WORKER["password"])
    assert res.status_code == 200 and res.json()["user"]["role"] == "worker"
    # shows up in the admin's worker list, so jobs can be assigned to them
    workers = client.get("/api/admin/workers", headers=auth_header(admin)).json()
    assert body["id"] in [w["worker"]["id"] for w in workers]


@pytest.mark.parametrize("role", [Role.resident, Role.worker])
def test_only_admins_create_workers(client, make_user, auth_header, role):
    res = client.post("/api/admin/workers", json=NEW_WORKER, headers=auth_header(make_user(role)))
    assert res.status_code == 403


def test_create_worker_requires_login(client):
    assert client.post("/api/admin/workers", json=NEW_WORKER).status_code == 401


def test_create_worker_rejects_existing_email(client, make_user, auth_header):
    admin = make_user(Role.admin)
    make_user(email="kiran@example.com")
    res = client.post("/api/admin/workers", json=NEW_WORKER, headers=auth_header(admin))
    assert res.status_code == 409


@pytest.mark.parametrize(
    "change",
    [{"password": "short"}, {"email": "not-an-email"}, {"full_name": " "}, {"email": "x@fixfirst.demo"}],
)
def test_create_worker_validates_input(client, make_user, auth_header, change):
    res = client.post("/api/admin/workers", json={**NEW_WORKER, **change}, headers=auth_header(make_user(Role.admin)))
    assert res.status_code in (400, 422)


def test_workers_only_see_their_own_jobs(client, db, make_user, make_report, auth_header):
    admin = make_user(Role.admin)
    a, b = make_user(Role.worker), make_user(Role.worker)
    for worker in (a, b):
        r = make_report(title=f"job for {worker.id}")
        db.add(Assignment(report_id=r.id, worker_id=worker.id, assigned_by=admin.id))
    db.commit()

    jobs_a = client.get("/api/worker/jobs", headers=auth_header(a)).json()
    assert [j["report"]["title"] for j in jobs_a] == [f"job for {a.id}"]
    # and can't close someone else's job
    b_job = db.query(Assignment).filter_by(worker_id=b.id).one()
    from tests.conftest import make_image

    res = client.post(f"/api/worker/jobs/{b_job.id}/complete", headers=auth_header(a),
                      files={"photo": ("p.png", make_image(), "image/png")})
    assert res.status_code == 404


# ---------- change password ----------

def test_change_password(client, make_user, auth_header):
    user = make_user(Role.worker, email="w@example.com", password="old-password")
    res = client.post("/api/auth/change-password", headers=auth_header(user),
                      json={"current_password": "old-password", "new_password": "new-password"})
    assert res.status_code == 204
    assert login(client, "w@example.com", "old-password").status_code == 401
    assert login(client, "w@example.com", "new-password").status_code == 200


def test_change_password_needs_the_current_one(client, make_user, auth_header):
    user = make_user(password="old-password")
    res = client.post("/api/auth/change-password", headers=auth_header(user),
                      json={"current_password": "wrong-password", "new_password": "new-password"})
    assert res.status_code == 400


@pytest.mark.parametrize("new", ["short", "old-password"])
def test_change_password_rejects_weak_or_same(client, make_user, auth_header, new):
    user = make_user(password="old-password")
    res = client.post("/api/auth/change-password", headers=auth_header(user),
                      json={"current_password": "old-password", "new_password": new})
    assert res.status_code in (400, 422)


def test_change_password_requires_login(client):
    res = client.post("/api/auth/change-password", json={"current_password": "a" * 8, "new_password": "b" * 8})
    assert res.status_code == 401


def test_demo_accounts_cannot_change_password(client, make_user, auth_header):
    demo_admin = make_user(Role.admin, email="admin@fixfirst.demo", password="demo1234")
    res = client.post("/api/auth/change-password", headers=auth_header(demo_admin),
                      json={"current_password": "demo1234", "new_password": "hijacked-123"})
    assert res.status_code == 403
    assert login(client, "admin@fixfirst.demo", "demo1234").status_code == 200


def test_cannot_register_with_demo_domain(client):
    res = client.post("/api/auth/register",
                      json={"email": "me@FixFirst.demo", "password": "password123", "full_name": "Sneaky"})
    assert res.status_code == 400
