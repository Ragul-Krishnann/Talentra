from datetime import datetime, timezone

import db
from services.candidate_service import _attach_details
from services.notification_service import notify
from utils.auth import audit
from utils.errors import ApiError, Conflict, Forbidden, NotFound
from utils.validation import Validator, like, paginated, parse_page

JOB_TYPES = {"gig", "permanent", "contract", "apprentice", "campus", "consultant"}
WORK_MODES = {"onsite", "remote", "hybrid"}
JOB_STATUSES = ("draft", "open", "paused", "closed", "filled")
# action -> (target status, allowed current statuses)
JOB_TRANSITIONS = {
    "publish": ("open", {"draft", "paused", "closed"}),
    "pause": ("paused", {"open"}),
    "close": ("closed", {"draft", "open", "paused"}),
    "fill": ("filled", {"open", "paused"}),
}
# Employers may move an application through these; 'submitted' is the initial state
# and 'withdrawn' is reserved for the candidate.
EMPLOYER_APP_STATUSES = {"reviewing", "shortlisted", "interview", "offered", "hired", "rejected"}


def employer_for(user_id):
    row = db.fetch_one("SELECT id, company_name, verification_status FROM employer WHERE user_id = %s", (user_id,))
    if not row:
        raise NotFound("Employer profile not found.")
    return row


# ---------------------------------------------------------------- company profile
def get_profile(user_id):
    p = db.fetch_one(
        """SELECT e.id, e.company_name, e.industry, e.website, e.location, e.verification_status, e.created_at, u.email
           FROM employer e JOIN app_user u ON u.id = e.user_id WHERE e.user_id = %s""", (user_id,))
    if not p:
        raise NotFound("Employer profile not found.")
    return p


def update_profile(user_id, data):
    v = Validator(data)
    v.text("company_name", "Company name", required=True, max_len=200)
    v.text("industry", "Industry", max_len=100)
    v.url("website")
    v.text("location", "Location", max_len=150)
    c = v.finish()
    db.execute("""UPDATE employer SET company_name=%s, industry=%s, website=%s, location=%s, updated_at=NOW()
                  WHERE user_id=%s""",
               (c["company_name"], c.get("industry"), c.get("website"), c.get("location"), user_id))
    return get_profile(user_id)


# ---------------------------------------------------------------- jobs
def _job_row(job_id, employer_id):
    row = db.fetch_one(
        """SELECT j.*, (SELECT COUNT(*) FROM application a WHERE a.job_id = j.id) AS applicants,
                  COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.skill_name, 'required', js.is_required)
                                            ORDER BY s.skill_name)
                            FROM job_skill js JOIN skill s ON s.id = js.skill_id WHERE js.job_id = j.id), '[]'::json) AS skills
           FROM job j WHERE j.id = %s AND j.employer_id = %s""", (job_id, employer_id))
    if not row:
        raise NotFound("Job not found.")  # also hides other employers' jobs
    return row


def list_jobs(user_id, args):
    emp = employer_for(user_id)
    page, size, offset = parse_page(args, 10, 50)
    where, params = ["j.employer_id = %s"], [emp["id"]]
    if args.get("status") in JOB_STATUSES:
        where.append("j.status = %s")
        params.append(args["status"])
    q = (args.get("q") or "").strip()
    if q:
        where.append("j.title ILIKE %s")
        params.append(like(q[:100]))
    w = " AND ".join(where)
    total = db.fetch_value(f"SELECT COUNT(*) FROM job j WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT j.id, j.title, j.job_type, j.location, j.work_mode, j.min_salary, j.max_salary, j.currency,
                   j.status, j.posted_at, j.closing_at,
                   (SELECT COUNT(*) FROM application a WHERE a.job_id = j.id) AS applicants
            FROM job j WHERE {w} ORDER BY j.posted_at DESC, j.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="jobs")


def get_job(user_id, job_id):
    return _job_row(job_id, employer_for(user_id)["id"])


def _validate_job(data, existing=None):
    v = Validator(data)
    v.text("title", "Title", required=True, max_len=200, min_len=3)
    v.text("description", "Description", required=True, max_len=10000, min_len=20)
    v.choice("job_type", JOB_TYPES, "Job type", required=True)
    v.text("location", "Location", max_len=150)
    v.choice("work_mode", WORK_MODES, "Work mode")
    v.number("min_salary", "Minimum salary", minimum=0, maximum=10**9)
    v.number("max_salary", "Maximum salary", minimum=0, maximum=10**9)
    v.datetime_("closing_at", "Closing date")
    cur = data.get("currency") or "INR"
    if not isinstance(cur, str) or len(cur.strip()) != 3 or not cur.strip().isalpha():
        v.errors["currency"] = "Currency must be a 3-letter code such as INR."
    else:
        v.clean["currency"] = cur.strip().upper()
    lo, hi = v.clean.get("min_salary"), v.clean.get("max_salary")
    if lo is not None and hi is not None and hi < lo:
        v.errors["max_salary"] = "Maximum salary cannot be lower than the minimum."
    closing = v.clean.get("closing_at")
    if closing:
        now = datetime.now(timezone.utc)
        floor = existing["posted_at"] if existing else now
        unchanged = existing and existing["closing_at"] and existing["closing_at"] == closing
        if not unchanged and (closing <= now or closing <= floor):
            v.errors["closing_at"] = "Closing date must be in the future."
    skills = data.get("skills", [])
    clean_skills = []
    if not isinstance(skills, list) or len(skills) > 30:
        v.errors["skills"] = "Skills must be a list of up to 30 items."
    else:
        for s in skills:
            try:
                sid = int(s["skill_id"] if isinstance(s, dict) else s)
                clean_skills.append((sid, bool(s.get("is_required", True)) if isinstance(s, dict) else True))
            except (TypeError, ValueError, KeyError):
                v.errors["skills"] = "Invalid skill selection."
                break
    return v.finish(), clean_skills


