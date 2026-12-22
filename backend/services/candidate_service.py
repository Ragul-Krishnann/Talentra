import json

import db
from services.job_service import JOB_COLUMNS, LIVE
from utils.auth import audit
from utils.errors import ApiError, Conflict, NotFound
from utils.validation import Validator, paginated, parse_page

WITHDRAWABLE = ("submitted", "reviewing", "shortlisted", "interview", "offered")
PROFICIENCY = {"beginner", "intermediate", "advanced", "expert"}


def candidate_id_for(user_id):
    row = db.fetch_one("SELECT id FROM candidate WHERE user_id = %s", (user_id,))
    if not row:
        raise NotFound("Candidate profile not found.")
    return row["id"]


# ---------------------------------------------------------------- profile
def get_profile(user_id):
    p = db.fetch_one(
        """SELECT c.id, c.first_name, c.last_name, c.phone, c.summary, c.location, u.email, c.created_at
           FROM candidate c JOIN app_user u ON u.id = c.user_id WHERE c.user_id = %s""", (user_id,))
    if not p:
        raise NotFound("Candidate profile not found.")
    return _attach_details(p)


def _attach_details(p):
    cid = p["id"]
    p["education"] = db.fetch_all(
        "SELECT id, institution_name, degree, field_of_study, start_date, end_date, grade FROM education "
        "WHERE candidate_id = %s ORDER BY end_date DESC NULLS FIRST, id DESC", (cid,))
    p["experience"] = db.fetch_all(
        "SELECT id, company_name, job_title, employment_type, start_date, end_date, description FROM experience "
        "WHERE candidate_id = %s ORDER BY end_date DESC NULLS FIRST, id DESC", (cid,))
    p["skills"] = db.fetch_all(
        """SELECT cs.id, cs.skill_id, s.skill_name AS name, s.category, cs.proficiency_level, cs.years_of_experience
           FROM candidate_skill cs JOIN skill s ON s.id = cs.skill_id
           WHERE cs.candidate_id = %s ORDER BY s.skill_name""", (cid,))
    return p


def completeness(p):
    checks = {
        "Phone number": bool(p.get("phone")), "Location": bool(p.get("location")),
        "Professional summary": bool(p.get("summary")), "Education": bool(p.get("education")),
        "Experience": bool(p.get("experience")), "Skills": bool(p.get("skills")),
    }
    done = sum(checks.values())
    return {"percent": round(100 * done / len(checks)), "missing": [k for k, ok in checks.items() if not ok]}


def update_profile(user_id, data):
    v = Validator(data)
    v.text("first_name", "First name", required=True, max_len=100)
    v.text("last_name", "Last name", max_len=100)
    v.phone()
    v.text("location", "Location", max_len=150)
    v.text("summary", "Summary", max_len=3000)
    clean = v.finish()
    fields = [f for f in ("first_name", "last_name", "phone", "location", "summary") if f in clean]
    if fields:
        sets = ", ".join(f"{f} = %s" for f in fields)  # field names are whitelisted above
        db.execute(f"UPDATE candidate SET {sets}, updated_at = NOW() WHERE user_id = %s",
                   [clean[f] for f in fields] + [user_id])
    return get_profile(user_id)


# ---------------------------------------------------------------- education / experience
def _owned(table, record_id, cid):
    row = db.fetch_one(f"SELECT id FROM {table} WHERE id = %s AND candidate_id = %s", (record_id, cid))
    if not row:
        raise NotFound("Record not found.")


def _check_dates(v):
    s, e = v.clean.get("start_date"), v.clean.get("end_date")
    if s and e and e < s:
        v.errors["end_date"] = "End date cannot be before the start date."


def save_education(user_id, data, record_id=None):
    cid = candidate_id_for(user_id)
    v = Validator(data)
    v.text("institution_name", "Institution", required=True, max_len=200)
    v.text("degree", "Degree", max_len=150)
    v.text("field_of_study", "Field of study", max_len=150)
    v.date_("start_date", "Start date")
    v.date_("end_date", "End date")
    v.text("grade", "Grade", max_len=50)
    _check_dates(v)
    c = v.finish()
    args = (c["institution_name"], c.get("degree"), c.get("field_of_study"), c.get("start_date"),
            c.get("end_date"), c.get("grade"))
    if record_id:
        _owned("education", record_id, cid)
        db.execute("""UPDATE education SET institution_name=%s, degree=%s, field_of_study=%s, start_date=%s,
                      end_date=%s, grade=%s WHERE id=%s AND candidate_id=%s""", args + (record_id, cid))
        return record_id
    return db.fetch_value(
        """INSERT INTO education (institution_name, degree, field_of_study, start_date, end_date, grade, candidate_id)
           VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""", args + (cid,))


