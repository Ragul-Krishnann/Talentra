"""Authentication helpers: User model, role decorators, audit/error logging."""
import json
from functools import wraps

from flask import request
from flask_login import UserMixin, current_user

import db
from utils.errors import ApiError

ADMIN_ROLES = ("admin", "super_admin")


class User(UserMixin):
    def __init__(self, user_id, email, role, name=None):
        self.id = user_id
        self.email = email
        self.role = role
        self.name = name

    def get_id(self):
        return str(self.id)

    def to_dict(self):
        return {"id": self.id, "email": self.email, "role": self.role, "name": self.name}


def roles_required(*roles):
    """Allow only authenticated users whose *server-side* role is in `roles`."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if not current_user.is_authenticated:
                raise ApiError("Please sign in to continue.", 401)
            if current_user.role not in roles:
                raise ApiError("You do not have access to this resource.", 403)
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def client_ip():
    return request.remote_addr


def audit(action, entity_name=None, entity_id=None, details=None, user_id=None, cur=None):
    """Write to the existing audit_log table. Never lets logging break a request."""
    try:
        uid = user_id if user_id is not None else (current_user.id if current_user.is_authenticated else None)
        sql = """INSERT INTO audit_log (user_id, action, entity_name, entity_id, details, ip_address)
                 VALUES (%s, %s, %s, %s, %s::jsonb, %s)"""
        params = (uid, action, entity_name, entity_id, json.dumps(details, default=str) if details else None,
                  client_ip())
        if cur is not None:
            cur.execute(sql, params)
        else:
            db.execute(sql, params)
    except Exception:  # pragma: no cover - logging must not fail the request
        pass


def log_error(message, code=None, source=None):
    """Persist an unexpected server error to the existing error_log table."""
    try:
        uid = current_user.id if current_user.is_authenticated else None
        db.execute(
            "INSERT INTO error_log (user_id, error_code, error_message, source) VALUES (%s,%s,%s,%s)",
            (uid, code, str(message)[:2000], (source or request.path)[:150]))
    except Exception:  # pragma: no cover
        pass
