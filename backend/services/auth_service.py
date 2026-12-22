import time
from collections import defaultdict

from werkzeug.security import check_password_hash, generate_password_hash

import db
from utils.auth import audit
from utils.errors import ApiError, Conflict
from utils.validation import Validator, validate_password

_DUMMY_HASH = generate_password_hash("not-a-real-password")
_failures = defaultdict(list)  # (ip,email) -> [timestamps]; simple in-process throttle
MAX_FAILS, WINDOW = 8, 300


def _throttled(key):
    now = time.time()
    _failures[key] = [t for t in _failures[key] if now - t < WINDOW]
    return len(_failures[key]) >= MAX_FAILS


def register(data, *, google_subject=None):
    """Public self-registration. Only candidate and employer accounts can be created here."""
    v = Validator(data)
    v.email()
    v.choice("role", {"candidate", "employer"}, required=True)
    pw_error = None if google_subject else validate_password(data.get("password"))
    if pw_error:
        v.errors["password"] = pw_error
    profile = data.get("profile") or {}
    pv = Validator(profile if isinstance(profile, dict) else {})
    role = data.get("role")
    if role == "candidate":
        pv.text("first_name", "First name", required=True, max_len=100)
        pv.text("last_name", "Last name", max_len=100)
        pv.phone()
        pv.text("location", "Location", max_len=150)
    elif role == "employer":
        pv.text("company_name", "Company name", required=True, max_len=200)
        pv.text("industry", "Industry", max_len=100)
        pv.url("website")
        pv.text("location", "Location", max_len=150)
    for k, msg in pv.errors.items():
        v.errors[f"profile.{k}"] = msg
    clean = v.finish()
    p = pv.clean

    with db.transaction() as cur:
        cur.execute("SELECT 1 FROM app_user WHERE email = %s", (clean["email"],))
        if cur.fetchone():
            raise Conflict("An account with this email already exists.")
        cur.execute(
            "INSERT INTO app_user (email, password_hash, role) VALUES (%s,%s,%s) RETURNING id",
            (clean["email"], "!" if google_subject else generate_password_hash(data["password"]), clean["role"]))
        user_id = cur.fetchone()["id"]
        if google_subject:
            cur.execute("INSERT INTO google_identity (subject,user_id) VALUES (%s,%s)",
                        (google_subject,user_id))
        if clean["role"] == "candidate":
            cur.execute(
                "INSERT INTO candidate (user_id, first_name, last_name, phone, location) VALUES (%s,%s,%s,%s,%s)",
                (user_id, p["first_name"], p.get("last_name"), p.get("phone"), p.get("location")))
        else:
            cur.execute(
                "INSERT INTO employer (user_id, company_name, industry, website, location) VALUES (%s,%s,%s,%s,%s)",
                (user_id, p["company_name"], p.get("industry"), p.get("website"), p.get("location")))
        audit("REGISTER", "app_user", user_id, {"role": clean["role"]}, user_id=user_id, cur=cur)
    return user_id


def authenticate(email, password, ip):
    email = (email or "").strip().lower()
    if not email or not isinstance(password, str) or not password:
        raise ApiError("Email and password are required.", 400)
    key = (ip, email)
    if _throttled(key):
        raise ApiError("Too many failed attempts. Please wait a few minutes and try again.", 429)
    row = db.fetch_one(
        "SELECT id, email, password_hash, role, is_active FROM app_user WHERE email = %s", (email,))
    ok = False
    try:
        ok = check_password_hash(row["password_hash"] if row else _DUMMY_HASH, password) and row is not None
    except ValueError:  # seeded accounts carry non-werkzeug placeholder hashes
        ok = False
    if not ok:
        _failures[key].append(time.time())
        raise ApiError("Invalid email or password.", 401)
    if not row["is_active"]:
        raise ApiError("This account has been deactivated. Please contact support.", 403)
    _failures.pop(key, None)
    return row["id"]


def get_user_with_name(user_id):
    """Return the session user (None if missing/inactive) with a display name."""
    row = db.fetch_one(
        """SELECT u.id, u.email, u.role,
                  COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), ''),
                    e.company_name,
                    NULLIF(TRIM(CONCAT_WS(' ', r.first_name, r.last_name)), ''),
                    u.email) AS name
           FROM app_user u
           LEFT JOIN candidate c ON c.user_id = u.id
           LEFT JOIN employer e ON e.user_id = u.id
           LEFT JOIN recruiter r ON r.user_id = u.id
           WHERE u.id = %s AND u.is_active""", (user_id,))
    return row
