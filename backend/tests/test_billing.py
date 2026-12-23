"""Run on a migrated disposable database. Each scenario rolls its own fixtures back."""

from contextlib import contextmanager
from uuid import uuid4

import pytest
from conftest import PASSWORD

import db


@pytest.fixture(autouse=True)
def billing_transaction(app, monkeypatch):
    if not app.config["BILLING_ENABLED"]:
        pytest.skip("Set BILLING_ENABLED=1 after install-billing")
    monkeypatch.setitem(app.config, "BILLING_SIMULATION", True)
    pool = db._get_pool()
    conn = pool.getconn()

    @contextmanager
    def transaction():
        with conn.cursor(cursor_factory=db.RealDictCursor) as cur:
            cur.execute("SAVEPOINT billing_case")
            try:
                yield cur
            except Exception:
                cur.execute("ROLLBACK TO billing_case")
                raise
            finally:
                cur.execute("RELEASE SAVEPOINT billing_case")

    monkeypatch.setattr(db, "transaction", transaction)
    try:
        yield
    finally:
        conn.rollback()
        pool.putconn(conn)


def read(client):
    response = client.get("/api/billing/" + client.user["role"])
    assert response.status_code == 200, response.json
    return response.json["data"]


def write(client, kind, expected=200, key=None, **body):
    response = client.post(
        "/api/billing/" + client.user["role"] + "/actions",
        headers={"Idempotency-Key": key or str(uuid4())},
        json={"type": kind, **body},
    )
    assert response.status_code == expected, response.json
    return response.json


def plan(admin):
    name = uuid4().hex
    data = write(
        admin,
        "plan",
        name=name,
        Monthly="299",
        Quarterly="799",
        Yearly="2999",
        enabled="true",
    )["data"]
    return next(p for p in data["plans"] if p["name"] == name)


def test_wallet(candidate, admin, make_client):
    assert make_client().get("/api/billing/admin").status_code == 401
    assert candidate.get("/api/billing/employer").status_code == 403
    write(candidate, "approve", 403, id="1")
    write(candidate, "consume", 409, id="profile-boost")
    key = str(uuid4())
    for _ in range(2):
        data = write(candidate, "recharge", amount=50000, method="UPI", key=key)["data"]
        assert data["wallet"]["balance"] == 500
        assert len(data["invoices"]) == 1
    write(candidate, "recharge", 409, amount=10000, method="Card", key=key)
    write(candidate, "recharge", 422, amount=-1, method="UPI")
    write(candidate, "recharge", 422, amount=100, method="Card", user_id="1")
    pid = data["payments"][0]["id"]
    data = write(candidate, "refund", id=pid, reason="Wrong recharge")["data"]
    write(candidate, "refund", 409, id=pid, reason="Duplicate")
    rid = data["refunds"][0]["id"]
    write(admin, "approve", id=rid)
    write(admin, "approve", 409, id=rid)
    assert read(candidate)["wallet"]["balance"] == 0
    assert read(candidate)["payments"][0]["status"] == "Refunded"
    write(candidate, "recharge", amount=2000, method="UPI")
    write(candidate, "consume", id="profile-boost")
    assert read(candidate)["wallet"]["used"] == 20
    write(candidate, "consume", 409, id="profile-boost")
    assert (
        db.fetch_value(
            "SELECT count(*) FROM audit_log WHERE user_id=%s AND action='BILLING_CONSUME'",
            (candidate.user["id"],),
        )
        == 1
    )


