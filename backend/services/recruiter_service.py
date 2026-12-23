import db
from config import Config
from services.candidate_service import _attach_details
from services.employer_service import set_application_status
from utils.auth import audit
from utils.errors import ApiError, Conflict, NotFound
from utils.validation import Validator, like, paginated, parse_page

SOURCING_STATUSES = {"open", "in_progress", "completed", "cancelled"}
SOURCED_STATUSES = {"submitted", "reviewing", "shortlisted", "rejected", "hired"}


def recruiter_for(user_id):
    row = db.fetch_one(
        """SELECT r.id, r.organisation_id, r.first_name, r.last_name, r.phone, o.organisation_name, o.organisation_type
           FROM recruiter r JOIN organisation o ON o.id = r.organisation_id WHERE r.user_id = %s""", (user_id,))
    if not row:
        raise NotFound("Recruiter profile not found.")
    return row


def _org_job_ids(org_id):
    """Jobs a recruiter may manage: those assigned to any recruiter of their own organisation."""
    return [r["job_id"] for r in db.fetch_all(
        """SELECT DISTINCT ja.job_id FROM job_assignment ja JOIN recruiter r ON r.id = ja.recruiter_id
           WHERE r.organisation_id = %s""", (org_id,))]


def dashboard(user_id):
    rec = recruiter_for(user_id)
    org = rec["organisation_id"]
    job_ids = _org_job_ids(org)
    stats = db.fetch_one(
        """SELECT
             (SELECT COUNT(*) FROM job WHERE id = ANY(%(j)s)) AS assigned_jobs,
             (SELECT COUNT(*) FROM job WHERE id = ANY(%(j)s) AND status = 'open') AS open_assigned_jobs,
             (SELECT COUNT(*) FROM application WHERE job_id = ANY(%(j)s)) AS applications,
             (SELECT COUNT(*) FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id
                WHERE r.organisation_id = %(o)s) AS sourcing_requests,
             (SELECT COUNT(*) FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id
                WHERE r.organisation_id = %(o)s AND sr.status IN ('open','in_progress')) AS active_requests,
             (SELECT COUNT(*) FROM sourced_candidate sc JOIN recruiter r ON r.id = sc.recruiter_id
                WHERE r.organisation_id = %(o)s) AS sourced_candidates,
             (SELECT COUNT(*) FROM candidate) AS talent_pool""", {"j": job_ids or [0], "o": org})
    return {
        "recruiter": {k: rec[k] for k in ("id", "first_name", "last_name", "organisation_id", "organisation_name", "organisation_type")},
        "stats": stats,
        "application_status": [{"status": r["status"], "count": r["n"]} for r in db.fetch_all(
            "SELECT status, COUNT(*) n FROM application WHERE job_id = ANY(%s) GROUP BY status ORDER BY n DESC", (job_ids or [0],))],
        "sourced_status": [{"status": r["status"], "count": r["n"]} for r in db.fetch_all(
            """SELECT sc.status, COUNT(*) n FROM sourced_candidate sc JOIN recruiter r ON r.id = sc.recruiter_id
               WHERE r.organisation_id = %s GROUP BY sc.status ORDER BY n DESC""", (org,))],
        "recent_requests": list_requests(user_id, {"per_page": 5})["requests"],
        "assigned_jobs": assigned_jobs(user_id, {"per_page": 5})["jobs"],
    }


# ---------------------------------------------------------------- candidates
def search_candidates(user_id, args):
    recruiter_for(user_id)
    page, size, offset = parse_page(args, 12, 50)
    where, params = ["NOT EXISTS (SELECT FROM candidate_block b WHERE b.candidate_id=c.id AND b.blocked_user_id=%s)"], [user_id]
    q = (args.get("q") or "").strip()
    if q:
        where.append("CONCAT_WS(' ', c.first_name, c.last_name) ILIKE %s")
        params.append(like(q[:100]))
    loc = (args.get("location") or "").strip()
    if loc:
        where.append("c.location ILIKE %s")
        params.append(like(loc[:100]))
    skills = sorted({int(s) for s in (args.get("skills") or "").split(",") if s.isdigit()})
    if skills:
        where.append("(SELECT COUNT(DISTINCT cs.skill_id) FROM candidate_skill cs "
                     "WHERE cs.candidate_id = c.id AND cs.skill_id = ANY(%s)) = %s")
        params += [skills, len(skills)]
    w = " AND ".join(where)
    total = db.fetch_value(f"SELECT COUNT(*) FROM candidate c WHERE {w}", params)
    boost = """EXISTS (SELECT 1 FROM candidate_activity ca WHERE ca.candidate_id=c.id
               AND ca.activity_type='profile_boost' AND ca.created_at>now()-interval '24 hours') DESC,""" if Config.BILLING_ENABLED else ""
    rows = db.fetch_all(
        f"""SELECT c.id, c.first_name, c.last_name, c.location, LEFT(c.summary, 180) AS summary,
                   COALESCE((SELECT json_agg(json_build_object('name', s.skill_name, 'level', cs.proficiency_level)
                                             ORDER BY cs.years_of_experience DESC NULLS LAST)
                             FROM candidate_skill cs JOIN skill s ON s.id = cs.skill_id WHERE cs.candidate_id = c.id),
                            '[]'::json) AS skills
            FROM candidate c WHERE {w} ORDER BY {boost} c.first_name, c.last_name, c.id LIMIT %s OFFSET %s""",
        params + [size, offset])
    return paginated(rows, total, page, size, key="candidates")


