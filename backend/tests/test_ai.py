import json

import pytest

from app.main import app
from app.models import Category, Role
from app.services.ai import CATEGORY_HINTS, PROMPT, AIUnavailable, get_analyzer, parse_suggestion
from tests.conftest import make_image


def analyze(client, headers, photo=None, content_type="image/png"):
    return client.post(
        "/api/ai/analyze", files={"photo": ("p.png", photo or make_image(), content_type)}, headers=headers
    )


def test_resident_gets_suggestion(client, make_user, auth_header, fake_ai):
    r = analyze(client, auth_header(make_user()))
    assert r.status_code == 200
    assert r.json() == {
        "suggestion": {"category": "pothole", "severity": 4, "title": "Deep pothole on main road"},
        "message": None,
    }
    assert fake_ai.calls == 1


def test_ai_failure_still_returns_200_without_suggestion(client, make_user, auth_header, fake_ai):
    fake_ai.result = AIUnavailable("provider returned HTTP 429")
    r = analyze(client, auth_header(make_user()))
    assert r.status_code == 200
    assert r.json()["suggestion"] is None
    assert "fill in" in r.json()["message"]
    assert "429" not in r.json()["message"]  # internal details are not leaked


def test_ai_switched_off(client, make_user, auth_header):
    app.dependency_overrides[get_analyzer] = lambda: None
    r = analyze(client, auth_header(make_user()))
    assert r.status_code == 200
    assert r.json()["suggestion"] is None


def test_bad_upload_rejected_before_ai(client, make_user, auth_header, fake_ai):
    r = analyze(client, auth_header(make_user()), photo=b"not an image", content_type="image/jpeg")
    assert r.status_code == 400
    assert fake_ai.calls == 0


def test_ai_requires_login(client):
    assert client.post("/api/ai/analyze", files={"photo": ("p.png", make_image(), "image/png")}).status_code == 401


@pytest.mark.parametrize("role", [Role.admin, Role.worker])
def test_ai_only_for_residents(client, make_user, auth_header, role):
    assert analyze(client, auth_header(make_user(role))).status_code == 403


def test_ai_rate_limited(client, make_user, auth_header, fake_ai):
    h = auth_header(make_user())
    codes = [analyze(client, h).status_code for _ in range(21)]
    assert codes[:20] == [200] * 20
    assert codes[20] == 429
    assert fake_ai.calls == 20


# ---------- parsing / validating model output ----------

@pytest.mark.parametrize(
    "text",
    [
        '{"category": "streetlight", "severity": 2, "title": "Dark streetlight"}',
        '```json\n{"category": "streetlight", "severity": 2, "title": "Dark streetlight"}\n```',
        'Sure! Here it is: {"category": "streetlight", "severity": "2", "title": "Dark streetlight"} Hope that helps.',
    ],
)
def test_parse_accepts_valid_output(text):
    s = parse_suggestion(text)
    assert (s.category.value, s.severity, s.title) == ("streetlight", 2, "Dark streetlight")


@pytest.mark.parametrize(
    "text",
    [
        None,
        "",
        "I can't help with that.",
        '{"category": "volcano", "severity": 3, "title": "Lava"}',
        '{"category": "pothole", "severity": 9, "title": "Huge hole"}',
        '{"category": "pothole", "severity": 0, "title": "Hole"}',
        '{"category": "pothole", "title": "Missing severity"}',
        '{"category": "pothole", "severity": 3, "title": "x"}',
        '{"category": "pothole", "severity": 3.5, "title": "Half severity"}',
        "{not json}",
    ],
)
def test_parse_rejects_invalid_output(text):
    with pytest.raises(AIUnavailable):
        parse_suggestion(text)


# ---------- the suggestion is stored with the report ----------

def test_report_stores_ai_suggestion(post_report, make_user):
    ai = {"category": "pothole", "severity": 5, "title": "AI title"}
    r = post_report(make_user(), severity=3, title="My edited title", ai_suggestion=json.dumps(ai))
    assert r.status_code == 201
    body = r.json()
    assert body["ai_suggested"] == ai
    assert (body["severity"], body["title"]) == (3, "My edited title")  # user's edits win


def test_report_without_ai_suggestion(post_report, make_user):
    r = post_report(make_user())
    assert r.status_code == 201
    assert r.json()["ai_suggested"] is None


def test_report_rejects_malformed_ai_suggestion(post_report, make_user, fake_storage):
    r = post_report(make_user(), ai_suggestion='{"category":"pothole","severity":42,"title":"bad"}')
    assert r.status_code == 422
    assert fake_storage.uploads == []


# ---------- categories ----------

def test_every_category_is_explained_to_the_model():
    assert set(CATEGORY_HINTS) == set(Category)
    for c in Category:
        assert f"{c.value} = " in PROMPT


@pytest.mark.parametrize("category", ["drainage", "waterlogging", "footpath", "electric_wire", "traffic_signal", "fallen_tree"])
def test_parse_accepts_new_categories(category):
    s = parse_suggestion(json.dumps({"category": category, "severity": 3, "title": "Something to fix here"}))
    assert s.category.value == category


def test_report_with_new_category(post_report, make_user):
    res = post_report(make_user(), category="electric_wire", title="Wires hanging low over the footpath")
    assert res.status_code == 201, res.text
    assert res.json()["category"] == "electric_wire"