def test_terms_and_downloads(admin, employer, other_employer, candidate, live_job):
    p = plan(admin)
    fields = {"id": p["id"], "cycle": "Monthly", "method": "Card"}
    write(employer, "subscribe", 409, amount=1, **fields)
    d = write(employer, "subscribe", amount=29900, **fields)["data"]
    assert d["members"][0]["locked"] and d["licence"]["status"] == "Active"
    assert read(other_employer)["payments"] == []
    write(other_employer, "refund", 403, id=d["payments"][0]["id"], reason="Not mine")
    cid = db.fetch_value(
        "SELECT id FROM candidate WHERE user_id=%s", (candidate.user["id"],)
    )
    write(employer, "download", 403, id=str(cid))
    db.execute(
        "INSERT INTO application(candidate_id,job_id) VALUES(%s,%s)", (cid, live_job)
    )
    assert write(employer, "download", id=str(cid))["profile"]["id"] == str(cid)
    assert read(employer)["allowance"] == d["allowance"] - 5
    db.execute(
        "INSERT INTO candidate_block(candidate_id,blocked_user_id) VALUES(%s,%s)",
        (cid, employer.user["id"]),
    )
    write(employer, "download", 403, id=str(cid))
    assert read(employer)["downloads"] == []
    assert write(employer, "cancel")["data"]["subscription"]["status"] == "Cancelled"
    assert (
        write(employer, "subscribe", amount=29900, **fields)["data"]["subscription"][
            "until"
        ]
        > d["subscription"]["until"]
    )


def test_sessions(candidate, make_client):
    other = make_client()
    login = {"email": candidate.email, "password": PASSWORD}
    assert other.post("/api/auth/login", json=login).status_code == 200
    data = read(candidate)
    assert len(data["sessions"]) == 2
    did = next(d["id"] for d in data["devices"] if not d["current"])
    write(candidate, "others")
    assert other.get("/api/billing/candidate").status_code == 401
    assert other.post("/api/auth/login", json=login).status_code == 200
    write(candidate, "device", id=did)
    assert other.get("/api/billing/candidate").status_code == 401
    assert other.post("/api/auth/login", json=login).status_code == 403


def test_licence(admin, employer, recruiter):
    p = plan(admin)
    write(
        employer, "subscribe", id=p["id"], cycle="Yearly", method="UPI", amount=299900
    )
    org = db.fetch_value(
        "SELECT organisation_id FROM organisation_member WHERE user_id=%s",
        (employer.user["id"],),
    )
    uid = recruiter.user["id"]
    write(employer, "invite", 409, email=recruiter.user["email"])
    db.execute("UPDATE recruiter SET organisation_id=%s WHERE user_id=%s", (org, uid))
    d = write(employer, "invite", email=recruiter.user["email"])["data"]
    mid = next(m["id"] for m in d["members"] if not m["locked"])
    assert read(recruiter)["allowance"] == 0
    write(employer, "assign", id=mid)
    assert read(recruiter)["allowance"] > 0
    write(employer, "assign", 409, id=mid)
    write(employer, "revoke", id=mid)
    assert read(recruiter)["allowance"] == 0
    write(employer, "remove", id=mid)
    assert read(recruiter)["allowance"] == 0


def test_plan_edit_limits_and_refund(admin, employer):
    p = plan(admin)
    edit = {
        "id": p["id"],
        "name": p["name"],
        "Monthly": "501.25",
        "Quarterly": "1400",
        "Yearly": "5000",
    }
    write(admin, "plan", enabled="false", **edit)
    subscribe = {
        "id": p["id"],
        "cycle": "Monthly",
        "amount": 50125,
        "method": "Net banking",
    }
    write(employer, "subscribe", 409, **subscribe)
    write(admin, "plan", enabled="true", **edit)
    d = write(employer, "subscribe", **subscribe)["data"]
    assert d["invoices"][0]["amount"] == 50125
    req = write(
        employer, "refund", id=d["payments"][0]["id"], reason="Accidental purchase"
    )["data"]
    write(admin, "approve", id=req["refunds"][0]["id"])
    assert read(employer)["allowance"] == 0
    assert read(employer)["payments"][0]["status"] == "Refunded"


def test_simulation_switch(candidate, app, monkeypatch):
    monkeypatch.setitem(app.config, "BILLING_SIMULATION", False)
    write(candidate, "recharge", 403, amount=2000, method="Card")
    assert read(candidate)["payments"] == []
