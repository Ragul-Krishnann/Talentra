from flask import Blueprint, jsonify, request
from flask_login import current_user

from services import employer_service as svc
from utils.auth import roles_required
from utils.errors import ApiError

employer_bp = Blueprint("employer", __name__, url_prefix="/api/employer")
only_employer = roles_required("employer")


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.", 400)
    return data


@employer_bp.get("/dashboard")
@only_employer
def dashboard():
    return jsonify(success=True, **svc.dashboard(current_user.id))


@employer_bp.get("/profile")
@only_employer
def get_profile():
    return jsonify(success=True, profile=svc.get_profile(current_user.id))


@employer_bp.put("/profile")
@only_employer
def put_profile():
    return jsonify(success=True, message="Company profile updated.", profile=svc.update_profile(current_user.id, body()))


@employer_bp.get("/jobs")
@only_employer
def jobs():
    return jsonify(success=True, **svc.list_jobs(current_user.id, request.args))


@employer_bp.post("/jobs")
@only_employer
def create_job():
    job_id = svc.create_job(current_user.id, body())
    return jsonify(success=True, message="Job saved.", job_id=job_id), 201


@employer_bp.get("/jobs/<int:job_id>")
@only_employer
def job(job_id):
    return jsonify(success=True, job=svc.get_job(current_user.id, job_id))


@employer_bp.put("/jobs/<int:job_id>")
@only_employer
def update_job(job_id):
    return jsonify(success=True, message="Job updated.", job=svc.update_job(current_user.id, job_id, body()))


@employer_bp.post("/jobs/<int:job_id>/<action>")
@only_employer
def job_action(job_id, action):
    status = svc.change_job_status(current_user.id, job_id, action)
    return jsonify(success=True, message=f"Job is now {status}.", status=status)


@employer_bp.get("/applications")
@only_employer
def applications():
    return jsonify(success=True, **svc.list_applications(current_user.id, request.args))


@employer_bp.get("/applications/<int:application_id>")
@only_employer
def application(application_id):
    return jsonify(success=True, application=svc.get_application(current_user.id, application_id))


@employer_bp.patch("/applications/<int:application_id>")
@only_employer
def update_application(application_id):
    emp = svc.employer_for(current_user.id)
    status = svc.set_application_status(current_user.id, application_id, body().get("status"), employer_id=emp["id"])
    return jsonify(success=True, message="Application status updated.", status=status)
