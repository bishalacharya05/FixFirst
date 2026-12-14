from app.models import Category, Role, Status


def test_stats_counts(client, make_user, auth_header, make_report):
    make_report(category=Category.pothole, status=Status.reported)
    make_report(category=Category.pothole, status=Status.verified)
    make_report(category=Category.garbage, status=Status.in_progress, severity=5)
    make_report(category=Category.garbage, status=Status.fixed, days_old=10, fixed_days_ago=4)  # 6 days to fix
    make_report(category=Category.streetlight, status=Status.fixed, days_old=80, fixed_days_ago=70)  # 10 days, outside 8 weeks
    main = make_report(category=Category.water_leak)
    make_report(category=Category.water_leak, merged_into=main)  # ignored everywhere except merged_total

    s = client.get("/api/admin/stats", headers=auth_header(make_user(Role.admin))).json()
    assert s["by_status"] == {"reported": 2, "verified": 1, "in_progress": 1, "fixed": 2}
    assert s["open_total"] == 4
    assert s["fixed_last_30_days"] == 1
    assert s["avg_days_to_fix"] == 8.0
    assert s["merged_total"] == 1
    assert {c["category"]: c["count"] for c in s["open_by_category"]} == {"pothole": 2, "garbage": 1, "water_leak": 1}
    assert len(s["weekly"]) == 8
    # the 8-week window starts 49-55 days ago depending on the weekday; 80/70-day-old dates are always outside
    assert sum(w["reported"] for w in s["weekly"]) == 5
    assert sum(w["fixed"] for w in s["weekly"]) == 1
    assert [r["status"] for r in s["top_priority"]][0] == "in_progress"  # severity 5 is the highest
    assert all(r["status"] != "fixed" for r in s["top_priority"])


def test_stats_empty(client, make_user, auth_header):
    s = client.get("/api/admin/stats", headers=auth_header(make_user(Role.admin))).json()
    assert s["open_total"] == 0 and s["avg_days_to_fix"] is None
    assert s["top_priority"] == [] and all(w["reported"] == 0 for w in s["weekly"])


def test_stats_admin_only(client, make_user, auth_header):
    assert client.get("/api/admin/stats").status_code == 401
    for role in (Role.resident, Role.worker):
        assert client.get("/api/admin/stats", headers=auth_header(make_user(role))).status_code == 403
