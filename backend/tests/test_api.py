import pytest

import db
from conftest import PASSWORD, job_payload


# ------------------------------------------------------------- platform
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.get_json()["database"] == "connected"


def test_existing_data_present(client):
    stats = client.get("/api/public/stats").get_json()["stats"]
    assert stats["candidates"] >= 10000 and stats["applications"] >= 20000


def test_unknown_route_is_json_404(client):
    r = client.get("/api/nope")
    assert r.status_code == 404 and r.get_json()["success"] is False


# ------------------------------------------------------------- auth
def test_register_validation_and_duplicates(client):
    r = client.post("/api/auth/register", json={"email": "bad", "password": "short", "role": "candidate", "profile": {}})
    assert r.status_code == 422
    errs = r.get_json()["errors"]
    assert {"email", "password", "profile.first_name"} <= set(errs)

    ok = {"email": "dupe@pytest.talentra.test", "password": PASSWORD, "role": "candidate", "profile": {"first_name": "Dupe"}}
    assert client.post("/api/auth/register", json=ok).status_code == 201
    assert client.post("/api/auth/register", json=ok).status_code == 409


@pytest.mark.parametrize("role", ["admin", "super_admin", "recruiter", "consultant"])
def test_cannot_self_register_privileged_roles(client, role):
    r = client.post("/api/auth/register", json={"email": f"x-{role}@pytest.talentra.test", "password": PASSWORD,
                                                  "role": role, "profile": {"first_name": "X"}})
    assert r.status_code == 422
    assert db.fetch_one("SELECT 1 FROM app_user WHERE email = %s", (f"x-{role}@pytest.talentra.test",)) is None


def test_password_is_hashed(candidate):
    h = db.fetch_value("SELECT password_hash FROM app_user WHERE email = %s", (candidate.email,))
    assert PASSWORD not in h and h.startswith(("scrypt:", "pbkdf2:"))


def test_login_me_logout_cycle(app, candidate):
    c = app.test_client()
    assert c.get("/api/auth/me").get_json()["authenticated"] is False
    assert c.post("/api/auth/login", json={"email": candidate.email, "password": "wrong-pass1"}).status_code == 401
    r = c.post("/api/auth/login", json={"email": candidate.email.upper(), "password": PASSWORD})
    assert r.status_code == 200 and r.get_json()["user"]["home"] == "/candidate"
    me = c.get("/api/auth/me").get_json()
    assert me["authenticated"] and me["user"]["role"] == "candidate" and me["user"]["name"].startswith("Test")
    c.post("/api/auth/logout")
    assert c.get("/api/auth/me").get_json()["authenticated"] is False


def test_seeded_placeholder_hash_cannot_login(client):
    r = client.post("/api/auth/login", json={"email": "arun@gmail.com", "password": PASSWORD})
    assert r.status_code == 401  # must fail cleanly, not 500


def test_inactive_account_blocked(app, candidate, admin):
    uid = candidate.user["id"]
    assert admin.patch(f"/api/admin/users/{uid}", json={"is_active": False}).status_code == 200
    c = app.test_client()
    assert c.post("/api/auth/login", json={"email": candidate.email, "password": PASSWORD}).status_code == 403
    assert candidate.get("/api/candidate/dashboard").status_code == 401  # live session is invalidated too
    admin.patch(f"/api/admin/users/{uid}", json={"is_active": True})


def test_role_in_request_body_is_ignored(candidate):
    candidate.put("/api/candidate/profile", json={"first_name": "Test", "role": "admin"})
    assert db.fetch_value("SELECT role FROM app_user WHERE email = %s", (candidate.email,)) == "candidate"


def test_json_content_type_required_for_writes(candidate):
    r = candidate.post("/api/candidate/applications", data="job_id=1", content_type="application/x-www-form-urlencoded")
    assert r.status_code == 415


