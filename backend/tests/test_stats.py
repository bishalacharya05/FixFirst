"""Public homepage statistics: real counts, merged duplicates left out, residents only."""

from app.models import Comment, Role, Status, Support


def test_stats_empty(client):
    assert client.get("/api/stats").json() == {"total_reports": 0, "fixed": 0, "in_progress": 0, "active_citizens": 0}


def test_stats_counts(client, db, make_user, make_report):
    alice, bob, carol = make_user(), make_user(), make_user()
    admin = make_user(Role.admin)
    main = make_report(reporter=alice, status=Status.in_progress)
    make_report(reporter=alice, status=Status.fixed)
    make_report(reporter=alice, status=Status.reported, merged_into=main)  # merged: not counted
    db.add(Support(user_id=bob.id, report_id=main.id))  # supporting counts as taking part
    db.add(Comment(report_id=main.id, user_id=carol.id, body="still broken"))
    db.add(Comment(report_id=main.id, user_id=admin.id, body="on it"))  # officials are not citizens
    db.commit()

    res = client.get("/api/stats")  # public: no login needed
    assert res.status_code == 200
    assert res.json() == {"total_reports": 2, "fixed": 1, "in_progress": 1, "active_citizens": 3}
