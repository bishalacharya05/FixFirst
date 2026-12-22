from io import BytesIO

import pytest
from PIL import Image

from app.models import Report, Role
from app.services.images import MAX_UPLOAD_BYTES
from tests.conftest import KATHMANDU, make_image


def test_resident_creates_report(post_report, make_user, fake_storage):
    resident = make_user(Role.resident)
    r = post_report(resident, address_hint="Ratna Park")
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "reported"
    assert body["category"] == "pothole"
    assert body["severity"] == 4
    assert body["latitude"] == pytest.approx(KATHMANDU[0], abs=1e-6)
    assert body["longitude"] == pytest.approx(KATHMANDU[1], abs=1e-6)
    assert body["address_hint"] == "Ratna Park"
    assert body["reporter"] == {"id": resident.id, "full_name": resident.full_name, "role": "resident"}
    assert "email" not in body["reporter"]
    assert len(body["photos"]) == 1 and body["photos"][0]["kind"] == "report"
    assert body["thumbnail_url"] == body["photos"][0]["url"]
    assert [(h["from_status"], h["to_status"]) for h in body["history"]] == [(None, "reported")]
    assert len(fake_storage.uploads) == 1


def test_report_detail_is_public(client, post_report, make_user):
    rid = post_report(make_user()).json()["id"]
    r = client.get(f"/api/reports/{rid}")
    assert r.status_code == 200
    assert r.json()["id"] == rid
    assert client.get("/api/reports/999999").status_code == 404


def test_anonymous_cannot_report(client):
    r = client.post(
        "/api/reports",
        data={"title": "x", "category": "pothole", "severity": "3", "latitude": "1", "longitude": "1"},
        files={"photo": ("a.png", make_image(), "image/png")},
    )
    assert r.status_code == 401


@pytest.mark.parametrize("role", [Role.admin, Role.worker])
def test_only_residents_can_report(post_report, make_user, role):
    assert post_report(make_user(role)).status_code == 403


@pytest.mark.parametrize(
    "fields",
    [
        {"severity": 6},
        {"severity": 0},
        {"latitude": 91},
        {"longitude": -181},
        {"category": "volcano"},
        {"title": "ab"},
        {"description": "x" * 501},
    ],
)
def test_invalid_fields_rejected(post_report, make_user, fake_storage, fields):
    r = post_report(make_user(), **fields)
    assert r.status_code == 422, r.text
    assert fake_storage.uploads == []


def test_missing_photo_rejected(client, make_user, auth_header):
    r = client.post(
        "/api/reports",
        data={"title": "Broken light", "category": "streetlight", "severity": "2", "latitude": "27.7", "longitude": "85.3"},
        headers=auth_header(make_user()),
    )
    assert r.status_code == 422


def test_fake_image_rejected_even_with_image_content_type(post_report, make_user, fake_storage):
    r = post_report(make_user(), photo=b"<?php echo 'hi'; ?>", filename="evil.jpg", content_type="image/jpeg")
    assert r.status_code == 400
    assert "valid image" in r.json()["detail"]
    assert fake_storage.uploads == []


def test_disallowed_image_format_rejected(post_report, make_user):
    r = post_report(make_user(), photo=make_image("GIF"), filename="a.gif", content_type="image/gif")
    assert r.status_code == 400
    assert "JPEG, PNG or WebP" in r.json()["detail"]


def test_oversized_upload_rejected(post_report, make_user, fake_storage):
    big = make_image() + b"\0" * MAX_UPLOAD_BYTES
    r = post_report(make_user(), photo=big)
    assert r.status_code == 413
    assert fake_storage.uploads == []


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_allowed_formats_accepted(post_report, make_user, fmt):
    r = post_report(make_user(), photo=make_image(fmt), filename=f"a.{fmt.lower()}", content_type=f"image/{fmt.lower()}")
    assert r.status_code == 201, r.text


def test_photo_metadata_is_stripped_and_resized(post_report, make_user, fake_storage):
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"  # camera make
    exif[0x8825] = {2: (27.0, 42.0, 1.0)}  # GPS latitude
    photo = make_image("JPEG", size=(4000, 3000), exif=exif.tobytes())
    with Image.open(BytesIO(photo)) as original:
        assert original.getexif()  # sanity: input really has EXIF

    assert post_report(make_user(), photo=photo, filename="a.jpg", content_type="image/jpeg").status_code == 201
    with Image.open(BytesIO(fake_storage.uploads[0])) as stored:
        assert stored.format == "JPEG"
        assert not stored.getexif()
        assert max(stored.size) == 1600


def test_storage_failure_creates_nothing(post_report, make_user, fake_storage, db):
    fake_storage.fail = True
    r = post_report(make_user())
    assert r.status_code == 502
    assert db.query(Report).count() == 0


def test_my_reports_only_lists_own(client, post_report, make_user, auth_header):
    me, other = make_user(), make_user()
    post_report(me, title="Mine one")
    post_report(me, title="Mine two")
    post_report(other, title="Not mine")
    r = client.get("/api/me/reports", headers=auth_header(me))
    assert r.status_code == 200
    assert [x["title"] for x in r.json()] == ["Mine two", "Mine one"]


def test_report_creation_rate_limited_per_user(post_report, make_user):
    a, b = make_user(), make_user()
    codes = [post_report(a).status_code for _ in range(11)]
    assert codes[:10] == [201] * 10
    assert codes[10] == 429
    assert post_report(b).status_code == 201  # another user isn't affected
