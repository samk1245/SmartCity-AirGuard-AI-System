import uuid
from fastapi.testclient import TestClient
from app.main import app
from app.core.rate_limit import SlidingWindowRateLimiter
from app.db.database import SessionLocal
from app.db.seed import seed_default_users

client = TestClient(app)

_db = SessionLocal()
try:
    seed_default_users(_db)
finally:
    _db.close()


def _register_and_login(email: str, full_name: str, password: str = "Secret@123"):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "password": password,
            "preferred_city": "Delhi",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert "access_token" in data
    assert data["user"]["role"] == "citizen"
    return data["access_token"], data["user"]


def test_auth_register_login_and_profile():
    unique = uuid.uuid4().hex[:8]
    email = f"user_{unique}@example.com"
    token, user = _register_and_login(email, "Test Citizen")

    # Duplicate registration must return 409
    dup = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": "Dup", "password": "Secret@123"},
    )
    assert dup.status_code == 409

    # Wrong password must return 401
    bad_login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Valid login
    ok_login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "Secret@123"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["user"]["email"] == email

    # Profile read & update
    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["full_name"] == "Test Citizen"

    upd = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"preferred_city": "Mumbai", "alert_aqi_threshold": 175.0},
    )
    assert upd.status_code == 200
    assert upd.json()["preferred_city"] == "Mumbai"
    assert upd.json()["alert_aqi_threshold"] == 175.0


def test_user_data_isolation():
    unique = uuid.uuid4().hex[:8]
    token_a, _ = _register_and_login(f"a_{unique}@example.com", "User A")
    token_b, _ = _register_and_login(f"b_{unique}@example.com", "User B")

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # User A adds a favorite city and alert preference
    fav_resp = client.post("/api/user/favorites", headers=headers_a, json={"city_name": "Pune"})
    assert fav_resp.status_code == 201

    pref_resp = client.post(
        "/api/user/alert-preferences",
        headers=headers_a,
        json={"city_name": "Pune", "pollutant": "pm25", "threshold": 90.0, "severity": "Warning"},
    )
    assert pref_resp.status_code == 201
    pref_id = pref_resp.json()["id"]

    # User B must NOT see User A's favorite or alert preference, nor delete it
    b_favs = client.get("/api/user/favorites", headers=headers_b).json()
    assert all(f["city_name"] != "Pune" for f in b_favs)

    b_prefs = client.get("/api/user/alert-preferences", headers=headers_b).json()
    assert all(p["id"] != pref_id for p in b_prefs)

    del_attempt = client.delete(f"/api/user/alert-preferences/{pref_id}", headers=headers_b)
    assert del_attempt.status_code == 404


def test_admin_rbac_and_endpoints():
    # Unauthenticated request must fail with 401
    unauth = client.get("/api/admin/overview")
    assert unauth.status_code == 401

    # Citizen user must fail with 403
    unique = uuid.uuid4().hex[:8]
    citizen_token, _ = _register_and_login(f"cit_{unique}@example.com", "Citizen")
    cit_resp = client.get(
        "/api/admin/overview",
        headers={"Authorization": f"Bearer {citizen_token}"},
    )
    assert cit_resp.status_code == 403

    # Seeded admin user must succeed
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@airguard.ai", "password": "Admin@123"},
    )
    assert admin_login.status_code == 200, admin_login.text
    admin_token = admin_login.json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    overview = client.get("/api/admin/overview", headers=admin_headers)
    assert overview.status_code == 200
    body = overview.json()
    assert body["api_health"]["status"] == "operational"
    assert body["database_stats"]["cities_count"] > 0

    users = client.get("/api/admin/users", headers=admin_headers)
    assert users.status_code == 200
    assert len(users.json()) >= 2

    logs = client.get("/api/admin/logs?limit=10", headers=admin_headers)
    assert logs.status_code == 200
    assert isinstance(logs.json(), list)


def test_sliding_window_rate_limiter():
    limiter = SlidingWindowRateLimiter(limit_per_minute=10)
    for _ in range(10):
        allowed, _ = limiter.allow("127.0.0.1")
        assert allowed is True
    allowed, retry_after = limiter.allow("127.0.0.1")
    assert allowed is False
    assert retry_after >= 1