def delete_record(user_id, table, record_id):
    assert table in ("education", "experience")
    cid = candidate_id_for(user_id)
    _owned(table, record_id, cid)
    db.execute(f"DELETE FROM {table} WHERE id = %s AND candidate_id = %s", (record_id, cid))


def save_experience(user_id, data, record_id=None):
    cid = candidate_id_for(user_id)
    v = Validator(data)
    v.text("company_name", "Company", required=True, max_len=200)
    v.text("job_title", "Job title", required=True, max_len=150)
    v.text("employment_type", "Employment type", max_len=50)
    v.date_("start_date", "Start date")
    v.date_("end_date", "End date")
    v.text("description", "Description", max_len=3000)
    _check_dates(v)
    c = v.finish()
    args = (c["company_name"], c["job_title"], c.get("employment_type"), c.get("start_date"),
            c.get("end_date"), c.get("description"))
    if record_id:
        _owned("experience", record_id, cid)
        db.execute("""UPDATE experience SET company_name=%s, job_title=%s, employment_type=%s, start_date=%s,
                      end_date=%s, description=%s WHERE id=%s AND candidate_id=%s""", args + (record_id, cid))
        return record_id
    return db.fetch_value(
        """INSERT INTO experience (company_name, job_title, employment_type, start_date, end_date, description,
                                   candidate_id) VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""", args + (cid,))


# ---------------------------------------------------------------- skills
def save_skill(user_id, data):
    """Add a skill or update proficiency/years if the candidate already has it (unique constraint)."""
    cid = candidate_id_for(user_id)
    v = Validator(data)
    v.number("skill_id", "Skill", integer=True, minimum=1, required=True)
    v.choice("proficiency_level", PROFICIENCY, "Proficiency")
    v.number("years_of_experience", "Years of experience", minimum=0, maximum=60)
    c = v.finish()
    if not db.fetch_one("SELECT 1 FROM skill WHERE id = %s", (c["skill_id"],)):
        raise NotFound("Skill not found.")
    return db.fetch_value(
        """INSERT INTO candidate_skill (candidate_id, skill_id, proficiency_level, years_of_experience)
           VALUES (%s,%s,%s,%s)
           ON CONFLICT (candidate_id, skill_id)
           DO UPDATE SET proficiency_level = EXCLUDED.proficiency_level,
                         years_of_experience = EXCLUDED.years_of_experience
           RETURNING id""",
        (cid, c["skill_id"], c.get("proficiency_level"), c.get("years_of_experience")))


def delete_skill(user_id, candidate_skill_id):
    cid = candidate_id_for(user_id)
    if not db.execute("DELETE FROM candidate_skill WHERE id = %s AND candidate_id = %s", (candidate_skill_id, cid)):
        raise NotFound("Skill not found.")


# ---------------------------------------------------------------- applications
def apply_for_job(user_id, job_id, cover_letter):
    v = Validator({"cover_letter": cover_letter})
    v.text("cover_letter", "Cover letter", max_len=5000)
    letter = v.finish().get("cover_letter")
    cid = candidate_id_for(user_id)
    with db.transaction() as cur:
        cur.execute(f"SELECT j.id, j.title FROM job j WHERE j.id = %s AND {LIVE} FOR SHARE", (job_id,))
        job = cur.fetchone()
        if not job:
            raise ApiError("This job is not open for applications.", 404)
        cur.execute(
            """INSERT INTO application (candidate_id, job_id, cover_letter) VALUES (%s,%s,%s)
               ON CONFLICT (candidate_id, job_id) DO NOTHING RETURNING id, status, applied_at""",
            (cid, job_id, letter))
        row = cur.fetchone()
        if not row:
            cur.execute("SELECT status FROM application WHERE candidate_id=%s AND job_id=%s", (cid, job_id))
            existing = cur.fetchone()
            hint = " You withdrew it earlier, so it cannot be resubmitted." if existing and existing["status"] == "withdrawn" else ""
            raise Conflict("You have already applied for this job." + hint)
        audit("APPLY", "application", row["id"], {"job_id": job_id}, user_id=user_id, cur=cur)
    return row


def list_applications(user_id, args):
    cid = candidate_id_for(user_id)
    page, size, offset = parse_page(args, 10, 50)
    where, params = ["a.candidate_id = %s"], [cid]
    status = args.get("status")
    if status:
        where.append("a.status = %s")
        params.append(status)
    w = " AND ".join(where)
    total = db.fetch_value(f"SELECT COUNT(*) FROM application a WHERE {w}", params)
    rows = db.fetch_all(
        f"""SELECT a.id, a.job_id, a.status, a.applied_at, a.cover_letter,
                   j.title, j.location, j.job_type, j.work_mode, j.status AS job_status, e.company_name
            FROM application a JOIN job j ON j.id = a.job_id JOIN employer e ON e.id = j.employer_id
            WHERE {w} ORDER BY a.applied_at DESC, a.id DESC LIMIT %s OFFSET %s""", params + [size, offset])
    for r in rows:
        r["can_withdraw"] = r["status"] in WITHDRAWABLE
    return paginated(rows, total, page, size, key="applications")


