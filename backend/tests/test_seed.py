from collections import Counter

from app.models import Report, Role, Status, Support, User
from scripts.seed import REPORTS, delete_demo_reports, demo_reports_exist, seed_reports, seed_users


def test_seed_creates_demo_logins_idempotently(db):
    seed_users(db)
    seed_users(db)
    roles = Counter(u.role for u in db.query(User).all())
    assert roles[Role.admin] == 1 and roles[Role.worker] == 1
    assert db.query(User).filter_by(email="resident@fixfirst.demo").count() == 1


def test_seed_reports_consistent(client, db, fake_storage, auth_header):
    users = seed_users(db)
    n = seed_reports(db, users, fake_storage)
    assert n == len(REPORTS) + 1
    assert len(fake_storage.uploads) == 6  # one image per category + one proof image, reused

    reports = db.query(Report).all()
    statuses = Counter(r.status for r in reports if r.merged_into_id is None)
    assert all(statuses[s] > 0 for s in Status)
    for r in reports:
        # supporter_count always matches real support rows, and nobody supports their own report
        rows = db.query(Support).filter_by(report_id=r.id).all()
        assert r.supporter_count == len(rows) or r.merged_into_id is not None
        assert all(s.user_id != r.reporter_id for s in rows)
        # history starts at "reported" and ends at the current status
        moves = [h for h in r.history if h.from_status != h.to_status]
        assert moves[0].to_status == Status.reported and moves[-1].to_status == r.status
        assert (r.fixed_at is not None) == (r.status == Status.fixed)
        if r.status == Status.fixed:
            assert {p.kind.value for p in r.photos} == {"report", "proof"}

    # the merged duplicate is hidden and points at the first report
    merged = [r for r in reports if r.merged_into_id]
    assert len(merged) == 1
    assert client.get("/api/reports?limit=100").json()["total"] == len(REPORTS)

    # demo resident has reports; worker has open jobs; admin queue leads with an open, high-priority report
    resident, worker, admin = (users[e] for e in ("resident@fixfirst.demo", "worker@fixfirst.demo", "admin@fixfirst.demo"))
    assert client.get("/api/me/reports", headers=auth_header(resident)).json()
    assert client.get("/api/worker/jobs", headers=auth_header(worker)).json()
    top = client.get("/api/admin/reports", headers=auth_header(admin)).json()["items"][0]
    assert top["status"] != "fixed" and top["priority"]["score"] >= 60


def test_reset_only_touches_demo_data(db, fake_storage, make_user, make_report):
    real_user = make_user(email="someone@example.com")
    real_report = make_report(reporter=real_user, title="real")
    users = seed_users(db)
    seed_reports(db, users, fake_storage)
    assert demo_reports_exist(db)
    assert delete_demo_reports(db) == len(REPORTS) + 1
    assert not demo_reports_exist(db)
    assert db.get(Report, real_report.id) is not None
