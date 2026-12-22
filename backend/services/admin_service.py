from werkzeug.security import generate_password_hash

import db
from services.employer_service import JOB_STATUSES
from utils.auth import ADMIN_ROLES, audit
from utils.errors import ApiError, Conflict, Forbidden, NotFound
from utils.validation import Validator, like, paginated, parse_page, validate_password

ROLES = ("candidate", "employer", "recruiter", "consultant", "admin", "super_admin", "account_admin", "placement_officer")


def dashboard():
    stats = db.fetch_one(
        """SELECT
             (SELECT COUNT(*) FROM app_user) AS total_users,
             (SELECT COUNT(*) FROM app_user WHERE is_active) AS active_users,
             (SELECT COUNT(*) FROM candidate) AS candidates,
             (SELECT COUNT(*) FROM employer) AS employers,
             (SELECT COUNT(*) FROM employer WHERE verification_status = 'pending') AS pending_employers,
             (SELECT COUNT(*) FROM recruiter) AS recruiters,
             (SELECT COUNT(*) FROM job) AS total_jobs,
             (SELECT COUNT(*) FROM job WHERE status = 'open' AND (closing_at IS NULL OR closing_at >= NOW())) AS active_jobs,
             (SELECT COUNT(*) FROM application) AS total_applications,
             (SELECT COUNT(*) FROM error_log WHERE created_at > NOW() - INTERVAL '7 days') AS recent_errors""")
    return {
        "stats": stats,
        "users_by_role": db.fetch_all("SELECT role, COUNT(*) AS count FROM app_user GROUP BY role ORDER BY count DESC"),
        "application_status": db.fetch_all("SELECT status, COUNT(*) AS count FROM application GROUP BY status ORDER BY count DESC"),
        "job_status": db.fetch_all("SELECT status, COUNT(*) AS count FROM job GROUP BY status ORDER BY count DESC"),
        "applications_by_month": db.fetch_all(
            """SELECT to_char(m, 'Mon YY') AS label, COALESCE(n, 0) AS count FROM
               generate_series(date_trunc('month', NOW()) - INTERVAL '5 months', date_trunc('month', NOW()), '1 month') m
               LEFT JOIN (SELECT date_trunc('month', applied_at) AS mm, COUNT(*) AS n FROM application GROUP BY 1) a ON a.mm = m
               ORDER BY m"""),
        "jobs_by_month": db.fetch_all(
            """SELECT to_char(m, 'Mon YY') AS label, COALESCE(n, 0) AS count FROM
               generate_series(date_trunc('month', NOW()) - INTERVAL '5 months', date_trunc('month', NOW()), '1 month') m
               LEFT JOIN (SELECT date_trunc('month', posted_at) AS mm, COUNT(*) AS n FROM job GROUP BY 1) a ON a.mm = m
               ORDER BY m"""),
        "recent_registrations": db.fetch_all(
            """SELECT u.id, u.email, u.role, u.created_at,
                      COALESCE(NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), ''), e.company_name) AS name
               FROM app_user u LEFT JOIN candidate c ON c.user_id = u.id LEFT JOIN employer e ON e.user_id = u.id
               ORDER BY u.created_at DESC, u.id DESC LIMIT 8"""),
        "recent_jobs": db.fetch_all(
            """SELECT j.id, j.title, j.status, j.posted_at, e.company_name FROM job j JOIN employer e ON e.id = j.employer_id
               ORDER BY j.posted_at DESC, j.id DESC LIMIT 8"""),
    }


# ---------------------------------------------------------------- users
def list_users(args):
    page, size, offset = parse_page(args, 15, 100)
    where, params = ["TRUE"], []
    q = (args.get("q") or "").strip()
    if q:
        where.append("(u.email ILIKE %s OR CONCAT_WS(' ', c.first_name, c.last_name) ILIKE %s OR e.company_name ILIKE %s)")
        params += [like(q[:100])] * 3
    if args.get("role") in ROLES:
        where.append("u.role = %s")
        params.append(args["role"])
    if args.get("active") in ("true", "false"):
        where.append("u.is_active = %s")
        params.append(args["active"] == "true")
    w = " AND ".join(where)
    frm = "FROM app_user u LEFT JOIN candidate c ON c.user_id = u.id LEFT JOIN employer e ON e.user_id = u.id"
    total = db.fetch_value(f"SELECT COUNT(*) {frm} WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT u.id, u.email, u.role, u.is_active, u.created_at,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), ''), e.company_name) AS name
            {frm} WHERE {w} ORDER BY u.created_at DESC, u.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="users")