# ------------------------------------------------------------- jobs (public)
def test_job_listing_filters(client):
    r = client.get("/api/jobs?per_page=5").get_json()
    assert r["success"] and r["pagination"]["total"] > 0 and len(r["jobs"]) <= 5
    j = r["jobs"][0]
    assert {"title", "company_name", "skills", "applicants"} <= set(j)
    only_remote = client.get("/api/jobs?work_mode=remote&per_page=50").get_json()["jobs"]
    assert only_remote and all(x["work_mode"] == "remote" for x in only_remote)
    loc = j["location"]
    assert all(loc.lower() in x["location"].lower() for x in client.get(f"/api/jobs?location={loc}").get_json()["jobs"])
    # LIKE wildcards are escaped, not interpreted
    assert client.get("/api/jobs?q=%25%25%25").get_json()["pagination"]["total"] == 0
    # SQL-injection style input is harmless
    assert client.get("/api/jobs?q=' OR 1=1 --").status_code == 200
    assert client.get("/api/jobs?sort=posted_at;DROP TABLE job").status_code == 200
    assert db.fetch_value("SELECT COUNT(*) FROM job") >= 2000


def test_public_listing_hides_non_open_and_expired(client):
    ids = {j["id"] for j in client.get("/api/jobs?per_page=50").get_json()["jobs"]}
    bad = db.fetch_all("SELECT id FROM job WHERE status <> 'open' OR closing_at < NOW() LIMIT 50")
    assert not ids & {b["id"] for b in bad}


def test_job_detail(client):
    jid = client.get("/api/jobs?per_page=1").get_json()["jobs"][0]["id"]
    d = client.get(f"/api/jobs/{jid}").get_json()["job"]
    assert d["description"] and "company_name" in d
    draft = db.fetch_value("SELECT id FROM job WHERE status = 'draft' LIMIT 1")
    assert client.get(f"/api/jobs/{draft}").status_code == 404


# ------------------------------------------------------------- candidate
def test_candidate_endpoints_require_candidate_role(client, employer):
    assert client.get("/api/candidate/dashboard").status_code == 401
    assert employer.get("/api/candidate/dashboard").status_code == 403
    assert employer.post("/api/candidate/applications", json={"job_id": 1}).status_code == 403


def test_candidate_profile_education_experience_skills(candidate):
    r = candidate.put("/api/candidate/profile", json={"first_name": "Asha", "phone": "+91 98765 43210", "summary": "Engineer"})
    assert r.status_code == 200 and r.get_json()["profile"]["first_name"] == "Asha"
    assert candidate.put("/api/candidate/profile", json={"first_name": ""}).status_code == 422
    assert candidate.put("/api/candidate/profile", json={"first_name": "A", "phone": "abc"}).status_code == 422

    assert candidate.post("/api/candidate/education", json={"institution_name": "IIT", "degree": "BTech",
                          "start_date": "2015-06-01", "end_date": "2019-05-01"}).status_code == 201
    bad = candidate.post("/api/candidate/education", json={"institution_name": "X", "start_date": "2019-01-01", "end_date": "2018-01-01"})
    assert bad.status_code == 422 and "end_date" in bad.get_json()["errors"]
    assert candidate.post("/api/candidate/experience", json={"company_name": "Acme", "job_title": "Dev"}).status_code == 201

    assert candidate.post("/api/candidate/skills", json={"skill_id": 1, "proficiency_level": "expert", "years_of_experience": 3}).status_code == 201
    # same skill again updates instead of violating the unique constraint
    assert candidate.post("/api/candidate/skills", json={"skill_id": 1, "proficiency_level": "advanced"}).status_code == 201
    assert candidate.post("/api/candidate/skills", json={"skill_id": 1, "proficiency_level": "godlike"}).status_code == 422
    assert candidate.post("/api/candidate/skills", json={"skill_id": 999999}).status_code == 404

    p = candidate.get("/api/candidate/profile").get_json()
    assert len(p["profile"]["education"]) == 1 and len(p["profile"]["skills"]) == 1
    assert p["profile"]["skills"][0]["proficiency_level"] == "advanced"
    assert p["completeness"]["percent"] > 50

    edu_id = p["profile"]["education"][0]["id"]
    assert candidate.delete(f"/api/candidate/education/{edu_id}").status_code == 200
    assert candidate.delete(f"/api/candidate/education/{edu_id}").status_code == 404