def candidate_detail(user_id, candidate_id):
    recruiter_for(user_id)
    p = db.fetch_one(
        """SELECT c.id, c.first_name, c.last_name, c.phone, c.summary, c.location, u.email
           FROM candidate c JOIN app_user u ON u.id = c.user_id WHERE c.id = %s
           AND NOT EXISTS (SELECT FROM candidate_block WHERE candidate_id=c.id AND blocked_user_id=%s)""",
        (candidate_id, user_id))
    if not p:
        raise NotFound("Candidate not found.")
    db.execute("INSERT INTO profile_view (candidate_id, viewer_user_id) VALUES (%s,%s)", (candidate_id, user_id))
    return _attach_details(p)


# ---------------------------------------------------------------- jobs & applications
def assigned_jobs(user_id, args):
    rec = recruiter_for(user_id)
    page, size, offset = parse_page(args, 10, 50)
    total = db.fetch_value(
        """SELECT COUNT(DISTINCT ja.job_id) FROM job_assignment ja JOIN recruiter r ON r.id = ja.recruiter_id
           WHERE r.organisation_id = %s""", (rec["organisation_id"],))
    rows = db.fetch_all(
        """SELECT j.id, j.title, j.status, j.job_type, j.location, j.work_mode, j.posted_at, j.closing_at, e.company_name,
                  (SELECT COUNT(*) FROM application a WHERE a.job_id = j.id) AS applicants,
                  (SELECT string_agg(DISTINCT TRIM(CONCAT_WS(' ', r2.first_name, r2.last_name)), ', ')
                     FROM job_assignment ja2 JOIN recruiter r2 ON r2.id = ja2.recruiter_id
                     WHERE ja2.job_id = j.id AND r2.organisation_id = %(o)s) AS recruiters,
                  EXISTS (SELECT 1 FROM job_assignment ja3 WHERE ja3.job_id = j.id AND ja3.recruiter_id = %(r)s) AS mine
           FROM job j JOIN employer e ON e.id = j.employer_id
           WHERE j.id IN (SELECT ja.job_id FROM job_assignment ja JOIN recruiter r ON r.id = ja.recruiter_id
                          WHERE r.organisation_id = %(o)s)
           ORDER BY j.posted_at DESC, j.id DESC LIMIT %(l)s OFFSET %(f)s""",
        {"o": rec["organisation_id"], "r": rec["id"], "l": size, "f": offset})
    return paginated(rows, total, page, size, key="jobs")


def job_applications(user_id, args):
    rec = recruiter_for(user_id)
    page, size, offset = parse_page(args, 15, 100)
    job_ids = _org_job_ids(rec["organisation_id"])
    where, params = ["a.job_id = ANY(%s)"], [job_ids or [0]]
    if args.get("job_id", "").isdigit():
        where.append("a.job_id = %s")
        params.append(int(args["job_id"]))
    if args.get("status"):
        where.append("a.status = %s")
        params.append(args["status"])
    w = " AND ".join(where)
    total = db.fetch_value(f"SELECT COUNT(*) FROM application a WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT a.id, a.status, a.applied_at, j.id AS job_id, j.title AS job_title, c.id AS candidate_id,
                   c.first_name, c.last_name, c.location
            FROM application a JOIN job j ON j.id = a.job_id JOIN candidate c ON c.id = a.candidate_id
            WHERE {w} ORDER BY a.applied_at DESC, a.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="applications")


def update_application_status(user_id, application_id, status):
    rec = recruiter_for(user_id)
    return set_application_status(user_id, application_id, status, job_ids=_org_job_ids(rec["organisation_id"]))


# ---------------------------------------------------------------- sourcing
def _own_request(cur_or_none, request_id, org_id):
    row = db.fetch_one(
        """SELECT sr.* FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id
           WHERE sr.id = %s AND r.organisation_id = %s""", (request_id, org_id))
    if not row:
        raise NotFound("Sourcing request not found.")
    return row


