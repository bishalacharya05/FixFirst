"""Priority score: severity x10 + min(supporters,20) x1.5 + min(days open,30) x 2/3."""

from datetime import UTC, datetime, timedelta

import pytest

from app.models import Status
from app.services.priority import compute

NOW = datetime(2026, 12, 14, 12, 0, tzinfo=UTC)


def p(severity=3, supporters=0, days=0.0, status=Status.reported, merged=False):
    return compute(severity, supporters, NOW - timedelta(days=days), status, merged, now=NOW)


def test_brand_new_report_is_severity_only():
    r = p(severity=3)
    assert (r.score, r.severity_points, r.support_points, r.age_points, r.days_open) == (30, 30, 0, 0, 0)


@pytest.mark.parametrize("sev,points", [(1, 10), (2, 20), (3, 30), (4, 40), (5, 50)])
def test_severity_points(sev, points):
    assert p(severity=sev).severity_points == points


@pytest.mark.parametrize("n,points", [(0, 0), (1, 1.5), (10, 15), (20, 30), (21, 30), (500, 30)])
def test_support_points_capped_at_20_supporters(n, points):
    assert p(supporters=n).support_points == points


@pytest.mark.parametrize("days,points", [(0, 0), (0.9, 0), (1, 0.7), (3, 2), (15, 10), (30, 20), (45, 20), (400, 20)])
def test_age_points_whole_days_capped_at_30(days, points):
    assert p(days=days).age_points == points


def test_maximum_is_100():
    r = p(severity=5, supporters=50, days=90)
    assert r.score == 100


def test_score_is_sum_of_parts():
    r = p(severity=4, supporters=7, days=12)
    assert r.score == pytest.approx(r.severity_points + r.support_points + r.age_points)
    assert (r.severity_points, r.support_points, r.age_points) == (40, 10.5, 8)
    assert r.score == 58.5


@pytest.mark.parametrize("status", [Status.reported, Status.verified, Status.in_progress])
def test_open_statuses_scored(status):
    assert p(severity=2, status=status).score == 20


def test_fixed_and_merged_score_zero():
    assert p(severity=5, supporters=20, days=30, status=Status.fixed).score == 0
    assert p(severity=5, supporters=20, days=30, merged=True).score == 0


def test_days_open_reported_even_when_fixed():
    assert p(days=12, status=Status.fixed).days_open == 12


def test_future_created_at_does_not_go_negative():
    r = compute(3, 0, NOW + timedelta(hours=5), Status.reported, now=NOW)
    assert r.age_points == 0 and r.days_open == 0


def test_more_support_beats_slightly_higher_severity():
    """The point of supports: a popular moderate problem can outrank an ignored serious one."""
    popular = p(severity=3, supporters=12)  # 30 + 18 = 48
    ignored = p(severity=4, supporters=0)  # 40
    assert popular.score > ignored.score


# ---------- API + SQL ordering agree with the Python formula ----------

def test_api_returns_breakdown(client, make_report):
    r = make_report(severity=4, supporters=6, days_old=10.5)
    body = client.get(f"/api/reports/{r.id}").json()
    assert body["priority"] == {
        "score": 40 + 9 + 6.7,
        "severity_points": 40,
        "support_points": 9,
        "age_points": 6.7,
        "days_open": 10,
    }
    item = client.get("/api/reports").json()["items"][0]
    assert item["priority"]["score"] == pytest.approx(55.7)


def test_sql_sort_matches_python_scores(client, make_report):
    specs = [
        ("a", 5, 0, 0),  # 50
        ("b", 1, 20, 30),  # 10 + 30 + 20 = 60
        ("c", 3, 4, 3),  # 30 + 6 + 2 = 38
        ("d", 2, 0, 45),  # 20 + 0 + 20 = 40
        ("e", 4, 2, 1),  # 40 + 3 + 0.7 = 43.7
    ]
    for title, sev, sup, days in specs:
        make_report(title=title, severity=sev, supporters=sup, days_old=days)
    make_report(title="fixed", severity=5, supporters=20, days_old=30, status=Status.fixed)
    items = client.get("/api/reports?sort=priority").json()["items"]
    assert [i["title"] for i in items] == ["b", "a", "e", "d", "c", "fixed"]
    scores = [i["priority"]["score"] for i in items]
    assert scores == sorted(scores, reverse=True)