def test_cannot_edit_another_candidates_records(app, candidate):
    other = app.test_client()
    from conftest import register
    register(other, "candidate", first_name="Other")
    other.post("/api/candidate/education", json={"institution_name": "Private U"})
    eid = other.get("/api/candidate/profile").get_json()["profile"]["education"][0]["id"]
    assert candidate.put(f"/api/candidate/education/{eid}", json={"institution_name": "Hacked"}).status_code == 404
    assert candidate.delete(f"/api/candidate/education/{eid}").status_code == 404


def test_apply_duplicate_withdraw_flow(candidate, live_job):
    r = candidate.post("/api/candidate/applications", json={"job_id": live_job, "cover_letter": "Hello"})
    assert r.status_code == 201
    app_id = r.get_json()["application"]["id"]
    dup = candidate.post("/api/candidate/applications", json={"job_id": live_job})
    assert dup.status_code == 409
    assert db.fetch_value("SELECT COUNT(*) FROM application WHERE job_id = %s", (live_job,)) == 1

    lst = candidate.get("/api/candidate/applications").get_json()
    assert lst["applications"][0]["status"] == "submitted" and lst["applications"][0]["can_withdraw"]
    d = candidate.get("/api/candidate/dashboard").get_json()
    assert d["stats"]["total"] == 1 and d["stats"]["pending"] == 1
    assert candidate.get(f"/api/jobs/{live_job}").get_json()["job"]["application"]["id"] == app_id

    assert candidate.delete(f"/api/candidate/applications/{app_id}").status_code == 200
    assert candidate.delete(f"/api/candidate/applications/{app_id}").status_code == 409
    again = candidate.post("/api/candidate/applications", json={"job_id": live_job})
    assert again.status_code == 409 and "withdrew" in again.get_json()["message"]


def test_cannot_apply_to_unavailable_jobs(candidate, employer):
    draft = employer.post("/api/employer/jobs", json=job_payload()).get_json()["job_id"]
    assert candidate.post("/api/candidate/applications", json={"job_id": draft}).status_code == 404
    assert candidate.post("/api/candidate/applications", json={"job_id": 99999999}).status_code == 404
    assert candidate.post("/api/candidate/applications", json={"job_id": "abc"}).status_code == 422


def test_cannot_withdraw_someone_elses_application(app, candidate, live_job):
    from conftest import register
    other = app.test_client()
    register(other, "candidate", first_name="Other")
    aid = other.post("/api/candidate/applications", json={"job_id": live_job}).get_json()["application"]["id"]
    assert candidate.delete(f"/api/candidate/applications/{aid}").status_code == 404


def test_recommended_and_recently_viewed(candidate, live_job):
    candidate.post("/api/candidate/skills", json={"skill_id": 1})
    candidate.get(f"/api/jobs/{live_job}")
    d = candidate.get("/api/candidate/dashboard").get_json()
    assert any(j["id"] == live_job for j in d["recently_viewed"])
    assert d["recommended_jobs"] and d["recommended_jobs"][0]["matching_skills"] >= 1


# ------------------------------------------------------------- employer
def test_employer_job_lifecycle(employer, client):
    r = employer.post("/api/employer/jobs", json=job_payload())
    assert r.status_code == 201
    jid = r.get_json()["job_id"]
    assert employer.get(f"/api/employer/jobs/{jid}").get_json()["job"]["status"] == "draft"
    assert client.get(f"/api/jobs/{jid}").status_code == 404  # drafts are not public

    assert employer.post(f"/api/employer/jobs/{jid}/publish").status_code == 200
    assert client.get(f"/api/jobs/{jid}").status_code == 200
    assert employer.post(f"/api/employer/jobs/{jid}/publish").status_code == 409  # already open
    assert employer.post(f"/api/employer/jobs/{jid}/pause").status_code == 200
    assert client.get(f"/api/jobs/{jid}").status_code == 404
    assert employer.post(f"/api/employer/jobs/{jid}/publish").status_code == 200
    assert employer.post(f"/api/employer/jobs/{jid}/fill").status_code == 200
    assert employer.post(f"/api/employer/jobs/{jid}/explode").status_code == 400

    up = employer.put(f"/api/employer/jobs/{jid}", json=job_payload(title="Renamed role", skills=[{"skill_id": 5}, {"skill_id": 6}]))
    assert up.status_code == 200 and {s["id"] for s in up.get_json()["job"]["skills"]} == {5, 6}
    d = employer.get("/api/employer/dashboard").get_json()
    assert d["stats"]["total_jobs"] == 1 and d["stats"]["filled_jobs"] == 1


