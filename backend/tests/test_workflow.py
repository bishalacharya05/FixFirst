"""Status flow, admin actions (verify, assign, merge) and the field worker's proof upload."""

import pytest

from app.models import Assignment, PhotoKind, Role, Status, Support
from tests.conftest import make_image


@pytest.fixture
def admin(make_user):
    return make_user(Role.admin)


@pytest.fixture
def worker(make_user):
    return make_user(Role.worker)


def set_status(client, h, rid, status, note=""):
    return client.patch(f"/api/admin/reports/{rid}/status", json={"status": status, "note": note}, headers=h)


def assign(client, h, rid, worker_id, note=""):
    return client.post(f"/api/admin/reports/{rid}/assign", json={"worker_id": worker_id, "note": note}, headers=h)


def complete(client, h, assignment_id, photo=None, note="Filled and compacted"):
    return client.post(
        f"/api/worker/jobs/{assignment_id}/complete",
        data={"note": note},
        files={"photo": ("proof.png", photo or make_image(), "image/png")},
        headers=h,
    )


# ---------- status ----------

def test_admin_verifies_with_history(client, admin, auth_header, make_report):
    r = make_report()
    resp = set_status(client, auth_header(admin), r.id, "verified", "Checked on site")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "verified"
    last = body["history"][-1]
    assert (last["from_status"], last["to_status"], last["note"]) == ("reported", "verified", "Checked on site")
    assert last["changer"]["id"] == admin.id


def test_status_cannot_go_backwards_or_repeat(client, admin, auth_header, make_report):
    h = auth_header(admin)
    r = make_report(status=Status.verified)
    assert set_status(client, h, r.id, "reported").status_code == 409
    assert set_status(client, h, r.id, "verified").status_code == 409


def test_admin_can_mark_fixed_sets_fixed_at(client, admin, auth_header, make_report):
    r = make_report(status=Status.in_progress)
    body = set_status(client, auth_header(admin), r.id, "fixed").json()
    assert body["status"] == "fixed" and body["fixed_at"] is not None


@pytest.mark.parametrize("role", [Role.resident, Role.worker])
def test_non_admin_cannot_change_status(client, make_user, auth_header, make_report, role):
    r = make_report()
    assert set_status(client, auth_header(make_user(role)), r.id, "verified").status_code == 403


def test_invalid_status_value(client, admin, auth_header, make_report):
    assert set_status(client, auth_header(admin), make_report().id, "done").status_code == 422


# ---------- assignment ----------

def test_assign_moves_verified_to_in_progress(client, admin, worker, auth_header, make_report):
    r = make_report(status=Status.verified)
    body = assign(client, auth_header(admin), r.id, worker.id, "Bring cold mix").json()
    assert body["status"] == "in_progress"
    assert body["is_assigned"] is True
    assert worker.full_name in body["history"][-1]["note"]


def test_cannot_assign_unverified_or_to_non_worker(client, admin, worker, make_user, auth_header, make_report):
    h = auth_header(admin)
    assert assign(client, h, make_report().id, worker.id).status_code == 409  # still "reported"
    verified = make_report(status=Status.verified)
    assert assign(client, h, verified.id, make_user(Role.resident).id).status_code == 400
    assert assign(client, h, verified.id, 99999).status_code == 404


def test_reassign_closes_previous_assignment(client, admin, make_user, auth_header, make_report, db):
    h = auth_header(admin)
    w1, w2 = make_user(Role.worker), make_user(Role.worker)
    r = make_report(status=Status.verified)
    assign(client, h, r.id, w1.id)
    assert assign(client, h, r.id, w1.id).status_code == 409  # same worker again
    assert assign(client, h, r.id, w2.id).status_code == 200
    rows = db.query(Assignment).filter_by(report_id=r.id).order_by(Assignment.id).all()
    assert [a.worker_id for a in rows] == [w1.id, w2.id]
    assert rows[0].completed_at is not None and rows[1].completed_at is None