def set_user_active(actor, user_id, active):
    if not isinstance(active, bool):
        raise ApiError("'is_active' must be true or false.", 422)
    target = db.fetch_one("SELECT id, role FROM app_user WHERE id = %s", (user_id,))
    if not target:
        raise NotFound("User not found.")
    if target["id"] == actor.id:
        raise Forbidden("You cannot change the status of your own account.")
    if target["role"] in ADMIN_ROLES and actor.role != "super_admin":
        raise Forbidden("Only a super administrator can change an administrator account.")
    db.execute("UPDATE app_user SET is_active = %s, updated_at = NOW() WHERE id = %s", (active, user_id))
    audit("ACTIVATE" if active else "DEACTIVATE", "app_user", user_id, user_id=actor.id)


# ---------------------------------------------------------------- employers
def list_employers(args):
    page, size, offset = parse_page(args, 15, 100)
    where, params = ["TRUE"], []
    q = (args.get("q") or "").strip()
    if q:
        where.append("(e.company_name ILIKE %s OR u.email ILIKE %s)")
        params += [like(q[:100])] * 2
    if args.get("verification") in ("pending", "verified", "rejected"):
        where.append("e.verification_status = %s")
        params.append(args["verification"])
    w = " AND ".join(where)
    frm = "FROM employer e JOIN app_user u ON u.id = e.user_id"
    total = db.fetch_value(f"SELECT COUNT(*) {frm} WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT e.id, e.company_name, e.industry, e.location, e.website, e.verification_status, e.created_at,
                   u.email, u.is_active, (SELECT COUNT(*) FROM job j WHERE j.employer_id = e.id) AS jobs
            {frm} WHERE {w} ORDER BY (e.verification_status = 'pending') DESC, e.created_at DESC, e.id DESC
            LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="employers")


def set_employer_verification(actor, employer_id, status):
    if status not in ("pending", "verified", "rejected"):
        raise ApiError("Invalid verification status.", 422)
    if not db.execute("UPDATE employer SET verification_status = %s, updated_at = NOW() WHERE id = %s", (status, employer_id)):
        raise NotFound("Employer not found.")
    audit("VERIFY", "employer", employer_id, {"status": status}, user_id=actor.id)


# ---------------------------------------------------------------- jobs
def list_jobs(args):
    page, size, offset = parse_page(args, 15, 100)
    where, params = ["TRUE"], []
    q = (args.get("q") or "").strip()
    if q:
        where.append("(j.title ILIKE %s OR e.company_name ILIKE %s)")
        params += [like(q[:100])] * 2
    if args.get("status") in JOB_STATUSES:
        where.append("j.status = %s")
        params.append(args["status"])
    w = " AND ".join(where)
    frm = "FROM job j JOIN employer e ON e.id = j.employer_id"
    total = db.fetch_value(f"SELECT COUNT(*) {frm} WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT j.id, j.title, j.status, j.job_type, j.location, j.posted_at, j.closing_at, e.company_name,
                   (SELECT COUNT(*) FROM application a WHERE a.job_id = j.id) AS applicants,
                   (SELECT string_agg(TRIM(CONCAT_WS(' ', r.first_name, r.last_name)), ', ')
                      FROM job_assignment ja JOIN recruiter r ON r.id = ja.recruiter_id WHERE ja.job_id = j.id) AS recruiters
            {frm} WHERE {w} ORDER BY j.posted_at DESC, j.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="jobs")


def set_job_status(actor, job_id, status):
    if status not in JOB_STATUSES:
        raise ApiError("Invalid job status.", 422)
    if not db.execute("UPDATE job SET status = %s WHERE id = %s", (status, job_id)):
        raise NotFound("Job not found.")
    audit("STATUS", "job", job_id, {"to": status, "by": "admin"}, user_id=actor.id)


