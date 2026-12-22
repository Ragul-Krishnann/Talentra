from flask import Blueprint, jsonify, request
from flask_login import current_user

from services import candidate_service, job_service

public_bp = Blueprint("public", __name__, url_prefix="/api")


@public_bp.get("/jobs")
@public_bp.get("/jobs/")
def jobs():
    return jsonify(success=True, **job_service.search_jobs(request.args))


@public_bp.get("/jobs/meta")
def jobs_meta():
    return jsonify(success=True, **job_service.job_meta())


@public_bp.get("/jobs/<int:job_id>")
def job_detail(job_id):
    cid = None
    if current_user.is_authenticated and current_user.role == "candidate":
        cid = candidate_service.candidate_id_for(current_user.id)
        candidate_service.record_job_view(current_user.id, job_id)
    return jsonify(success=True, job=job_service.get_job(job_id, cid))


@public_bp.get("/public/stats")
def stats():
    return jsonify(success=True, stats=job_service.public_stats(), latest_jobs=job_service.latest_jobs(6))


@public_bp.get("/skills")
def skills():
    return jsonify(success=True, skills=job_service.list_skills())
