"""Public job search / detail and shared job queries."""
import db
from utils.errors import NotFound
from utils.validation import like, paginated, parse_page

LIVE = "j.status = 'open' AND (j.closing_at IS NULL OR j.closing_at >= NOW())"

JOB_COLUMNS = """
    j.id, j.title, j.job_type, j.location, j.work_mode, j.min_salary, j.max_salary, j.currency,
    j.posted_at, j.closing_at, j.status, j.employer_id,
    e.company_name, e.industry,
    (SELECT COUNT(*) FROM application a WHERE a.job_id = j.id) AS applicants,
    COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.skill_name, 'required', js.is_required)
                              ORDER BY js.is_required DESC, s.skill_name)
              FROM job_skill js JOIN skill s ON s.id = js.skill_id WHERE js.job_id = j.id), '[]'::json) AS skills
"""

SORTS = {
    "recent": "j.posted_at DESC, j.id DESC",
    "salary_desc": "COALESCE(j.max_salary, j.min_salary) DESC NULLS LAST, j.id DESC",
    "closing_soon": "j.closing_at ASC NULLS LAST, j.id DESC",
}


def _listify(value):
    return [v for v in (value or "").split(",") if v]


def search_jobs(args):
    page, size, offset = parse_page(args, 12, 50)
    where, params = [LIVE], []
    q = (args.get("q") or "").strip()
    if q:
        pat = like(q[:100])
        where.append("""(j.title ILIKE %s OR j.description ILIKE %s OR e.company_name ILIKE %s OR EXISTS (
                        SELECT 1 FROM job_skill js JOIN skill s ON s.id = js.skill_id
                        WHERE js.job_id = j.id AND s.skill_name ILIKE %s))""")
        params += [pat, pat, pat, pat]
    loc = (args.get("location") or "").strip()
    if loc:
        where.append("j.location ILIKE %s")
        params.append(like(loc[:100]))
    types = _listify(args.get("job_type"))
    if types:
        where.append("j.job_type = ANY(%s)")
        params.append(types)
    modes = _listify(args.get("work_mode"))
    if modes:
        where.append("j.work_mode = ANY(%s)")
        params.append(modes)
    currency = (args.get("currency") or "").strip().upper()
    if currency:
        where.append("j.currency = %s")
        params.append(currency[:3])
    skill_ids = [int(s) for s in _listify(args.get("skills")) if s.isdigit()]
    if skill_ids:
        where.append("EXISTS (SELECT 1 FROM job_skill js WHERE js.job_id = j.id AND js.skill_id = ANY(%s))")
        params.append(skill_ids)
    # Salary filters overlap the job's [min,max] range with the requested range.
    for arg, clause in (("salary_min", "COALESCE(j.max_salary, j.min_salary) >= %s"),
                        ("salary_max", "COALESCE(j.min_salary, j.max_salary) <= %s")):
        raw = args.get(arg)
        if raw not in (None, ""):
            try:
                params.append(float(raw))
                where.append(clause)
            except ValueError:
                pass
    where_sql = " AND ".join(where)
    order = SORTS.get(args.get("sort"), SORTS["recent"])
    base = "FROM job j JOIN employer e ON e.id = j.employer_id WHERE " + where_sql
    total = db.fetch_value("SELECT COUNT(*) " + base, params)
    rows = db.fetch_all(
        f"SELECT {JOB_COLUMNS}, LEFT(j.description, 220) AS summary {base} ORDER BY {order} LIMIT %s OFFSET %s",
        params + [size, offset])
    return paginated(rows, total, page, size, key="jobs")


def get_job(job_id, candidate_id=None):
    """A job is publicly visible when live; also visible to a candidate who already applied."""
    row = db.fetch_one(
        f"""SELECT {JOB_COLUMNS}, j.description,
                   e.website AS company_website, e.location AS company_location,
                   e.verification_status, ({LIVE}) AS is_live
            FROM job j JOIN employer e ON e.id = j.employer_id WHERE j.id = %s""", (job_id,))
    applied = None
    if candidate_id:
        applied = db.fetch_one(
            "SELECT id, status, applied_at FROM application WHERE candidate_id = %s AND job_id = %s",
            (candidate_id, job_id))
    if not row or (not row["is_live"] and not applied):
        raise NotFound("This job is no longer available.")
    row["application"] = applied
    return row


def job_meta():
    return {
        "job_types": [r["job_type"] for r in db.fetch_all(
            "SELECT DISTINCT job_type FROM job WHERE status='open' ORDER BY 1")],
        "work_modes": [r["work_mode"] for r in db.fetch_all(
            "SELECT DISTINCT work_mode FROM job WHERE status='open' AND work_mode IS NOT NULL ORDER BY 1")],
        "locations": [r["location"] for r in db.fetch_all(
            f"""SELECT j.location, COUNT(*) c FROM job j WHERE {LIVE} AND j.location IS NOT NULL
                GROUP BY 1 ORDER BY c DESC, 1 LIMIT 30""")],
        "currencies": [r["currency"] for r in db.fetch_all(
            f"SELECT DISTINCT j.currency FROM job j WHERE {LIVE} ORDER BY 1")],
        "salary": {r["currency"]: {"min": r["min"], "max": r["max"]} for r in db.fetch_all(
            f"""SELECT j.currency, MIN(min_salary) AS min, MAX(COALESCE(max_salary, min_salary)) AS max
                FROM job j WHERE {LIVE} GROUP BY j.currency""")},
        "skills": list_skills(),
    }


def list_skills():
    return db.fetch_all("SELECT id, skill_name AS name, category FROM skill ORDER BY skill_name")


def public_stats():
    return db.fetch_one(
        f"""SELECT
              (SELECT COUNT(*) FROM job j WHERE {LIVE}) AS open_jobs,
              (SELECT COUNT(*) FROM employer WHERE verification_status = 'verified') AS employers,
              (SELECT COUNT(*) FROM candidate) AS candidates,
              (SELECT COUNT(*) FROM application) AS applications,
              (SELECT COUNT(*) FROM application WHERE status = 'hired') AS hires""")


def latest_jobs(limit=6):
    return db.fetch_all(
        f"SELECT {JOB_COLUMNS}, LEFT(j.description, 160) AS summary FROM job j "
        f"JOIN employer e ON e.id = j.employer_id WHERE {LIVE} ORDER BY j.posted_at DESC LIMIT %s", (limit,))
