"""Duplicate detection: same category within 100 m and not yet fixed."""

import pytest

from app.models import Category, Status
from tests.conftest import KATHMANDU

LAT, LNG = KATHMANDU
# ~1 m of latitude = 1/111_320 degrees
M = 1 / 111_320


def dup_ids(client, category="pothole", lat=LAT, lng=LNG, **extra):
    params = {"category": category, "latitude": lat, "longitude": lng, **extra}
    r = client.get("/api/reports/duplicates", params=params)
    assert r.status_code == 200, r.text
    return [d["id"] for d in r.json()]


def test_finds_same_category_within_100m(client, make_report):
    near = make_report(lat=LAT + 30 * M)
    assert dup_ids(client) == [near.id]
    d = client.get("/api/reports/duplicates", params={"category": "pothole", "latitude": LAT, "longitude": LNG}).json()[0]
    assert d["distance_m"] == pytest.approx(30, abs=1)


def test_ignores_reports_just_outside_100m(client, make_report):
    make_report(lat=LAT + 105 * M)
    assert dup_ids(client) == []


def test_boundary_99m_included(client, make_report):
    r = make_report(lat=LAT + 99 * M)
    assert dup_ids(client) == [r.id]


def test_pins_72m_apart_match(client, make_report):
    """Two residents pinning the same pothole ~70 m apart (a real case the old 50 m missed)."""
    r = make_report(lat=LAT + 72 * M)
    assert dup_ids(client) == [r.id]


def test_ignores_other_categories(client, make_report):
    make_report(category=Category.garbage)
    assert dup_ids(client, category="pothole") == []


def test_ignores_fixed_and_merged(client, make_report):
    make_report(status=Status.fixed)
    main = make_report(title="main")
    make_report(title="merged", merged_into=main)
    assert dup_ids(client) == [main.id]


@pytest.mark.parametrize("status", [Status.reported, Status.verified, Status.in_progress])
def test_open_statuses_count_as_duplicates(client, make_report, status):
    r = make_report(status=status)
    assert dup_ids(client) == [r.id]


def test_nearest_first_and_exclude(client, make_report):
    far = make_report(lat=LAT + 40 * M)
    near = make_report(lat=LAT + 10 * M)
    assert dup_ids(client) == [near.id, far.id]
    assert dup_ids(client, exclude_id=near.id) == [far.id]


def test_create_refused_when_duplicate_nearby(post_report, make_user, make_report, fake_storage):
    existing = make_report(lat=LAT + 20 * M)
    r = post_report(make_user(), force=False)
    assert r.status_code == 409
    body = r.json()["detail"]
    assert [d["id"] for d in body["duplicates"]] == [existing.id]
    assert "Support it instead" in body["message"]
    assert fake_storage.uploads == []  # refused before uploading the photo


def test_create_with_force_allowed(post_report, make_user, make_report):
    make_report()
    assert post_report(make_user(), force=True).status_code == 201


def test_create_without_duplicates_needs_no_force(post_report, make_user, make_report):
    make_report(category=Category.streetlight)  # different category at the same spot
    assert post_report(make_user(), force=False).status_code == 201