def test_employer_job_validation_uses_real_db_enums(employer):
    assert employer.post("/api/employer/jobs", json=job_payload(job_type="full_time")).status_code == 422
    assert employer.post("/api/employer/jobs", json=job_payload(work_mode="moon")).status_code == 422
    assert employer.post("/api/employer/jobs", json=job_payload(min_salary=900, max_salary=100)).status_code == 422
    assert employer.post("/api/employer/jobs", json=job_payload(closing_at="2001-01-01T00:00:00Z")).status_code == 422
    assert employer.post("/api/employer/jobs", json=job_payload(skills=[{"skill_id": 424242}])).status_code == 422
    assert employer.post("/api/employer/jobs", json=job_payload(title="")).status_code == 422
    assert employer.get("/api/employer/jobs").get_json()["pagination"]["total"] == 0  # failures left nothing behind


def test_employer_applicants_and_status(employer, candidate, live_job):
    aid = candidate.post("/api/candidate/applications", json={"job_id": live_job, "cover_letter": "Hi"}).get_json()["application"]["id"]
    lst = employer.get("/api/employer/applications").get_json()
    assert lst["pagination"]["total"] == 1 and lst["applications"][0]["email"] == candidate.email
    detail = employer.get(f"/api/employer/applications/{aid}").get_json()["application"]
    assert detail["cover_letter"] == "Hi" and "skills" in detail and "education" in detail

    assert employer.patch(f"/api/employer/applications/{aid}", json={"status": "shortlisted"}).status_code == 200
    assert employer.patch(f"/api/employer/applications/{aid}", json={"status": "withdrawn"}).status_code == 422
    assert employer.patch(f"/api/employer/applications/{aid}", json={"status": "maybe"}).status_code == 422
    assert candidate.get("/api/candidate/applications").get_json()["applications"][0]["status"] == "shortlisted"
    n = candidate.get("/api/notifications").get_json()
    assert n["unread"] >= 1 and "shortlisted" in n["notifications"][0]["message"]
    candidate.post("/api/notifications/read")
    assert candidate.get("/api/notifications").get_json()["unread"] == 0


def test_employer_cannot_touch_other_employers_data(employer, other_employer, candidate, live_job):
    aid = candidate.post("/api/candidate/applications", json={"job_id": live_job}).get_json()["application"]["id"]
    assert other_employer.get(f"/api/employer/jobs/{live_job}").status_code == 404
    assert other_employer.put(f"/api/employer/jobs/{live_job}", json=job_payload()).status_code == 404
    assert other_employer.post(f"/api/employer/jobs/{live_job}/close").status_code == 404
    assert other_employer.get(f"/api/employer/applications/{aid}").status_code == 404
    assert other_employer.patch(f"/api/employer/applications/{aid}", json={"status": "hired"}).status_code == 404
    assert other_employer.get("/api/employer/applications").get_json()["pagination"]["total"] == 0
    assert db.fetch_value("SELECT status FROM application WHERE id = %s", (aid,)) == "submitted"
    # and a candidate can't use employer APIs
    assert candidate.get("/api/employer/jobs").status_code == 403


def test_employer_profile(employer):
    r = employer.put("/api/employer/profile", json={"company_name": "Renamed Corp", "website": "https://example.com", "verification_status": "verified"})
    assert r.status_code == 200 and r.get_json()["profile"]["company_name"] == "Renamed Corp"
    assert r.get_json()["profile"]["verification_status"] == "pending"  # cannot self-verify
    assert employer.put("/api/employer/profile", json={"company_name": "X", "website": "javascript:alert(1)"}).status_code == 422


