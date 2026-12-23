"""Integration tests run against a REAL PostgreSQL database with the Talentra schema.

SAFETY: tests create and then delete their own rows (emails ending @pytest.talentra.test).
They refuse to run unless DB_NAME contains 'test' and TALENTRA_TEST_DB=1, so they can never
touch your working `postgres` database by accident. Point them at a scratch copy.
"""
import os
import sys
import uuid

import pytest
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

if os.getenv("TALENTRA_TEST_DB") != "1" or "test" not in os.getenv("DB_NAME", "").lower():
    pytest.exit("Refusing to run: set TALENTRA_TEST_DB=1 and use a scratch database whose name contains 'test' "
                "(DB_NAME in backend/.env). See README > Testing.", returncode=2)

import db  # noqa: E402
from app import create_app  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402

DOMAIN = "@pytest.talentra.test"
PASSWORD = "Passw0rd!test"


def _cleanup():
    pat = "%" + DOMAIN
    with db.transaction() as cur:
        cur.execute("CREATE TEMP TABLE _u ON COMMIT DROP AS SELECT id FROM app_user WHERE email LIKE %s", (pat,))
        if os.getenv("BILLING_ENABLED") == "1":
            cur.execute("DELETE FROM user_session WHERE user_id IN (SELECT id FROM _u)")
            cur.execute("DELETE FROM user_device WHERE user_id IN (SELECT id FROM _u)")
        for sql in (
            "DELETE FROM sourced_candidate WHERE sourcing_request_id IN (SELECT id FROM sourcing_request WHERE recruiter_id IN (SELECT id FROM recruiter WHERE user_id IN (SELECT id FROM _u)))",
            "DELETE FROM sourcing_request WHERE recruiter_id IN (SELECT id FROM recruiter WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM job_assignment WHERE recruiter_id IN (SELECT id FROM recruiter WHERE user_id IN (SELECT id FROM _u)) OR job_id IN (SELECT id FROM job WHERE employer_id IN (SELECT id FROM employer WHERE user_id IN (SELECT id FROM _u)))",
            "DELETE FROM application WHERE candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u)) OR job_id IN (SELECT id FROM job WHERE employer_id IN (SELECT id FROM employer WHERE user_id IN (SELECT id FROM _u)))",
            "DELETE FROM job_skill WHERE job_id IN (SELECT id FROM job WHERE employer_id IN (SELECT id FROM employer WHERE user_id IN (SELECT id FROM _u)))",
            "DELETE FROM job WHERE employer_id IN (SELECT id FROM employer WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM candidate_skill WHERE candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM education WHERE candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM experience WHERE candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM candidate_activity WHERE candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM profile_view WHERE viewer_user_id IN (SELECT id FROM _u) OR candidate_id IN (SELECT id FROM candidate WHERE user_id IN (SELECT id FROM _u))",
            "DELETE FROM notification WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM audit_log WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM error_log WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM organisation_member WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM recruiter WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM candidate WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM employer WHERE user_id IN (SELECT id FROM _u)",
            "DELETE FROM app_user WHERE id IN (SELECT id FROM _u)",
        ):
            cur.execute(sql)


@pytest.fixture(scope="session")
def app():
    _cleanup()
    app = create_app()
    app.config["TESTING"] = True
    yield app
    _cleanup()
    db.close_pool()


@pytest.fixture()
def client(app):
    return app.test_client()


def _email(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:8]}{DOMAIN}"


@pytest.fixture()
def make_client(app):
    return app.test_client


def register(client, role, **profile):
    email = _email(role)
    payload = {"email": email, "password": PASSWORD, "role": role, "profile": profile}
    r = client.post("/api/auth/register", json=payload)
    assert r.status_code == 201, r.get_json()
    return email, r.get_json()["user"]


@pytest.fixture()
def candidate(app):
    c = app.test_client()
    email, user = register(c, "candidate", first_name="Test", last_name="Candidate", location="Chennai")
    c.user, c.email = user, email
    return c


@pytest.fixture()
def employer(app):
    c = app.test_client()
    email, user = register(c, "employer", company_name="Pytest Corp", industry="Software", location="Chennai")
    c.user, c.email = user, email
    return c


@pytest.fixture()
def other_employer(app):
    c = app.test_client()
    email, user = register(c, "employer", company_name="Other Pytest Corp")
    c.user, c.email = user, email
    return c


def _staff(app, role, extra=None):
    email = _email(role)
    with db.transaction() as cur:
        cur.execute("INSERT INTO app_user (email, password_hash, role) VALUES (%s,%s,%s) RETURNING id",
                    (email, generate_password_hash(PASSWORD), role))
        uid = cur.fetchone()["id"]
        if extra:
            extra(cur, uid)
    c = app.test_client()
    r = c.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.get_json()
    c.user = r.get_json()["user"]
    return c


@pytest.fixture()
def admin(app):
    return _staff(app, "admin")


@pytest.fixture()
def super_admin(app):
    return _staff(app, "super_admin")


@pytest.fixture()
def recruiter(app):
    def extra(cur, uid):
        cur.execute("SELECT id FROM organisation WHERE organisation_type = 'recruitment_agency' ORDER BY id LIMIT 1")
        org = cur.fetchone()["id"]
        cur.execute("INSERT INTO recruiter (user_id, organisation_id, first_name) VALUES (%s,%s,'Pytest')", (uid, org))
    return _staff(app, "recruiter", extra)


def job_payload(**over):
    p = {"title": "Pytest Backend Engineer", "description": "Build and maintain backend services for tests.",
         "job_type": "permanent", "location": "Chennai", "work_mode": "hybrid", "min_salary": 500000,
         "max_salary": 900000, "currency": "INR", "skills": [{"skill_id": 1, "is_required": True}]}
    p.update(over)
    return p


@pytest.fixture()
def live_job(employer):
    r = employer.post("/api/employer/jobs", json=job_payload(publish=True))
    assert r.status_code == 201, r.get_json()
    return r.get_json()["job_id"]
