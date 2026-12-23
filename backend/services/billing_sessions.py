"""Track real authenticated sessions when the billing migration is enabled."""

import hashlib
import secrets

from flask import current_app, g, request, session
from flask_login import login_user, logout_user

import db
from utils.errors import ApiError


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def valid(uid):
    if not current_app.config["BILLING_ENABLED"]:
        return True
    token = session.get("billing_token")
    if not token:
        return False
    return bool(
        db.fetch_value(
            """
        WITH live AS (
            SELECT s.id,s.device_id,s.last_activity_at FROM user_session s JOIN user_device d ON d.id=s.device_id
            WHERE s.user_id=%s AND s.session_token_hash=%s AND s.is_active AND d.is_active
            AND s.revoked_at IS NULL AND d.revoked_at IS NULL AND s.expires_at>now()
        ), touched AS (
            UPDATE user_session SET last_activity_at=now() WHERE id IN
            (SELECT id FROM live WHERE last_activity_at IS NULL OR last_activity_at<now()-interval '1 minute')
            RETURNING device_id
        ), seen AS (
            UPDATE user_device SET last_seen_at=now() WHERE id IN (SELECT device_id FROM touched)
        ) SELECT EXISTS (SELECT FROM live)""",
            (uid, digest(token)),
        )
    )


def sign_in(user):
    if not current_app.config["BILLING_ENABLED"]:
        session.clear()
        return login_user(user)
    device = request.cookies.get("talentra_device") or secrets.token_urlsafe(32)
    token = secrets.token_urlsafe(32)
    uid = user.id
    with db.transaction() as c:
        c.execute("SELECT id FROM app_user WHERE id=%s FOR UPDATE", (uid,))
        c.execute(
            """SELECT coalesce(min(l.max_devices_per_user),3) AS cap
            FROM seat_assignment a JOIN organisation_licence o ON o.id=a.organisation_licence_id
            JOIN licence l ON l.id=o.licence_id WHERE a.user_id=%s AND a.released_at IS NULL
            AND o.status='active' AND o.start_at<=now() AND (o.end_at IS NULL OR o.end_at>now())""",
            (uid,),
        )
        cap = c.fetchone()["cap"]
        c.execute(
            """SELECT id,is_active FROM user_device
                     WHERE user_id=%s AND device_identifier=%s""",
            (uid, digest(device)),
        )
        row = c.fetchone()
        c.execute(
            """SELECT count(*) AS n FROM user_device WHERE user_id=%s AND is_active""",
            (uid,),
        )
        registered = c.fetchone()["n"]
        full = not row and registered >= cap
        old = digest(session.get("billing_token", ""))
        c.execute(
            """SELECT count(*) AS n FROM user_session WHERE user_id=%s AND is_active
                     AND expires_at>now() AND session_token_hash<>%s""",
            (uid, old),
        )
        denied = c.fetchone()["n"] >= cap or full or (row and not row["is_active"])
        if denied:
            c.execute(
                "INSERT INTO audit_log(user_id,action) VALUES(%s,'BILLING_LOGIN_DENIED')",
                (uid,),
            )
        else:
            c.execute(
                """UPDATE user_session SET is_active=false,logout_at=now()
                         WHERE session_token_hash=%s AND is_active""",
                (old,),
            )
            agent = request.user_agent.string
            name = next(
                (
                    label
                    for key, label in [
                        ("Edg/", "Edge"),
                        ("Firefox/", "Firefox"),
                        ("Chrome/", "Chrome"),
                        ("Safari/", "Safari"),
                    ]
                    if key in agent
                ),
                "Browser",
            )
            c.execute(
                """INSERT INTO user_device(user_id,device_identifier,device_name,last_seen_at)
                VALUES(%s,%s,%s,now()) ON CONFLICT(user_id,device_identifier)
                DO UPDATE SET last_seen_at=now() RETURNING id""",
                (uid, digest(device), name),
            )
            did = c.fetchone()["id"]
            c.execute(
                """INSERT INTO user_session(user_id,device_id,session_token_hash,expires_at,last_activity_at)
                VALUES(%s,%s,%s,now()+%s,now())""",
                (uid, did, digest(token), current_app.permanent_session_lifetime),
            )
    if denied:
        raise ApiError(
            "Device revoked or sign-in limit reached. Review Devices on an active session.",
            403,
        )
    session.clear()
    session["billing_token"] = token
    g.billing_device = device
    return login_user(user)


def set_device_cookie(response):
    if getattr(g, "billing_device", None):
        response.set_cookie(
            "talentra_device",
            g.billing_device,
            max_age=31536000,
            httponly=True,
            secure=current_app.config["SESSION_COOKIE_SECURE"],
            samesite="Lax",
        )
    return response


def sign_out():
    token = session.pop("billing_token", None)
    if token and current_app.config["BILLING_ENABLED"]:
        db.execute(
            """UPDATE user_session SET logout_at=now(),is_active=false
                      WHERE session_token_hash=%s""",
            (digest(token),),
        )
    logout_user()
