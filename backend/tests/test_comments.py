from app.models import Role, Status


def post(client, h, rid, body="Still not fixed"):
    return client.post(f"/api/reports/{rid}/comments", json={"body": body}, headers=h)


def test_anyone_can_read_logged_in_users_can_comment(client, make_report, make_user, auth_header):
    r = make_report()
    me = make_user()
    res = post(client, auth_header(me), r.id, "  Still not fixed, a bike fell here today  ")
    assert res.status_code == 201
    body = res.json()
    assert body["body"] == "Still not fixed, a bike fell here today"  # trimmed
    assert body["author"] == {"id": me.id, "full_name": me.full_name, "role": "resident"}
    assert "email" not in body["author"]

    listed = client.get(f"/api/reports/{r.id}/comments")  # no login needed to read
    assert listed.status_code == 200
    assert [c["id"] for c in listed.json()] == [body["id"]]


def test_comment_needs_login(client, make_report):
    assert post(client, {}, make_report().id).status_code == 401


def test_every_role_can_comment_and_role_is_shown(client, make_report, make_user, auth_header):
    r = make_report()
    for role in (Role.resident, Role.admin, Role.worker):
        assert post(client, auth_header(make_user(role)), r.id, f"from {role.value}").status_code == 201
    roles = [c["author"]["role"] for c in client.get(f"/api/reports/{r.id}/comments").json()]
    assert roles == ["resident", "admin", "worker"]  # oldest first


def test_comments_allowed_on_fixed_reports(client, make_report, make_user, auth_header):
    """Residents can say a "fixed" problem came back."""
    r = make_report(status=Status.fixed)
    assert post(client, auth_header(make_user()), r.id, "It's broken again").status_code == 201


def test_body_validation(client, make_report, make_user, auth_header):
    r, h = make_report(), auth_header(make_user())
    assert post(client, h, r.id, "   ").status_code == 422
    assert post(client, h, r.id, "x" * 501).status_code == 422
    assert post(client, h, r.id, "x" * 500).status_code == 201


def test_unknown_or_merged_report(client, make_report, make_user, auth_header):
    h = auth_header(make_user())
    assert post(client, h, 99999).status_code == 404
    assert client.get("/api/reports/99999/comments").status_code == 404
    target = make_report()
    dup = make_report(merged_into=target)
    res = post(client, h, dup.id)
    assert res.status_code == 409
    assert f"#{target.id}" in res.json()["detail"]


def test_comment_count_in_feed_and_detail(client, make_report, make_user, auth_header):
    r = make_report()
    other = make_report(title="other")
    h = auth_header(make_user())
    post(client, h, r.id)
    post(client, h, r.id)
    items = {i["id"]: i for i in client.get("/api/reports").json()["items"]}
    assert items[r.id]["comment_count"] == 2
    assert items[other.id]["comment_count"] == 0
    detail = client.get(f"/api/reports/{r.id}").json()
    assert detail["comment_count"] == 2
    # the feed also carries who posted it and the note, like a post
    assert items[r.id]["reporter"]["full_name"]
    assert "description" in items[r.id]


def test_delete_own_comment_only(client, make_report, make_user, auth_header):
    r = make_report()
    author, stranger, admin = make_user(), make_user(), make_user(Role.admin)
    cid = post(client, auth_header(author), r.id).json()["id"]
    assert client.delete(f"/api/comments/{cid}", headers=auth_header(stranger)).status_code == 403
    assert client.delete(f"/api/comments/{cid}", headers=auth_header(author)).status_code == 204
    assert client.get(f"/api/reports/{r.id}/comments").json() == []
    assert client.delete(f"/api/comments/{cid}", headers=auth_header(author)).status_code == 404

    cid2 = post(client, auth_header(author), r.id).json()["id"]
    assert client.delete(f"/api/comments/{cid2}", headers=auth_header(admin)).status_code == 204  # moderation


def test_comment_rate_limit(client, make_report, make_user, auth_header):
    r, h = make_report(), auth_header(make_user())
    codes = [post(client, h, r.id, f"c{i}").status_code for i in range(31)]
    assert codes[:30] == [201] * 30
    assert codes[30] == 429


# ---------- admin: field workers overview ----------


def test_workers_overview(client, make_user, make_report, auth_header):
    admin = make_user(Role.admin)
    w1, w2 = make_user(Role.worker), make_user(Role.worker)
    h = auth_header(admin)
    a = make_report(status=Status.verified, title="a")
    b = make_report(status=Status.verified, title="b")
    client.post(f"/api/admin/reports/{a.id}/assign", json={"worker_id": w1.id, "note": ""}, headers=h)
    client.post(f"/api/admin/reports/{b.id}/assign", json={"worker_id": w1.id, "note": ""}, headers=h)
    # finish one job (admin marks fixed, which closes the assignment)
    client.patch(f"/api/admin/reports/{b.id}/status", json={"status": "fixed", "note": ""}, headers=h)

    res = client.get("/api/admin/workers", headers=h)
    assert res.status_code == 200
    rows = {row["worker"]["id"]: row for row in res.json()}
    assert set(rows) == {w1.id, w2.id}
    assert [j["report"]["title"] for j in rows[w1.id]["open_jobs"]] == ["a"]
    assert rows[w1.id]["done_jobs"] == 1
    assert rows[w2.id]["open_jobs"] == [] and rows[w2.id]["done_jobs"] == 0


def test_workers_overview_admin_only(client, make_user, auth_header):
    for role in (Role.resident, Role.worker):
        assert client.get("/api/admin/workers", headers=auth_header(make_user(role))).status_code == 403
