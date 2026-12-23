"""Device and login-session tracking for Talentra."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from flask import current_app, request, session

import db
from utils.auth import audit
from utils.errors import ApiError


DEVICE_SESSION_KEY = "talentra_device_id"
LOGIN_TOKEN_KEY = "talentra_session_token"


def get_device_identity():
    """Return an opaque browser device ID, creating one when absent."""
    device_id = request.headers.get("X-Talentra-Device", "").strip()

    if not device_id:
        device_id = session.get(DEVICE_SESSION_KEY)

    if not device_id:
        device_id = secrets.token_urlsafe(24)

    if len(device_id) > 128:
        raise ApiError("Invalid device identifier.", 400)

    session[DEVICE_SESSION_KEY] = device_id
    return device_id


def register_login_session(user_id):
    """Register a device and login session atomically."""
    device_identifier = get_device_identity()
    device_name = request.headers.get(
        "X-Talentra-Device-Name", "Browser"
    ).strip()[:100] or "Browser"

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    lifetime = int(current_app.config.get(
        "PERMANENT_SESSION_LIFETIME", 43200
    ))
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=lifetime)

    device_limit_reached = False
    device_limit = None
    session_id = None

    with db.transaction() as cur:
        # Serialize logins for the same account.
        cur.execute(
            """
            SELECT id
            FROM app_user
            WHERE id = %s AND is_active = TRUE
            FOR UPDATE
            """,
            (user_id,),
        )

        if not cur.fetchone():
            raise ApiError("This account is inactive.", 403)

        # Find the user's active organisation licence.
        cur.execute(
            """
            SELECT l.max_devices_per_user,
                   ol.id AS organisation_licence_id
            FROM organisation_member om
            JOIN organisation_licence ol
              ON ol.organisation_id = om.organisation_id
            JOIN licence l ON l.id = ol.licence_id
            WHERE om.user_id = %s
              AND ol.status = 'active'
              AND ol.start_at <= NOW()
              AND (ol.end_at IS NULL OR ol.end_at > NOW())
            ORDER BY ol.id
            LIMIT 1
            """,
            (user_id,),
        )
        licence_row = cur.fetchone()

        # Support recruiter organisation links.
        if not licence_row:
            cur.execute(
                """
                SELECT l.max_devices_per_user,
                       ol.id AS organisation_licence_id
                FROM recruiter r
                JOIN organisation_licence ol
                  ON ol.organisation_id = r.organisation_id
                JOIN licence l ON l.id = ol.licence_id
                WHERE r.user_id = %s
                  AND ol.status = 'active'
                  AND ol.start_at <= NOW()
                  AND (ol.end_at IS NULL OR ol.end_at > NOW())
                ORDER BY ol.id
                LIMIT 1
                """,
                (user_id,),
            )
            licence_row = cur.fetchone()

        # Support consultant organisation links.
        if not licence_row:
            cur.execute(
                """
                SELECT l.max_devices_per_user,
                       ol.id AS organisation_licence_id
                FROM consultant c
                JOIN organisation_licence ol
                  ON ol.organisation_id = c.organisation_id
                JOIN licence l ON l.id = ol.licence_id
                WHERE c.user_id = %s
                  AND ol.status = 'active'
                  AND ol.start_at <= NOW()
                  AND (ol.end_at IS NULL OR ol.end_at > NOW())
                ORDER BY ol.id
                LIMIT 1
                """,
                (user_id,),
            )
            licence_row = cur.fetchone()

        # Find an existing device.
        cur.execute(
            """
            SELECT id, is_active
            FROM user_device
            WHERE user_id = %s
              AND device_identifier = %s
            FOR UPDATE
            """,
            (user_id, device_identifier),
        )
        device = cur.fetchone()

        # Check the device limit only for a new device.
        if not device and licence_row:
            cur.execute(
                """
                SELECT COUNT(*) AS total
                FROM user_device
                WHERE user_id = %s
                  AND is_active = TRUE
                """,
                (user_id,),
            )
            active_count = cur.fetchone()["total"]

            if active_count >= licence_row["max_devices_per_user"]:
                device_limit_reached = True
                device_limit = licence_row["max_devices_per_user"]

        # Register or update the device only if the limit is not exceeded.
        if not device_limit_reached:
            if device:
                device_id = device["id"]

                cur.execute(
                    """
                    UPDATE user_device
                    SET is_active = TRUE,
                        device_name = %s,
                        last_seen_at = NOW(),
                        revoked_at = NULL
                    WHERE id = %s
                    """,
                    (device_name, device_id),
                )
            else:
                cur.execute(
                    """
                    INSERT INTO user_device
                        (user_id, device_name, device_identifier,
                         registered_at, last_seen_at, is_active)
                    VALUES (%s, %s, %s, NOW(), NOW(), TRUE)
                    RETURNING id
                    """,
                    (user_id, device_name, device_identifier),
                )
                device_id = cur.fetchone()["id"]

            # Store only the hash in PostgreSQL.
            cur.execute(
                """
                INSERT INTO user_session
                    (user_id, device_id, session_token_hash,
                     login_at, last_activity_at, expires_at, is_active)
                VALUES (%s, %s, %s, NOW(), NOW(), %s, TRUE)
                RETURNING id
                """,
                (user_id, device_id, token_hash, expires_at),
            )
            session_id = cur.fetchone()["id"]

            audit(
                "SESSION_CREATED",
                "user_session",
                session_id,
                {"device_id": device_id},
                user_id=user_id,
                cur=cur,
            )

    # The device-limit audit is written AFTER the main transaction commits.
    if device_limit_reached:
        audit(
            "DEVICE_LIMIT_REJECTED",
            "user_device",
            user_id,
            {"limit": device_limit},
            user_id=user_id,
        )

        raise ApiError(
            "Your organisation's device limit has been reached. "
            "Sign out or deactivate another device before continuing.",
            403,
        )

    session[LOGIN_TOKEN_KEY] = raw_token
    session.permanent = True

    return session_id


def revoke_login_session(user_id):
    """Revoke the current database session on logout."""
    raw_token = session.get(LOGIN_TOKEN_KEY)

    if not raw_token:
        return

    token_hash = hashlib.sha256(
        raw_token.encode("utf-8")
    ).hexdigest()

    with db.transaction() as cur:
        cur.execute(
            """
            UPDATE user_session
            SET is_active = FALSE,
                logout_at = NOW(),
                revoked_at = NOW(),
                revocation_reason = 'User logout',
                last_activity_at = NOW()
            WHERE user_id = %s
              AND session_token_hash = %s
              AND is_active = TRUE
            RETURNING id, device_id
            """,
            (user_id, token_hash),
        )

        row = cur.fetchone()

        if row:
            audit(
                "SESSION_REVOKED",
                "user_session",
                row["id"],
                {
                    "reason": "User logout",
                    "device_id": row["device_id"],
                },
                user_id=user_id,
                cur=cur,
            )

    session.pop(LOGIN_TOKEN_KEY, None)


def validate_login_session(user_id):
    """Check that the current Flask login has a valid database session."""
    raw_token = session.get(LOGIN_TOKEN_KEY)

    if not raw_token:
        return False

    token_hash = hashlib.sha256(
        raw_token.encode("utf-8")
    ).hexdigest()

    with db.transaction() as cur:
        cur.execute(
            """
            UPDATE user_session
            SET last_activity_at = NOW()
            WHERE user_id = %s
              AND session_token_hash = %s
              AND is_active = TRUE
              AND expires_at > NOW()
              AND revoked_at IS NULL
            RETURNING id
            """,
            (user_id, token_hash),
        )

        return cur.fetchone() is not None