def withdraw_application(user_id, application_id):
    cid = candidate_id_for(user_id)
    with db.transaction() as cur:
        cur.execute("SELECT id, status FROM application WHERE id = %s AND candidate_id = %s FOR UPDATE",
                    (application_id, cid))
        row = cur.fetchone()
        if not row:
            raise NotFound("Application not found.")
        if row["status"] not in WITHDRAWABLE:
            raise Conflict(f"An application that is '{row['status']}' can no longer be withdrawn.")
        cur.execute("UPDATE application SET status = 'withdrawn' WHERE id = %s", (application_id,))
        audit("WITHDRAW", "application", application_id, user_id=user_id, cur=cur)


# ---------------------------------------------------------------- activity / dashboard
def record_job_view(user_id, job_id):
    """Use candidate_activity (existing table) to remember recently viewed jobs."""
    cid = db.fetch_value("SELECT id FROM candidate WHERE user_id = %s", (user_id,))
    if not cid:
        return
    recent = db.fetch_one(
        """SELECT 1 FROM candidate_activity WHERE candidate_id = %s AND activity_type = 'job_view'
           AND activity_details->>'job_id' = %s AND created_at > NOW() - INTERVAL '1 hour'""", (cid, str(job_id)))
    if not recent:
        db.execute("INSERT INTO candidate_activity (candidate_id, activity_type, activity_details) VALUES (%s,'job_view',%s::jsonb)",
                   (cid, json.dumps({"job_id": job_id})))


def recommended_jobs(cid, limit=6):
    return db.fetch_all(
        f"""WITH mine AS (SELECT skill_id FROM candidate_skill WHERE candidate_id = %s)
            SELECT {JOB_COLUMNS}, LEFT(j.description, 160) AS summary,
                   (SELECT COUNT(*) FROM job_skill js WHERE js.job_id = j.id
                      AND js.skill_id IN (SELECT skill_id FROM mine)) AS matching_skills
            FROM job j JOIN employer e ON e.id = j.employer_id
            WHERE {LIVE}
              AND NOT EXISTS (SELECT 1 FROM application a WHERE a.job_id = j.id AND a.candidate_id = %s)
            ORDER BY matching_skills DESC, j.posted_at DESC LIMIT %s""", (cid, cid, limit))


def dashboard(user_id):
    profile = get_profile(user_id)
    cid = profile["id"]
    counts = {r["status"]: r["n"] for r in db.fetch_all(
        "SELECT status, COUNT(*) AS n FROM application WHERE candidate_id = %s GROUP BY status", (cid,))}
    total = sum(counts.values())
    stats = {
        "total": total,
        "pending": counts.get("submitted", 0) + counts.get("reviewing", 0),
        "shortlisted": counts.get("shortlisted", 0),
        "interview": counts.get("interview", 0),
        "rejected": counts.get("rejected", 0),
        "offered": counts.get("offered", 0),
        "hired": counts.get("hired", 0),
        "withdrawn": counts.get("withdrawn", 0),
    }
    recent = db.fetch_all(
        """SELECT a.id, a.job_id, a.status, a.applied_at, j.title, e.company_name
           FROM application a JOIN job j ON j.id = a.job_id JOIN employer e ON e.id = j.employer_id
           WHERE a.candidate_id = %s ORDER BY a.applied_at DESC LIMIT 5""", (cid,))
    viewed = db.fetch_all(
        f"""SELECT DISTINCT ON (j.id) j.id, j.title, j.location, j.job_type, e.company_name, ca.created_at AS viewed_at, ({LIVE}) AS is_live
            FROM candidate_activity ca JOIN job j ON j.id = (ca.activity_details->>'job_id')::bigint
            JOIN employer e ON e.id = j.employer_id
            WHERE ca.candidate_id = %s AND ca.activity_type = 'job_view'
            ORDER BY j.id, ca.created_at DESC""", (cid,))
    viewed = sorted(viewed, key=lambda r: r["viewed_at"], reverse=True)[:5]
    return {
        "profile": {"first_name": profile["first_name"], "last_name": profile["last_name"]},
        "stats": stats,
        "status_breakdown": [{"status": k, "count": v} for k, v in counts.items()],
        "recent_applications": recent,
        "recently_viewed": viewed,
        "recommended_jobs": recommended_jobs(cid),
        "completeness": completeness(profile),
    }
