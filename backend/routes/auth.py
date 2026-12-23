
from flask import Blueprint, jsonify, request
from flask_login import (
    current_user,
    login_user,
    logout_user,
)

from services import auth_service
from services.session_service import (
    register_login_session,
    revoke_login_session,
)
from utils.auth import User, audit
from utils.errors import ApiError

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

ROLE_HOME = {
    "candidate": "/candidate",
    "employer": "/employer",
    "recruiter": "/recruiter",
    "admin": "/admin",
    "super_admin": "/admin",
}


def _session_payload(user):
    data = user.to_dict() if hasattr(user, "to_dict") else user
    return {
        **data,
        "home": ROLE_HOME.get(data["role"], "/"),
    }


@auth_bp.post("/register")
def register():
    user_id = auth_service.register(request.get_json(silent=True))
    row = auth_service.get_user_with_name(user_id)

    if not row:
        raise ApiError(
            "Unable to load the newly created account.",
            500,
        )

    login_user(
        User(
            row["id"],
            row["email"],
            row["role"],
            row["name"],
        )
    )

    register_login_session(user_id)

    return jsonify(
        success=True,
        message="Account created.",
        user=_session_payload(current_user),
    ), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ApiError("Invalid request.", 400)

    user_id = auth_service.authenticate(
        data.get("email"),
        data.get("password"),
        request.remote_addr,
    )

    row = auth_service.get_user_with_name(user_id)

    if not row:
        raise ApiError("This account is inactive.", 403)

    login_user(
        User(
            row["id"],
            row["email"],
            row["role"],
            row["name"],
        )
    )

    register_login_session(user_id)

    audit(
        "LOGIN",
        "app_user",
        user_id,
        user_id=user_id,
    )

    return jsonify(
        success=True,
        message="Signed in.",
        user=_session_payload(current_user),
    )


@auth_bp.get("/me")
def me():
    if not current_user.is_authenticated:
        return jsonify(
            success=True,
            authenticated=False,
            user=None,
        )

    return jsonify(
        success=True,
        authenticated=True,
        user=_session_payload(current_user),
    )


@auth_bp.post("/logout")
def logout():
    if current_user.is_authenticated:
        user_id = current_user.id

        revoke_login_session(user_id)

        audit(
            "LOGOUT",
            "app_user",
            user_id,
        )

        logout_user()

    return jsonify(
        success=True,
        message="Signed out.",
    )