def list_requests(user_id, args):
    rec = recruiter_for(user_id)
    page, size, offset = parse_page(args, 10, 50)
    where, params = ["r.organisation_id = %s"], [rec["organisation_id"]]
    if args.get("status") in SOURCING_STATUSES:
        where.append("sr.status = %s")
        params.append(args["status"])
    w = " AND ".join(where)
    total = db.fetch_value(
        f"SELECT COUNT(*) FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT sr.id, sr.title, sr.requirements, sr.number_of_candidates, sr.status, sr.created_at, sr.job_id,
                   j.title AS job_title, TRIM(CONCAT_WS(' ', r.first_name, r.last_name)) AS recruiter_name,
                   (SELECT COUNT(*) FROM sourced_candidate sc WHERE sc.sourcing_request_id = sr.id) AS submitted
            FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id LEFT JOIN job j ON j.id = sr.job_id
            WHERE {w} ORDER BY sr.created_at DESC, sr.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="requests")


def create_request(user_id, data):
    rec = recruiter_for(user_id)
    v = Validator(data)
    v.text("title", "Title", required=True, max_len=200, min_len=3)
    v.text("requirements", "Requirements", max_len=5000)
    v.number("number_of_candidates", "Number of candidates", integer=True, minimum=1, maximum=1000)
    v.number("job_id", "Job", integer=True, minimum=1)
    c = v.finish()
    if c.get("job_id") and c["job_id"] not in _org_job_ids(rec["organisation_id"]):
        raise ApiError("You can only link a sourcing request to a job assigned to your organisation.", 403)
    rid = db.fetch_value(
        """INSERT INTO sourcing_request (recruiter_id, job_id, title, requirements, number_of_candidates)
           VALUES (%s,%s,%s,%s,%s) RETURNING id""",
        (rec["id"], c.get("job_id"), c["title"], c.get("requirements"), c.get("number_of_candidates") or 1))
    audit("CREATE", "sourcing_request", rid, user_id=user_id)
    return rid


def set_request_status(user_id, request_id, status):
    rec = recruiter_for(user_id)
    _own_request(None, request_id, rec["organisation_id"])
    if status not in SOURCING_STATUSES:
        raise ApiError("Invalid status.", 422, {"status": f"Must be one of: {', '.join(sorted(SOURCING_STATUSES))}."})
    db.execute("UPDATE sourcing_request SET status = %s WHERE id = %s", (status, request_id))
    audit("STATUS", "sourcing_request", request_id, {"to": status}, user_id=user_id)


def request_candidates(user_id, request_id):
    rec = recruiter_for(user_id)
    _own_request(None, request_id, rec["organisation_id"])
    return db.fetch_all(
        """SELECT sc.id, sc.status, sc.submitted_at, c.id AS candidate_id, c.first_name, c.last_name, c.location
           FROM sourced_candidate sc JOIN candidate c ON c.id = sc.candidate_id
           WHERE sc.sourcing_request_id = %s ORDER BY sc.submitted_at DESC""", (request_id,))


def add_sourced_candidate(user_id, request_id, candidate_id):
    rec = recruiter_for(user_id)
    _own_request(None, request_id, rec["organisation_id"])
    if not db.fetch_one("SELECT 1 FROM candidate WHERE id = %s", (candidate_id,)):
        raise NotFound("Candidate not found.")
    with db.transaction() as cur:
        cur.execute("SELECT 1 FROM sourced_candidate WHERE sourcing_request_id=%s AND candidate_id=%s FOR UPDATE",
                    (request_id, candidate_id))
        if cur.fetchone():
            raise Conflict("This candidate has already been added to the sourcing request.")
        cur.execute("""INSERT INTO sourced_candidate (sourcing_request_id, candidate_id, recruiter_id)
                       VALUES (%s,%s,%s) RETURNING id""", (request_id, candidate_id, rec["id"]))
        sid = cur.fetchone()["id"]
        audit("CREATE", "sourced_candidate", sid, {"request": request_id, "candidate": candidate_id}, user_id=user_id, cur=cur)
    return sid


def set_sourced_status(user_id, sourced_id, status):
    rec = recruiter_for(user_id)
    if status not in SOURCED_STATUSES:
        raise ApiError("Invalid status.", 422, {"status": f"Must be one of: {', '.join(sorted(SOURCED_STATUSES))}."})
    n = db.execute(
        """UPDATE sourced_candidate sc SET status = %s FROM sourcing_request sr JOIN recruiter r ON r.id = sr.recruiter_id
           WHERE sc.id = %s AND sc.sourcing_request_id = sr.id AND r.organisation_id = %s""",
        (status, sourced_id, rec["organisation_id"]))
    if not n:
        raise NotFound("Record not found.")