def assign_recruiter(actor, job_id, recruiter_id):
    if not db.fetch_one("SELECT 1 FROM job WHERE id = %s", (job_id,)):
        raise NotFound("Job not found.")
    if not db.fetch_one("SELECT 1 FROM recruiter WHERE id = %s", (recruiter_id,)):
        raise NotFound("Recruiter not found.")
    row = db.fetch_one(
        """INSERT INTO job_assignment (job_id, recruiter_id, assigned_by) VALUES (%s,%s,%s)
           ON CONFLICT (job_id, recruiter_id) DO NOTHING RETURNING id""", (job_id, recruiter_id, actor.id))
    if not row:
        raise Conflict("This recruiter is already assigned to the job.")
    audit("ASSIGN", "job", job_id, {"recruiter_id": recruiter_id}, user_id=actor.id)


# ---------------------------------------------------------------- recruiters & organisations
def list_organisations():
    return db.fetch_all("SELECT id, organisation_name, organisation_type, location FROM organisation ORDER BY organisation_name")


def list_recruiters():
    return db.fetch_all(
        """SELECT r.id, r.first_name, r.last_name, u.email, u.is_active, o.organisation_name, r.organisation_id
           FROM recruiter r JOIN app_user u ON u.id = r.user_id JOIN organisation o ON o.id = r.organisation_id
           ORDER BY r.first_name, r.id""")


def create_recruiter(actor, data):
    v = Validator(data)
    v.email()
    v.text("first_name", "First name", required=True, max_len=100)
    v.text("last_name", "Last name", max_len=100)
    v.phone()
    v.number("organisation_id", "Organisation", integer=True, minimum=1, required=True)
    err = validate_password(data.get("password"))
    if err:
        v.errors["password"] = err
    c = v.finish()
    with db.transaction() as cur:
        cur.execute("SELECT 1 FROM organisation WHERE id = %s", (c["organisation_id"],))
        if not cur.fetchone():
            raise ApiError("Choose an existing organisation.", 422, {"organisation_id": "Organisation not found."})
        cur.execute("SELECT 1 FROM app_user WHERE email = %s", (c["email"],))
        if cur.fetchone():
            raise Conflict("An account with this email already exists.")
        cur.execute("INSERT INTO app_user (email, password_hash, role) VALUES (%s,%s,'recruiter') RETURNING id",
                    (c["email"], generate_password_hash(data["password"])))
        uid = cur.fetchone()["id"]
        cur.execute("""INSERT INTO recruiter (user_id, organisation_id, first_name, last_name, phone)
                       VALUES (%s,%s,%s,%s,%s) RETURNING id""",
                    (uid, c["organisation_id"], c["first_name"], c.get("last_name"), c.get("phone")))
        rid = cur.fetchone()["id"]
        cur.execute("INSERT INTO organisation_member (organisation_id, user_id, member_role) VALUES (%s,%s,'recruiter')",
                    (c["organisation_id"], uid))
        audit("CREATE", "recruiter", rid, {"user_id": uid}, user_id=actor.id, cur=cur)
    return rid


# ---------------------------------------------------------------- logs
def audit_logs(args):
    page, size, offset = parse_page(args, 20, 100)
    where, params = ["TRUE"], []
    if args.get("action"):
        where.append("a.action = %s")
        params.append(args["action"][:100].upper())
    if args.get("entity"):
        where.append("a.entity_name = %s")
        params.append(args["entity"][:100])
    w = " AND ".join(where)
    total = db.fetch_value(f"SELECT COUNT(*) FROM audit_log a WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT a.id, a.action, a.entity_name, a.entity_id, a.details, host(a.ip_address) AS ip_address, a.created_at,
                   u.email AS user_email
            FROM audit_log a LEFT JOIN app_user u ON u.id = a.user_id WHERE {w}
            ORDER BY a.created_at DESC, a.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    return paginated(rows, total, page, size, key="logs")


def error_logs(args):
    page, size, offset = parse_page(args, 20, 100)
    total = db.fetch_value("SELECT COUNT(*) FROM error_log")
    rows = db.fetch_all(
        """SELECT e.id, e.error_code, e.error_message, e.source, e.created_at, u.email AS user_email
           FROM error_log e LEFT JOIN app_user u ON u.id = e.user_id
           ORDER BY e.created_at DESC, e.id DESC LIMIT %s OFFSET %s""", (size, offset))
    return paginated(rows, total, page, size, key="logs")