def _sync_skills(cur, job_id, skills):
    ids = [s[0] for s in skills]
    if ids:
        cur.execute("SELECT COUNT(*) AS n FROM skill WHERE id = ANY(%s)", (list(set(ids)),))
        if cur.fetchone()["n"] != len(set(ids)):
            raise ApiError("One or more selected skills do not exist.", 422, {"skills": "Unknown skill."})
    cur.execute("DELETE FROM job_skill WHERE job_id = %s AND NOT (skill_id = ANY(%s))", (job_id, ids or [0]))
    for sid, required in {sid: req for sid, req in skills}.items():
        cur.execute("""INSERT INTO job_skill (job_id, skill_id, is_required) VALUES (%s,%s,%s)
                       ON CONFLICT (job_id, skill_id) DO UPDATE SET is_required = EXCLUDED.is_required""",
                    (job_id, sid, required))


def create_job(user_id, data):
    emp = employer_for(user_id)
    c, skills = _validate_job(data)
    publish = bool(data.get("publish"))
    if publish and emp["verification_status"] == "rejected":
        raise Forbidden("Your company verification was rejected, so jobs cannot be published. Contact support.")
    with db.transaction() as cur:
        cur.execute(
            """INSERT INTO job (employer_id, title, description, job_type, location, work_mode, min_salary,
                                max_salary, currency, closing_at, status)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (emp["id"], c["title"], c["description"], c["job_type"], c.get("location"), c.get("work_mode"),
             c.get("min_salary"), c.get("max_salary"), c["currency"], c.get("closing_at"),
             "open" if publish else "draft"))
        job_id = cur.fetchone()["id"]
        _sync_skills(cur, job_id, skills)
        audit("CREATE", "job", job_id, {"status": "open" if publish else "draft"}, user_id=user_id, cur=cur)
    return job_id


def update_job(user_id, job_id, data):
    emp = employer_for(user_id)
    existing = _job_row(job_id, emp["id"])
    c, skills = _validate_job(data, existing)
    with db.transaction() as cur:
        cur.execute(
            """UPDATE job SET title=%s, description=%s, job_type=%s, location=%s, work_mode=%s, min_salary=%s,
                              max_salary=%s, currency=%s, closing_at=%s WHERE id=%s AND employer_id=%s""",
            (c["title"], c["description"], c["job_type"], c.get("location"), c.get("work_mode"),
             c.get("min_salary"), c.get("max_salary"), c["currency"], c.get("closing_at"), job_id, emp["id"]))
        _sync_skills(cur, job_id, skills)
        audit("UPDATE", "job", job_id, user_id=user_id, cur=cur)
    return _job_row(job_id, emp["id"])


def change_job_status(user_id, job_id, action):
    if action not in JOB_TRANSITIONS:
        raise ApiError("Unknown action.", 400)
    emp = employer_for(user_id)
    target, allowed = JOB_TRANSITIONS[action]
    with db.transaction() as cur:
        cur.execute("SELECT status, closing_at FROM job WHERE id=%s AND employer_id=%s FOR UPDATE", (job_id, emp["id"]))
        row = cur.fetchone()
        if not row:
            raise NotFound("Job not found.")
        if row["status"] not in allowed:
            raise Conflict(f"A job that is '{row['status']}' cannot be changed with the '{action}' action.")
        if action == "publish":
            if emp["verification_status"] == "rejected":
                raise Forbidden("Your company verification was rejected, so jobs cannot be published.")
            if row["closing_at"] and row["closing_at"] <= datetime.now(timezone.utc):
                raise ApiError("The closing date has passed. Edit the job and set a future closing date first.", 422,
                               {"closing_at": "Closing date must be in the future."})
        cur.execute("UPDATE job SET status=%s WHERE id=%s", (target, job_id))
        audit("STATUS", "job", job_id, {"from": row["status"], "to": target}, user_id=user_id, cur=cur)
    return target


# ---------------------------------------------------------------- applicants
def list_applications(user_id, args):
    emp = employer_for(user_id)
    page, size, offset = parse_page(args, 15, 100)
    where, params = ["j.employer_id = %s"], [emp["id"]]
    if args.get("job_id", "").isdigit():
        where.append("j.id = %s")
        params.append(int(args["job_id"]))
    if args.get("status"):
        where.append("a.status = %s")
        params.append(args["status"])
    q = (args.get("q") or "").strip()
    if q:
        where.append("CONCAT_WS(' ', c.first_name, c.last_name) ILIKE %s")
        params.append(like(q[:100]))
    w = " AND ".join(where)
    frm = """FROM application a JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
             JOIN app_user u ON u.id = c.user_id"""
    total = db.fetch_value(f"SELECT COUNT(*) {frm} WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT a.id, a.status, a.applied_at, j.id AS job_id, j.title AS job_title,
                   c.id AS candidate_id, c.first_name, c.last_name, c.location, u.email
            {frm} WHERE {w} ORDER BY a.applied_at DESC, a.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="applications")


def get_application(user_id, application_id):
    emp = employer_for(user_id)
    row = db.fetch_one(
        """SELECT a.id, a.status, a.applied_at, a.cover_letter, j.id AS job_id, j.title AS job_title,
                  c.id AS candidate_id, c.first_name, c.last_name, c.phone, c.summary, c.location, u.email
           FROM application a JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
           JOIN app_user u ON u.id = c.user_id
           WHERE a.id = %s AND j.employer_id = %s""", (application_id, emp["id"]))
    if not row:
        raise NotFound("Application not found.")
    cand = _attach_details({"id": row["candidate_id"]})
    row.update({"education": cand["education"], "experience": cand["experience"], "skills": cand["skills"]})
    return row


def set_application_status(actor_user_id, application_id, status, employer_id=None, job_ids=None):
    """Shared by employers (own jobs) and recruiters (assigned jobs). Ownership is checked by caller args."""
    if status not in EMPLOYER_APP_STATUSES:
        raise ApiError("Invalid application status.", 422, {"status": f"Must be one of: {', '.join(sorted(EMPLOYER_APP_STATUSES))}."})
    with db.transaction() as cur:
        if employer_id is not None:
            cur.execute("""SELECT a.id, a.status, a.job_id, j.title, c.user_id FROM application a
                           JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
                           WHERE a.id = %s AND j.employer_id = %s FOR UPDATE OF a""", (application_id, employer_id))
        else:
            cur.execute("""SELECT a.id, a.status, a.job_id, j.title, c.user_id FROM application a
                           JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
                           WHERE a.id = %s AND a.job_id = ANY(%s) FOR UPDATE OF a""", (application_id, job_ids or [0]))
        row = cur.fetchone()
        if not row:
            raise NotFound("Application not found.")
        if row["status"] == "withdrawn":
            raise Conflict("The candidate has withdrawn this application, so its status cannot be changed.")
        if row["status"] != status:
            cur.execute("UPDATE application SET status = %s WHERE id = %s", (status, application_id))
            notify(cur, row["user_id"], "Application update",
                   f"Your application for \"{row['title']}\" is now: {status}.", "application_status")
            audit("STATUS", "application", application_id, {"from": row["status"], "to": status},
                  user_id=actor_user_id, cur=cur)
    return status


# ---------------------------------------------------------------- dashboard
def dashboard(user_id):
    emp = employer_for(user_id)
    eid = emp["id"]
    jobs = {r["status"]: r["n"] for r in db.fetch_all(
        "SELECT status, COUNT(*) AS n FROM job WHERE employer_id = %s GROUP BY status", (eid,))}
    apps = db.fetch_all(
        """SELECT a.status, COUNT(*) AS n FROM application a JOIN job j ON j.id = a.job_id
           WHERE j.employer_id = %s GROUP BY a.status ORDER BY n DESC""", (eid,))
    recent = db.fetch_all(
        """SELECT a.id, a.status, a.applied_at, j.id AS job_id, j.title AS job_title,
                  c.first_name, c.last_name, c.location
           FROM application a JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
           WHERE j.employer_id = %s ORDER BY a.applied_at DESC LIMIT 8""", (eid,))
    top_jobs = db.fetch_all(
        """SELECT j.id, j.title, j.status, COUNT(a.id) AS applicants FROM job j
           LEFT JOIN application a ON a.job_id = j.id WHERE j.employer_id = %s
           GROUP BY j.id ORDER BY applicants DESC, j.id DESC LIMIT 5""", (eid,))
    return {
        "company": {"id": eid, "company_name": emp["company_name"], "verification_status": emp["verification_status"]},
        "stats": {"total_jobs": sum(jobs.values()), "active_jobs": jobs.get("open", 0), "draft_jobs": jobs.get("draft", 0),
                  "closed_jobs": jobs.get("closed", 0), "paused_jobs": jobs.get("paused", 0),
                  "filled_jobs": jobs.get("filled", 0), "total_applications": sum(a["n"] for a in apps)},
        "application_status": [{"status": a["status"], "count": a["n"]} for a in apps],
        "recent_applicants": recent,
        "top_jobs": top_jobs,
    }