# ------------------------------------------------------------- recruiter
def test_recruiter_scope(recruiter, candidate, employer, live_job, admin):
    assert recruiter.get("/api/recruiter/dashboard").status_code == 200
    assert candidate.get("/api/recruiter/dashboard").status_code == 403
    assert employer.get("/api/recruiter/candidates").status_code == 403

    res = recruiter.get("/api/recruiter/candidates?q=a&skills=1,5&per_page=5").get_json()
    assert res["success"]
    for c in res["candidates"]:
        names = {s["name"] for s in c["skills"]}
        assert {"Python", "SQL"} <= names
    cid = res["candidates"][0]["id"]
    before = db.fetch_value("SELECT COUNT(*) FROM profile_view WHERE candidate_id = %s", (cid,))
    d = recruiter.get(f"/api/recruiter/candidates/{cid}").get_json()["candidate"]
    assert "education" in d and "email" in d
    assert db.fetch_value("SELECT COUNT(*) FROM profile_view WHERE candidate_id = %s", (cid,)) == before + 1

    # a job nobody assigned to this org is not manageable
    aid = candidate.post("/api/candidate/applications", json={"job_id": live_job}).get_json()["application"]["id"]
    assert recruiter.patch(f"/api/recruiter/applications/{aid}", json={"status": "reviewing"}).status_code == 404
    rid = db.fetch_value("SELECT id FROM recruiter WHERE user_id = %s", (recruiter.user["id"],))
    assert admin.post(f"/api/admin/jobs/{live_job}/assign", json={"recruiter_id": rid}).status_code == 201
    assert admin.post(f"/api/admin/jobs/{live_job}/assign", json={"recruiter_id": rid}).status_code == 409
    assert recruiter.patch(f"/api/recruiter/applications/{aid}", json={"status": "reviewing"}).status_code == 200
    assert any(j["id"] == live_job for j in recruiter.get("/api/recruiter/jobs").get_json()["jobs"])


def test_recruiter_sourcing(recruiter, candidate, live_job, admin):
    other_job = db.fetch_value("SELECT id FROM job WHERE id NOT IN (SELECT job_id FROM job_assignment) LIMIT 1")
    bad = recruiter.post("/api/recruiter/sourcing-requests", json={"title": "Find devs", "job_id": other_job})
    assert bad.status_code == 403
    r = recruiter.post("/api/recruiter/sourcing-requests", json={"title": "Find Python devs", "number_of_candidates": 3})
    assert r.status_code == 201
    sid = r.get_json()["id"]
    cid = db.fetch_value("SELECT id FROM candidate WHERE user_id = %s", (candidate.user["id"],))
    a = recruiter.post(f"/api/recruiter/sourcing-requests/{sid}/candidates", json={"candidate_id": cid})
    assert a.status_code == 201
    assert recruiter.post(f"/api/recruiter/sourcing-requests/{sid}/candidates", json={"candidate_id": cid}).status_code == 409
    assert recruiter.patch(f"/api/recruiter/sourced-candidates/{a.get_json()['id']}", json={"status": "shortlisted"}).status_code == 200
    assert recruiter.patch(f"/api/recruiter/sourcing-requests/{sid}", json={"status": "bogus"}).status_code == 422
    assert recruiter.patch(f"/api/recruiter/sourcing-requests/{sid}", json={"status": "in_progress"}).status_code == 200
    # a request belonging to a different organisation is invisible
    foreign = db.fetch_value("""SELECT sr.id FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id
                                WHERE r.organisation_id <> (SELECT organisation_id FROM recruiter WHERE user_id = %s) LIMIT 1""",
                             (recruiter.user["id"],))
    if foreign:
        assert recruiter.patch(f"/api/recruiter/sourcing-requests/{foreign}", json={"status": "open"}).status_code == 404


# ------------------------------------------------------------- admin
def test_admin_endpoints_blocked_for_everyone_else(client, candidate, employer, recruiter):
    for path in ("/api/admin/dashboard", "/api/admin/users", "/api/admin/audit-logs", "/api/admin/error-logs"):
        assert client.get(path).status_code == 401
        assert candidate.get(path).status_code == 403
        assert employer.get(path).status_code == 403
        assert recruiter.get(path).status_code == 403


