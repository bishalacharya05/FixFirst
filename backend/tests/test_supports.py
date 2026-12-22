from app.models import Role, Status


def support(client, h, rid):
    return client.post(f"/api/reports/{rid}/support", headers=h)


def test_support_and_unsupport(client, make_report, make_user, auth_header):
    report = make_report()
    h = auth_header(make_user())
    r = support(client, h, report.id)
    assert r.status_code == 200
    assert r.json()["supporter_count"] == 1
    assert r.json()["viewer_supports"] is True
    # idempotent: still one support (unique per user and report)
    assert support(client, h, report.id).json()["supporter_count"] == 1
    r = client.delete(f"/api/reports/{report.id}/support", headers=h)
    assert r.json()["supporter_count"] == 0
    assert r.json()["viewer_supports"] is False


def test_count_from_many_users(client, make_report, make_user, auth_header):
    report = make_report()
    for _ in range(3):
        support(client, auth_header(make_user()), report.id)
    assert client.get(f"/api/reports/{report.id}").json()["supporter_count"] == 3


def test_viewer_supports_flag_per_user(client, make_report, make_user, auth_header):
    report = make_report()
    a, b = make_user(), make_user()
    support(client, auth_header(a), report.id)
    assert client.get(f"/api/reports/{report.id}", headers=auth_header(a)).json()["viewer_supports"] is True
    assert client.get(f"/api/reports/{report.id}", headers=auth_header(b)).json()["viewer_supports"] is False
    assert client.get(f"/api/reports/{report.id}").json()["viewer_supports"] is False


def test_cannot_support_own_report(client, make_user, make_report, auth_header):
    me = make_user()
    report = make_report(reporter=me)
    assert support(client, auth_header(me), report.id).status_code == 400


def test_cannot_support_fixed_or_merged(client, make_report, make_user, auth_header):
    h = auth_header(make_user())
    fixed = make_report(status=Status.fixed)
    main = make_report()
    merged = make_report(merged_into=main)
    assert support(client, h, fixed.id).status_code == 409
    r = support(client, h, merged.id)
    assert r.status_code == 409 and f"#{main.id}" in r.json()["detail"]


def test_only_residents_support(client, make_report, make_user, auth_header):
    report = make_report()
    assert client.post(f"/api/reports/{report.id}/support").status_code == 401
    for role in (Role.admin, Role.worker):
        assert support(client, auth_header(make_user(role)), report.id).status_code == 403


def test_support_missing_report(client, make_user, auth_header):
    assert support(client, auth_header(make_user()), 99999).status_code == 404


def test_following_lists_supported_reports(client, make_report, make_user, auth_header):
    me = make_user()
    a, b, _c = make_report(title="a"), make_report(title="b"), make_report(title="c")
    support(client, auth_header(me), a.id)
    support(client, auth_header(me), b.id)
    titles = [x["title"] for x in client.get("/api/me/following", headers=auth_header(me)).json()]
    assert sorted(titles) == ["a", "b"]


def test_feed_marks_what_the_viewer_supports(client, make_report, make_user, auth_header):
    a, b = make_report(title="a"), make_report(title="b")
    me = make_user()
    support(client, auth_header(me), a.id)
    flags = {i["title"]: i["viewer_supports"] for i in client.get("/api/reports", headers=auth_header(me)).json()["items"]}
    assert flags == {"a": True, "b": False}
    anon = client.get("/api/reports").json()["items"]
    assert not any(i["viewer_supports"] for i in anon)
