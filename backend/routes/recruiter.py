from flask import Blueprint, jsonify, request
from flask_login import current_user

from services import recruiter_service as svc
from utils.auth import roles_required
from utils.errors import ApiError

recruiter_bp = Blueprint("recruiter", __name__, url_prefix="/api/recruiter")
only_recruiter = roles_required("recruiter")


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.", 400)
    return data


@recruiter_bp.get("/dashboard")
@only_recruiter
def dashboard():
    return jsonify(success=True, **svc.dashboard(current_user.id))


@recruiter_bp.get("/candidates")
@only_recruiter
def candidates():
    return jsonify(success=True, **svc.search_candidates(current_user.id, request.args))


@recruiter_bp.get("/candidates/<int:candidate_id>")
@only_recruiter
def candidate(candidate_id):
    return jsonify(success=True, candidate=svc.candidate_detail(current_user.id, candidate_id))


@recruiter_bp.get("/jobs")
@only_recruiter
def jobs():
    return jsonify(success=True, **svc.assigned_jobs(current_user.id, request.args))


@recruiter_bp.get("/applications")
@only_recruiter
def applications():
    return jsonify(success=True, **svc.job_applications(current_user.id, request.args))


@recruiter_bp.patch("/applications/<int:application_id>")
@only_recruiter
def update_application(application_id):
    status = svc.update_application_status(current_user.id, application_id, body().get("status"))
    return jsonify(success=True, message="Application status updated.", status=status)


@recruiter_bp.get("/sourcing-requests")
@only_recruiter
def requests_():
    return jsonify(success=True, **svc.list_requests(current_user.id, request.args))


@recruiter_bp.post("/sourcing-requests")
@only_recruiter
def create_request():
    return jsonify(success=True, message="Sourcing request created.", id=svc.create_request(current_user.id, body())), 201


@recruiter_bp.patch("/sourcing-requests/<int:request_id>")
@only_recruiter
def update_request(request_id):
    svc.set_request_status(current_user.id, request_id, body().get("status"))
    return jsonify(success=True, message="Sourcing request updated.")


@recruiter_bp.get("/sourcing-requests/<int:request_id>/candidates")
@only_recruiter
def request_candidates(request_id):
    return jsonify(success=True, candidates=svc.request_candidates(current_user.id, request_id))


@recruiter_bp.post("/sourcing-requests/<int:request_id>/candidates")
@only_recruiter
def add_candidate(request_id):
    try:
        cid = int(body().get("candidate_id"))
    except (TypeError, ValueError):
        raise ApiError("A valid candidate_id is required.", 422)
    return jsonify(success=True, message="Candidate added.", id=svc.add_sourced_candidate(current_user.id, request_id, cid)), 201


@recruiter_bp.patch("/sourced-candidates/<int:sourced_id>")
@only_recruiter
def update_sourced(sourced_id):
    svc.set_sourced_status(current_user.id, sourced_id, body().get("status"))
    return jsonify(success=True, message="Status updated.")