# ---------- worker ----------

def test_worker_sees_only_own_open_jobs(client, admin, make_user, auth_header, make_report):
    h = auth_header(admin)
    w1, w2 = make_user(Role.worker), make_user(Role.worker)
    a, b = make_report(title="a", status=Status.verified), make_report(title="b", status=Status.verified)
    assign(client, h, a.id, w1.id, "Urgent")
    assign(client, h, b.id, w2.id)
    jobs = client.get("/api/worker/jobs", headers=auth_header(w1)).json()
    assert [(j["report"]["title"], j["note"]) for j in jobs] == [("a", "Urgent")]
    assert jobs[0]["assigned_by"]["id"] == admin.id


def test_worker_completes_job_with_proof(client, admin, worker, auth_header, make_report, fake_storage, db):
    r = make_report(status=Status.verified)
    assign(client, auth_header(admin), r.id, worker.id)
    wh = auth_header(worker)
    job = client.get("/api/worker/jobs", headers=wh).json()[0]
    resp = complete(client, wh, job["assignment_id"])
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "fixed" and body["fixed_at"]
    assert [p["kind"] for p in body["photos"]] == ["report", "proof"]
    assert body["history"][-1]["note"] == "Filled and compacted"
    assert body["is_assigned"] is False
    assert len(fake_storage.uploads) == 1
    # job is now closed: gone from open list, visible with include_done
    assert client.get("/api/worker/jobs", headers=wh).json() == []
    assert client.get("/api/worker/jobs?include_done=true", headers=wh).json()[0]["completed_at"]
    # can't complete twice
    assert complete(client, wh, job["assignment_id"]).status_code == 409


def test_completion_requires_photo(client, admin, worker, auth_header, make_report):
    r = make_report(status=Status.verified)
    assign(client, auth_header(admin), r.id, worker.id)
    wh = auth_header(worker)
    job = client.get("/api/worker/jobs", headers=wh).json()[0]
    resp = client.post(f"/api/worker/jobs/{job['assignment_id']}/complete", data={"note": "done"}, headers=wh)
    assert resp.status_code == 422
    bad = complete(client, wh, job["assignment_id"], photo=b"not an image")
    assert bad.status_code == 400


def test_worker_cannot_complete_someone_elses_job(client, admin, make_user, auth_header, make_report):
    w1, w2 = make_user(Role.worker), make_user(Role.worker)
    r = make_report(status=Status.verified)
    assign(client, auth_header(admin), r.id, w1.id)
    job = client.get("/api/worker/jobs", headers=auth_header(w1)).json()[0]
    assert complete(client, auth_header(w2), job["assignment_id"]).status_code == 404


@pytest.mark.parametrize("role", [Role.resident, Role.admin])
def test_worker_endpoints_need_worker_role(client, make_user, auth_header, role):
    assert client.get("/api/worker/jobs", headers=auth_header(make_user(role))).status_code == 403


def test_storage_failure_leaves_job_open(client, admin, worker, auth_header, make_report, fake_storage):
    r = make_report(status=Status.verified)
    assign(client, auth_header(admin), r.id, worker.id)
    wh = auth_header(worker)
    job = client.get("/api/worker/jobs", headers=wh).json()[0]
    fake_storage.fail = True
    assert complete(client, wh, job["assignment_id"]).status_code == 502
    assert client.get(f"/api/reports/{r.id}").json()["status"] == "in_progress"


# ---------- merge ----------

