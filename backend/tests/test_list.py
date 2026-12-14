import pytest

from app.models import Category, Status


def titles(resp):
    return [x["title"] for x in resp.json()["items"]]


def test_empty_list(client):
    r = client.get("/api/reports")
    assert r.status_code == 200
    assert r.json() == {"items": [], "total": 0, "limit": 20, "offset": 0}


def test_newest_first_and_thumbnail(client, make_report):
    make_report(title="old", days_old=3)
    make_report(title="new", days_old=0)
    r = client.get("/api/reports")
    assert titles(r) == ["new", "old"]
    assert r.json()["items"][0]["thumbnail_url"] == "https://x.test/p.jpg"


def test_filter_by_category_multi(client, make_report):
    make_report(title="hole", category=Category.pothole)
    make_report(title="light", category=Category.streetlight)
    make_report(title="trash", category=Category.garbage)
    r = client.get("/api/reports?category=pothole&category=garbage&sort=oldest")
    assert titles(r) == ["hole", "trash"]
    assert r.json()["total"] == 2


def test_filter_by_status_and_severity(client, make_report):
    make_report(title="a", status=Status.fixed, severity=5)
    make_report(title="b", status=Status.reported, severity=5)
    make_report(title="c", status=Status.reported, severity=2)
    make_report(title="d", status=Status.in_progress, severity=4)
    r = client.get("/api/reports?status=reported&status=in_progress&min_severity=4&sort=oldest")
    assert titles(r) == ["b", "d"]


def test_merged_reports_hidden(client, make_report):
    main = make_report(title="main")
    make_report(title="dup", merged_into=main)
    assert titles(client.get("/api/reports")) == ["main"]


def test_sorting(client, make_report):
    make_report(title="mild-popular", severity=1, supporters=9, days_old=2)
    make_report(title="severe", severity=5, supporters=1, days_old=1)
    make_report(title="mid", severity=3, supporters=4, days_old=0)
    assert titles(client.get("/api/reports?sort=severity")) == ["severe", "mid", "mild-popular"]
    assert titles(client.get("/api/reports?sort=supporters")) == ["mild-popular", "mid", "severe"]
    assert titles(client.get("/api/reports?sort=oldest")) == ["mild-popular", "severe", "mid"]


def test_pagination(client, make_report):
    for i in range(5):
        make_report(title=f"r{i}", days_old=10 - i)  # r4 newest
    page1 = client.get("/api/reports?limit=2&offset=0").json()
    page3 = client.get("/api/reports?limit=2&offset=4").json()
    assert [x["title"] for x in page1["items"]] == ["r4", "r3"]
    assert [x["title"] for x in page3["items"]] == ["r0"]
    assert page1["total"] == page3["total"] == 5


def test_bbox_filter(client, make_report):
    make_report(title="thamel", lat=27.7154, lng=85.3123)
    make_report(title="patan", lat=27.6727, lng=85.3249)
    make_report(title="pokhara", lat=28.2096, lng=83.9856)
    # roughly central Kathmandu, north of the Bagmati
    r = client.get("/api/reports?bbox=85.29,27.69,85.35,27.74")
    assert titles(r) == ["thamel"]
    # whole valley
    r = client.get("/api/reports?bbox=85.2,27.6,85.5,27.8&sort=oldest")
    assert sorted(titles(r)) == ["patan", "thamel"]


@pytest.mark.parametrize(
    "qs",
    ["bbox=1,2,3", "bbox=a,b,c,d", "bbox=10,10,5,5", "bbox=0,0,200,10", "min_severity=6", "limit=0", "limit=501",
     "status=broken", "category=volcano", "sort=random"],
)
def test_bad_params_rejected(client, qs):
    assert client.get(f"/api/reports?{qs}").status_code == 422
