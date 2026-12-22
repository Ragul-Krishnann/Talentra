from flask import Blueprint, jsonify, request
from flask_login import current_user

from services import notification_service as svc
from utils.errors import ApiError

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


def _require_login():
    if not current_user.is_authenticated:
        raise ApiError("Please sign in to continue.", 401)


@notifications_bp.get("")
def list_():
    _require_login()
    return jsonify(success=True, **svc.list_for(current_user.id, request.args))


@notifications_bp.post("/read")
def read_all():
    _require_login()
    svc.mark_read(current_user.id)
    return jsonify(success=True)


@notifications_bp.post("/<int:nid>/read")
def read_one(nid):
    _require_login()
    svc.mark_read(current_user.id, nid)
    return jsonify(success=True)