def test_merge_moves_supporters_and_hides_duplicate(client, admin, make_user, auth_header, make_report, db):
    target_reporter, dup_reporter = make_user(), make_user()
    target = make_report(title="target", reporter=target_reporter)
    dup = make_report(title="dup", reporter=dup_reporter)
    both, only_dup = make_user(), make_user()
    for u, rid in [(both, target.id), (both, dup.id), (only_dup, dup.id), (target_reporter, dup.id)]:
        client.post(f"/api/reports/{rid}/support", headers=auth_header(u))

    resp = client.post(f"/api/admin/reports/{dup.id}/merge", json={"into_id": target.id}, headers=auth_header(admin))
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["id"] == target.id
    # both (already) + only_dup + dup's reporter; target's own reporter is not a supporter
    supporters = {s.user_id for s in db.query(Support).filter_by(report_id=target.id)}
    assert supporters == {both.id, only_dup.id, dup_reporter.id}
    assert body["supporter_count"] == 3
    assert "merged into this one" in body["history"][-1]["note"]

    dup_body = client.get(f"/api/reports/{dup.id}").json()
    assert dup_body["merged_into_id"] == target.id
    assert [x["title"] for x in client.get("/api/reports").json()["items"]] == ["target"]


def test_merge_rules(client, admin, auth_header, make_report):
    h = auth_header(admin)
    a, b = make_report(), make_report()
    fixed = make_report(status=Status.fixed)
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": a.id}, headers=h).status_code == 400
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": fixed.id}, headers=h).status_code == 409
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": 99999}, headers=h).status_code == 404
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": b.id}, headers=h).status_code == 200
    # a is now merged: can't merge it again, and nothing can merge into it
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": b.id}, headers=h).status_code == 409
    c = make_report()
    r = client.post(f"/api/admin/reports/{c.id}/merge", json={"into_id": a.id}, headers=h)
    assert r.status_code == 409 and f"#{b.id}" in r.json()["detail"]


def test_merge_closes_duplicates_assignment(client, admin, worker, auth_header, make_report, db):
    h = auth_header(admin)
    target, dup = make_report(), make_report(status=Status.verified)
    assign(client, h, dup.id, worker.id)
    client.post(f"/api/admin/reports/{dup.id}/merge", json={"into_id": target.id}, headers=h)
    assert client.get("/api/worker/jobs", headers=auth_header(worker)).json() == []


def test_non_admin_cannot_merge_or_assign(client, make_user, auth_header, make_report, worker):
    a, b = make_report(), make_report(status=Status.verified)
    h = auth_header(make_user(Role.resident))
    assert client.post(f"/api/admin/reports/{a.id}/merge", json={"into_id": b.id}, headers=h).status_code == 403
    assert assign(client, h, b.id, worker.id).status_code == 403


# ---------- admin queue ----------

def test_admin_queue_order_and_assignee(client, admin, worker, auth_header, make_report):
    h = auth_header(admin)
    make_report(title="fixed", status=Status.fixed, severity=5)
    v = make_report(title="verified", status=Status.verified)
    make_report(title="new-mild", severity=1)
    make_report(title="new-severe", severity=5)
    assign(client, h, v.id, worker.id)
    page = client.get("/api/admin/reports", headers=h).json()
    # priority: new-severe 50, verified (sev 3) 30, new-mild 10; fixed always last
    assert [x["title"] for x in page["items"]] == ["new-severe", "verified", "new-mild", "fixed"]
    row = next(x for x in page["items"] if x["title"] == "verified")
    assert row["assignee"]["id"] == worker.id and row["status"] == "in_progress"
    only_new = client.get("/api/admin/reports?status=reported", headers=h).json()
    assert only_new["total"] == 2


def test_proof_photo_kind_stored(client, admin, worker, auth_header, make_report, db):
    from app.models import Photo

    r = make_report(status=Status.verified)
    assign(client, auth_header(admin), r.id, worker.id)
    job = client.get("/api/worker/jobs", headers=auth_header(worker)).json()[0]
    complete(client, auth_header(worker), job["assignment_id"])
    kinds = [p.kind for p in db.query(Photo).filter_by(report_id=r.id).order_by(Photo.id)]
    assert kinds == [PhotoKind.report, PhotoKind.proof]
