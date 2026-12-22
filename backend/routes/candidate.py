from flask import Blueprint, jsonify, request

from services import candidate_service as svc
from utils.auth import roles_required
from utils.errors import ApiError

candidate_bp = Blueprint("candidate", __name__, url_prefix="/api/candidate")
only_candidate = roles_required("candidate")


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.", 400)
    return data


@candidate_bp.get("/dashboard")
@only_candidate
def dashboard():
    from flask_login import current_user
    return jsonify(success=True, **svc.dashboard(current_user.id))


@candidate_bp.get("/profile")
@only_candidate
def get_profile():
    from flask_login import current_user
    p = svc.get_profile(current_user.id)
    return jsonify(success=True, profile=p, completeness=svc.completeness(p))


@candidate_bp.put("/profile")
@only_candidate
def put_profile():
    from flask_login import current_user
    p = svc.update_profile(current_user.id, body())
    return jsonify(success=True, message="Profile updated.", profile=p, completeness=svc.completeness(p))


def _crud(kind, saver):
    from flask_login import current_user

    @candidate_bp.post(f"/{kind}", endpoint=f"add_{kind}")
    @only_candidate
    def add():
        return jsonify(success=True, id=saver(current_user.id, body())), 201

    @candidate_bp.put(f"/{kind}/<int:rid>", endpoint=f"edit_{kind}")
    @only_candidate
    def edit(rid):
        return jsonify(success=True, id=saver(current_user.id, body(), rid))

    @candidate_bp.delete(f"/{kind}/<int:rid>", endpoint=f"del_{kind}")
    @only_candidate
    def delete(rid):
        svc.delete_record(current_user.id, kind, rid)
        return jsonify(success=True, message="Removed.")


_crud("education", svc.save_education)
_crud("experience", svc.save_experience)


@candidate_bp.post("/skills")
@only_candidate
def add_skill():
    from flask_login import current_user
    return jsonify(success=True, id=svc.save_skill(current_user.id, body())), 201


@candidate_bp.delete("/skills/<int:cs_id>")
@only_candidate
def remove_skill(cs_id):
    from flask_login import current_user
    svc.delete_skill(current_user.id, cs_id)
    return jsonify(success=True, message="Skill removed.")


@candidate_bp.get("/applications")
@only_candidate
def applications():
    from flask_login import current_user
    return jsonify(success=True, **svc.list_applications(current_user.id, request.args))


@candidate_bp.post("/applications")
@only_candidate
def apply():
    from flask_login import current_user
    data = body()
    try:
        job_id = int(data.get("job_id"))
        if job_id < 1:
            raise ValueError
    except (TypeError, ValueError):
        raise ApiError("A valid job_id is required.", 422, {"job_id": "Invalid job."})
    row = svc.apply_for_job(current_user.id, job_id, data.get("cover_letter"))
    return jsonify(success=True, message="Application submitted.", application=row), 201


@candidate_bp.delete("/applications/<int:application_id>")
@candidate_bp.patch("/applications/<int:application_id>")
@only_candidate
def withdraw(application_id):
    from flask_login import current_user
    if request.method == "PATCH" and (request.get_json(silent=True) or {}).get("status") != "withdrawn":
        raise ApiError("Candidates may only change an application to 'withdrawn'.", 422)
    svc.withdraw_application(current_user.id, application_id)
    return jsonify(success=True, message="Application withdrawn.")
