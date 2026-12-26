from datetime import timedelta

import jwt
import pytest
from sqlalchemy import select

from app.core.cache import check_rate_limit
from app.core.errors import RateLimited
from app.core.security import hash_password, verify_password
from app.db.models import AuditLog, Notification, User
from tests.conftest import PASSWORD

LOGIN = "/api/v1/auth/login"
REFRESH = "/api/v1/auth/refresh"


def test_password_is_stored_as_argon2_hash(user, db):
    stored = db.get(User, user.id).password_hash
    assert stored.startswith("$argon2id$") and PASSWORD not in stored
    assert verify_password(PASSWORD, stored)
    assert not verify_password("wrong-password", stored)
    assert not verify_password(PASSWORD, None)


def test_hashes_are_salted():
    assert hash_password(PASSWORD) != hash_password(PASSWORD)


def test_register_normalizes_email_and_rejects_duplicates(client, user):
    body = {"email": "ASHA@Example.com", "full_name": "Asha Again", "password": PASSWORD}
    response = client.post("/api/v1/auth/register", json=body)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"email": "not-an-email"}, "email"),
        ({"password": "short"}, "password"),
        ({"full_name": " "}, "full_name"),
    ],
)
def test_register_reports_invalid_fields(client, change, field):
    body = {"email": "new@example.com", "full_name": "New User", "password": PASSWORD} | change
    response = client.post("/api/v1/auth/register", json=body)
    assert response.status_code == 422
    assert field in response.json()["error"]["fields"]


def test_register_cannot_choose_a_role(client):
    body = {"email": "x@example.com", "full_name": "Eve X", "password": PASSWORD, "role": "admin"}
    response = client.post("/api/v1/auth/register", json=body)
    assert response.json()["user"]["role"] != "admin"


def test_login_gives_the_same_error_for_unknown_email_and_wrong_password(client, user):
    wrong = client.post(LOGIN, json={"email": user.email, "password": "wrong-password"})
    unknown = client.post(LOGIN, json={"email": "nobody@example.com", "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_refresh_cookie_is_protected(client, user):
    response = client.post(LOGIN, json={"email": user.email, "password": PASSWORD})
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie
    assert "refresh_token" not in response.json()


@pytest.mark.parametrize(("seconds", "status"), [(30, 200), (0, 401)])
def test_old_refresh_token_works_only_for_a_short_time(client, user, monkeypatch, seconds, status):
    """The browser may still send the old cookie when a page is reloaded too early."""
    monkeypatch.setattr("app.services.auth.OLD_TOKEN_TIME", timedelta(seconds=seconds))
    old = client.cookies["refresh_token"]
    assert client.post(REFRESH).status_code == 200
    assert client.cookies["refresh_token"] != old
    client.cookies.clear()
    client.cookies.set("refresh_token", old, path="/api/v1/auth")
    assert client.post(REFRESH).status_code == status


def test_logout_revokes_the_refresh_token(client, user):
    token = client.cookies["refresh_token"]
    assert client.post("/api/v1/auth/logout").status_code == 204
    client.cookies.set("refresh_token", token, path="/api/v1/auth")
    assert client.post(REFRESH).status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        "garbage",
        jwt.encode({"sub": "x", "exp": 9999999999}, "k" * 40, "HS256"),
        jwt.encode({"sub": "x", "exp": 9999999999}, "", "none"),
    ],
)
def test_forged_tokens_are_rejected(client, token):
    response = client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_password_change_requires_current_and_ends_other_sessions(client, user):
    old_cookie = client.cookies["refresh_token"]
    bad = user.post("/me/password", json={"current_password": "nope", "new_password": "x" * 12})
    assert bad.status_code == 400
    new = "another-long-password"
    ok = user.post("/me/password", json={"current_password": PASSWORD, "new_password": new})
    assert ok.status_code == 200
    client.cookies.clear()
    client.cookies.set("refresh_token", old_cookie, path="/api/v1/auth")
    assert client.post(REFRESH).status_code == 401
    assert client.post(LOGIN, json={"email": user.email, "password": new}).status_code == 200


def test_profile_update(user):
    body = user.patch("/me", json={"full_name": "Asha Rao", "theme": "dark"}).json()
    assert (body["full_name"], body["theme"]) == ("Asha Rao", "dark")
    assert user.patch("/me", json={"theme": "neon"}).status_code == 422


def test_admin_routes_need_the_admin_role(client, user):
    assert client.get("/api/v1/admin/users").status_code == 401
    assert user.get("/admin/users").status_code == 403
    assert user.get("/admin/audit").status_code == 403


def test_admin_deactivates_a_user_immediately(client, user, admin, db):
    response = admin.patch(f"/admin/users/{user.id}", json={"is_active": False})
    assert response.status_code == 200
    assert user.get("/me").status_code == 401
    login = client.post(LOGIN, json={"email": user.email, "password": PASSWORD})
    assert login.status_code == 401
    entry = db.scalar(select(AuditLog).where(AuditLog.action == "user.updated"))
    assert entry.target == user.email and entry.detail == {"is_active": False}


def test_admin_cannot_lock_themselves_out(admin):
    assert admin.patch(f"/admin/users/{admin.id}", json={"is_active": False}).status_code == 400


def test_user_search_treats_wildcards_literally(admin, user):
    assert admin.get("/admin/users", params={"q": "asha"}).json()["total"] == 1
    assert admin.get("/admin/users", params={"q": "%"}).json()["total"] == 0


def test_notifications_are_private_and_can_be_read(user, admin, db):
    db.add_all(
        [
            Notification(user_id=user.id, title="Mine", body="b"),
            Notification(user_id=admin.id, title="Theirs", body="b"),
        ]
    )
    db.commit()
    body = user.get("/notifications").json()
    assert [n["title"] for n in body["items"]] == ["Mine"] and body["unread"] == 1
    assert user.post("/notifications/read").status_code == 204
    assert user.get("/notifications").json()["unread"] == 0
    assert admin.get("/notifications").json()["unread"] == 1


def test_rate_limit_blocks_after_the_limit():
    for _ in range(3):
        check_rate_limit("k", 3, 60)
    with pytest.raises(RateLimited):
        check_rate_limit("k", 3, 60)


def test_health_and_security_headers(client):
    response = client.get("/api/health/ready")
    assert response.json() == {"status": "ok", "database": "ok", "cache": "memory"}
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "default-src 'self'" in response.headers["content-security-policy"]
