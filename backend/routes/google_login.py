
import os
import secrets
import time

from flask import Blueprint, request, session
from flask_login import current_user, login_user
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request
from google.oauth2 import id_token
from requests.exceptions import RequestException

import db
from services import auth_service
from services.session_service import (
    DEVICE_SESSION_KEY,
    register_login_session,
)
from utils.auth import User, audit
from utils.errors import ApiError, Conflict

google_bp = Blueprint("google_login", __name__, url_prefix="/api/auth/google")


def client_id():
    return os.getenv("GOOGLE_CLIENT_ID", "").strip()


@google_bp.post("/start")
def start():
    if not client_id():
        return {"enabled": False}

    nonce = secrets.token_urlsafe(32)
    session["google_challenge"] = [nonce, time.time()]

    return {
        "enabled": True,
        "client_id": client_id(),
        "nonce": nonce,
    }


@google_bp.post("")
def google_login():
    if current_user.is_authenticated:
        raise Conflict("Sign out before switching accounts.")

    data = request.get_json(silent=True)
    challenge = session.get("google_challenge")

    if (
        not client_id()
        or not challenge
        or time.time() - challenge[1] > 600
    ):
        raise ApiError(
            "Refresh the page to restart Google sign-in.",
            400,
        )

    credential = data.get("credential") if isinstance(data, dict) else None

    if not isinstance(credential, str) or not 0 < len(credential) <= 16384:
        raise ApiError("Missing Google credential.")

    try:
        claims = id_token.verify_oauth2_token(
            credential,
            Request(),
            client_id(),
        )
    except (ValueError, GoogleAuthError, RequestException):
        raise ApiError(
            "Google could not verify this login. Please try again.",
            403,
        )

    subject = claims.get("sub")
    email = (claims.get("email") or "").strip().lower()

    if (
        not subject
        or not email
        or claims.get("email_verified") is not True
        or claims.get("nonce") != challenge[0]
    ):
        raise ApiError(
            "Google identity verification failed. Refresh and try again.",
            403,
        )

    uid = db.fetch_value(
        "SELECT user_id FROM google_identity WHERE subject=%s",
        (subject,),
    )

    if not uid:
        existing = db.fetch_value(
            "SELECT id FROM app_user WHERE lower(email)=%s",
            (email,),
        )

        if existing:
            if data.get("action") != "link":
                return {
                    "step": "link",
                    "email": email,
                }

            uid = auth_service.authenticate(
                email,
                data.get("password"),
                request.remote_addr,
            )

            if uid != existing:
                raise Conflict(
                    "Please sign in with your Talentra password."
                )

            with db.transaction() as cur:
                cur.execute(
                    """
                    INSERT INTO google_identity(subject, user_id)
                    SELECT %s, id
                    FROM app_user
                    WHERE id=%s
                      AND email=%s
                      AND is_active
                    ON CONFLICT DO NOTHING
                    RETURNING user_id
                    """,
                    (subject, uid, email),
                )

                if not cur.fetchone():
                    raise Conflict(
                        "Unable to link this account. Try password sign-in."
                    )

                audit(
                    "GOOGLE_LINK",
                    "app_user",
                    uid,
                    user_id=uid,
                    cur=cur,
                )

        else:
            if data.get("action") != "signup":
                return {
                    "step": "signup",
                    "email": email,
                    "first": claims.get("given_name", ""),
                    "last": claims.get("family_name", ""),
                }

            uid = auth_service.register(
                {
                    "email": email,
                    "role": data.get("role"),
                    "profile": data.get("profile"),
                },
                google_subject=subject,
            )

    row = auth_service.get_user_with_name(uid)

    if not row:
        raise ApiError("This account is inactive.", 403)

    # Preserve the browser device identity before clearing
    # the temporary Google authentication challenge.
    device_id = session.get(DEVICE_SESSION_KEY)

    session.clear()

    if device_id:
        session[DEVICE_SESSION_KEY] = device_id

    login_user(
        User(
            row["id"],
            row["email"],
            row["role"],
            row["name"],
        )
    )

    # Register the authenticated device and database session.
    register_login_session(uid)

    audit(
        "GOOGLE_LOGIN",
        "app_user",
        uid,
        user_id=uid,
    )

    return {
        "step": "done",
        "role": row["role"],
    }
