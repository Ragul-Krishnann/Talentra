from flask import Blueprint, jsonify, request
from flask_login import current_user

from services import admin_service as svc
from utils.auth import ADMIN_ROLES, roles_required
from utils.errors import ApiError

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")
only_admin = roles_required(*ADMIN_ROLES)


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.", 400)
    return data


@admin_bp.get("/dashboard")
@only_admin
def dashboard():
    return jsonify(success=True, **svc.dashboard())


@admin_bp.get("/users")
@only_admin
def users():
    return jsonify(success=True, **svc.list_users(request.args))


@admin_bp.patch("/users/<int:user_id>")
@only_admin
def update_user(user_id):
    data = body()
    if set(data) - {"is_active"}:
        raise ApiError("Only 'is_active' can be changed. Roles cannot be edited here.", 422)
    svc.set_user_active(current_user, user_id, data.get("is_active"))
    return jsonify(success=True, message="User updated.")


@admin_bp.get("/employers")
@only_admin
def employers():
    return jsonify(success=True, **svc.list_employers(request.args))


@admin_bp.patch("/employers/<int:employer_id>")
@only_admin
def update_employer(employer_id):
    svc.set_employer_verification(current_user, employer_id, body().get("verification_status"))
    return jsonify(success=True, message="Verification status updated.")


@admin_bp.get("/jobs")
@only_admin
def jobs():
    return jsonify(success=True, **svc.list_jobs(request.args))


@admin_bp.patch("/jobs/<int:job_id>")
@only_admin
def update_job(job_id):
    svc.set_job_status(current_user, job_id, body().get("status"))
    return jsonify(success=True, message="Job status updated.")


@admin_bp.post("/jobs/<int:job_id>/assign")
@only_admin
def assign(job_id):
    try:
        rid = int(body().get("recruiter_id"))
    except (TypeError, ValueError):
        raise ApiError("A valid recruiter_id is required.", 422)
    svc.assign_recruiter(current_user, job_id, rid)
    return jsonify(success=True, message="Recruiter assigned."), 201


@admin_bp.get("/organisations")
@only_admin
def organisations():
    return jsonify(success=True, organisations=svc.list_organisations())


@admin_bp.get("/recruiters")
@only_admin
def recruiters():
    return jsonify(success=True, recruiters=svc.list_recruiters())


@admin_bp.post("/recruiters")
@only_admin
def create_recruiter():
    return jsonify(success=True, message="Recruiter account created.", id=svc.create_recruiter(current_user, body())), 201


@admin_bp.get("/audit-logs")
@only_admin
def audit_logs():
    return jsonify(success=True, **svc.audit_logs(request.args))


@admin_bp.get("/error-logs")
@only_admin
def error_logs():
    return jsonify(success=True, **svc.error_logs(request.args))
