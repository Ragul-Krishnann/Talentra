
"""Role-specific billing snapshots and atomic commands."""

import json
from uuid import UUID

from flask import Blueprint, current_app, request, session
from flask_login import current_user, login_required

import db
from services.billing import Billing, validate
from services.billing_sessions import digest
from services.session_service import LOGIN_TOKEN_KEY
from utils.errors import ApiError, Conflict, Forbidden

billing_bp = Blueprint("billing", __name__, url_prefix="/api/billing")


def authorize(scope):
    role = "admin" if current_user.role == "super_admin" else current_user.role

    if scope not in ("admin", "candidate", "employer", "recruiter") or scope != role:
        raise Forbidden()

    return current_user.id


def current_session_token_hash():
    raw_token = session.get(LOGIN_TOKEN_KEY)

    if not raw_token:
        raise ApiError("Please sign in again.", 401)

    return digest(raw_token)


@billing_bp.get("/<scope>")
@login_required
def read(scope):
    uid = authorize(scope)

    if not current_app.config["BILLING_ENABLED"]:
        return {"data": None}

    token_hash = current_session_token_hash()

    with db.transaction() as cur:
        if not current_app.testing:
            cur.execute(
                "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"
            )

        return {
            "data": Billing(cur, uid, scope, token_hash).read()
        }


@billing_bp.post("/<scope>/actions")
@login_required
def command(scope):
    uid = authorize(scope)

    if not current_app.config["BILLING_ENABLED"]:
        raise Forbidden("Billing is disabled.")

    token_hash = current_session_token_hash()

    try:
        key = str(UUID(request.headers.get("Idempotency-Key", "")))
    except ValueError:
        raise ApiError("Supply a UUID Idempotency-Key.", 400) from None

    body = request.get_json(silent=True)

    if not isinstance(body, dict):
        raise ApiError("Expected a JSON object.", 400)

    kind = validate(scope, body)
    fingerprint = digest(json.dumps([scope, body], sort_keys=True))

    with db.transaction() as cur:
        cur.execute(
            "SELECT id FROM app_user WHERE id=%s FOR UPDATE",
            (uid,),
        )

        service = Billing(cur, uid, scope, token_hash)

        if not service.value(
            """
            SELECT id
            FROM user_session
            WHERE user_id=%s
              AND session_token_hash=%s
              AND is_active
              AND expires_at>now()
              AND revoked_at IS NULL
            """,
            uid,
            service.token,
        ):
            raise ApiError("Please sign in again.", 401)

        prior = service.one(
            """
            SELECT *
            FROM billing_command
            WHERE user_id=%s AND request_key=%s
            """,
            uid,
            key,
        )

        if prior:
            if prior["fingerprint"] != fingerprint:
                raise Conflict(
                    "This request key was used for a different command."
                )

            event = prior["download_id"]

        else:
            event = service.execute(body)

            decision = {
                "approve": "Approved",
                "reject": "Rejected",
            }.get(kind)

            command_id = service.value(
                """
                INSERT INTO billing_command(
                    user_id,
                    request_key,
                    fingerprint,
                    download_id,
                    reviewed_refund_id,
                    decision
                )
                VALUES(%s,%s,%s,%s,%s,%s)
                RETURNING id
                """,
                uid,
                key,
                fingerprint,
                event,
                body["id"] if decision else None,
                decision,
            )

            service.run(
                """
                INSERT INTO audit_log(
                    user_id,
                    action,
                    entity_name,
                    entity_id,
                    details
                )
                VALUES(%s,%s,'billing_command',%s,%s::jsonb)
                """,
                uid,
                "BILLING_" + kind.upper(),
                command_id,
                json.dumps({
                    "target": body.get("id"),
                    "scope": scope,
                }),
            )

        result = {
            "data": service.read(),
            "message": (
                "Saved. No real money moved."
                if kind in {
                    "subscribe",
                    "recharge",
                    "refund",
                    "approve",
                    "reject",
                }
                else "Saved."
            ),
        }

        if event:
            profiles = service.profiles(body["id"])

            if not profiles or not service.entitled(service.term()):
                raise Forbidden()

            result["profile"] = profiles[0]

        return result