def test_admin_dashboard_numbers_match_database(admin):
    d = admin.get("/api/admin/dashboard").get_json()
    s = d["stats"]
    assert s["total_users"] == db.fetch_value("SELECT COUNT(*) FROM app_user")
    assert s["total_applications"] == db.fetch_value("SELECT COUNT(*) FROM application")
    assert sum(x["count"] for x in d["application_status"]) == s["total_applications"]
    assert len(d["recent_registrations"]) == 8 and len(d["applications_by_month"]) == 6


def test_admin_users_search_and_safety(admin, super_admin, candidate):
    r = admin.get(f"/api/admin/users?q={candidate.email}").get_json()
    assert r["pagination"]["total"] == 1 and "password_hash" not in r["users"][0]
    assert admin.get("/api/admin/users?role=employer&per_page=3").get_json()["users"][0]["role"] == "employer"
    assert admin.patch(f"/api/admin/users/{admin.user['id']}", json={"is_active": False}).status_code == 403
    assert admin.patch(f"/api/admin/users/{super_admin.user['id']}", json={"is_active": False}).status_code == 403
    assert admin.patch(f"/api/admin/users/{candidate.user['id']}", json={"role": "admin"}).status_code == 422
    assert db.fetch_value("SELECT role FROM app_user WHERE id = %s", (candidate.user["id"],)) == "candidate"


def test_admin_employer_verification_and_job_oversight(admin, employer, live_job):
    eid = db.fetch_value("SELECT id FROM employer WHERE user_id = %s", (employer.user["id"],))
    assert admin.patch(f"/api/admin/employers/{eid}", json={"verification_status": "verified"}).status_code == 200
    assert employer.get("/api/employer/profile").get_json()["profile"]["verification_status"] == "verified"
    assert admin.patch(f"/api/admin/employers/{eid}", json={"verification_status": "banana"}).status_code == 422
    assert admin.patch(f"/api/admin/jobs/{live_job}", json={"status": "closed"}).status_code == 200
    assert admin.get("/api/admin/jobs?status=closed&q=Pytest").get_json()["pagination"]["total"] >= 1
    # rejected employers cannot publish
    admin.patch(f"/api/admin/employers/{eid}", json={"verification_status": "rejected"})
    jid = employer.post("/api/employer/jobs", json=job_payload()).get_json()["job_id"]
    assert employer.post(f"/api/employer/jobs/{jid}/publish").status_code == 403


def test_admin_create_recruiter_and_logs(app, admin):
    org = admin.get("/api/admin/organisations").get_json()["organisations"][0]["id"]
    from conftest import DOMAIN
    email = f"newrec{DOMAIN}"
    r = admin.post("/api/admin/recruiters", json={"email": email, "password": PASSWORD, "first_name": "New", "organisation_id": org})
    assert r.status_code == 201
    assert admin.post("/api/admin/recruiters", json={"email": email, "password": PASSWORD, "first_name": "New", "organisation_id": org}).status_code == 409
    assert admin.post("/api/admin/recruiters", json={"email": "z" + email, "password": PASSWORD, "first_name": "N", "organisation_id": 9999}).status_code == 422
    c = app.test_client()
    assert c.post("/api/auth/login", json={"email": email, "password": PASSWORD}).get_json()["user"]["home"] == "/recruiter"
    logs = admin.get("/api/admin/audit-logs?per_page=5").get_json()
    assert logs["pagination"]["total"] >= 5 and "details" in logs["logs"][0]
    assert admin.get("/api/admin/error-logs").status_code == 200


def test_unexpected_errors_are_logged_without_leaking(app, admin, monkeypatch):
    import services.admin_service as svc
    monkeypatch.setattr(svc, "dashboard", lambda: (_ for _ in ()).throw(RuntimeError("secret-internal-detail")))
    r = admin.get("/api/admin/dashboard")
    assert r.status_code == 500 and "secret-internal-detail" not in r.get_data(as_text=True)
    assert db.fetch_value("SELECT COUNT(*) FROM error_log WHERE user_id = %s", (admin.user["id"],)) == 1
