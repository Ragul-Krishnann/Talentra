from flask import Blueprint, jsonify, request
from flask_login import current_user
from services.billing_sessions import sign_in, sign_out

from services import auth_service
from utils.auth import User, audit, roles_required
from utils.errors import ApiError

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

ROLE_HOME = {"candidate": "/candidate", "employer": "/employer", "recruiter": "/recruiter",
             "admin": "/admin", "super_admin": "/admin"}


def _session_payload(user):
    d = user.to_dict() if hasattr(user, "to_dict") else user
    return {**d, "home": ROLE_HOME.get(d["role"], "/")}


@auth_bp.post("/register")
def register():
    user_id = auth_service.register(request.get_json(silent=True))
    row = auth_service.get_user_with_name(user_id)
    sign_in(User(row["id"], row["email"], row["role"], row["name"]))
    return jsonify(success=True, message="Account created.", user=_session_payload(current_user)), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Invalid request.", 400)
    user_id = auth_service.authenticate(data.get("email"), data.get("password"), request.remote_addr)
    row = auth_service.get_user_with_name(user_id)
    sign_in(User(row["id"], row["email"], row["role"], row["name"]))
    audit("LOGIN", "app_user", user_id, user_id=user_id)
    return jsonify(success=True, message="Signed in.", user=_session_payload(current_user))


@auth_bp.get("/me")
def me():
    if not current_user.is_authenticated:
        return jsonify(success=True, authenticated=False, user=None)
    return jsonify(success=True, authenticated=True, user=_session_payload(current_user))


@auth_bp.post("/logout")
def logout():
    if current_user.is_authenticated:
        audit("LOGOUT", "app_user", current_user.id)
        sign_out()
    return jsonify(success=True, message="Signed out.")
