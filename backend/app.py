
"""Talentra API application factory."""

import decimal
import logging
from datetime import date, datetime

from flask import Flask, jsonify, request
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
from flask_login import LoginManager, current_user, logout_user

import db
from config import Config
from services.auth_service import get_user_with_name
from services.session_service import validate_login_session
from utils.auth import User, log_error
from utils.errors import ApiError

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

log = logging.getLogger("talentra")


class JSONProvider(DefaultJSONProvider):
    """ISO-8601 timestamps and plain numbers for NUMERIC columns."""

    @staticmethod
    def default(o):
        if isinstance(o, (datetime, date)):
            return o.isoformat()

        if isinstance(o, decimal.Decimal):
            return float(o)

        return DefaultJSONProvider.default(o)


def create_app():
    app = Flask(__name__)

    app.json = JSONProvider(app)
    app.json.sort_keys = False

    app.config.from_object(Config)

    if not app.config["SECRET_KEY"]:
        if not app.config["DEBUG"]:
            log.warning(
                "SECRET_KEY is not set in backend/.env - using a random "
                "per-process key; sessions will reset on every restart. "
                "Set a long random SECRET_KEY."
            )

        import secrets
        app.config["SECRET_KEY"] = secrets.token_hex(32)

    CORS(
        app,
        supports_credentials=True,
        origins=Config.CORS_ORIGINS,
    )

    login_manager = LoginManager(app)

    @login_manager.user_loader
    def load_user(user_id):
        try:
            row = get_user_with_name(int(user_id))
        except Exception:
            log.exception("Unable to load user %s", user_id)
            return None

        return (
            User(row["id"], row["email"], row["role"], row["name"])
            if row else None
        )

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify(
            success=False,
            message="Please sign in to continue.",
        ), 401

    # --------------------------------------------------
    # BLUEPRINTS
    # --------------------------------------------------

    from routes.spotlight import bp as spotlight_bp
    from routes.interactions import bp as interactions_bp
    from routes.messaging import bp as messaging_bp
    from routes.google_login import google_bp

    from routes.admin import admin_bp
    from routes.database_explorer import database_explorer_bp
    from routes.auth import auth_bp
    from routes.billing import billing_bp
    from routes.candidate import candidate_bp
    from routes.employer import employer_bp
    from routes.notifications import notifications_bp
    from routes.public import public_bp
    from routes.recruiter import recruiter_bp

    for bp in (
        auth_bp,
        billing_bp,
        public_bp,
        candidate_bp,
        employer_bp,
        recruiter_bp,
        admin_bp,
        database_explorer_bp,
        notifications_bp,
        spotlight_bp,
        interactions_bp,
        messaging_bp,
        google_bp,
    ):
        app.register_blueprint(bp)

    # --------------------------------------------------
    # DATABASE MIGRATIONS
    # --------------------------------------------------

    @app.cli.command("install-billing")
    def install_billing():
        from pathlib import Path

        with db.transaction() as cur:
            cur.execute(
                (Path(app.root_path) / "migrations/billing.sql")
                .read_text(encoding="utf-8")
            )

        print("Billing migration complete.")

    @app.cli.command("install-google")
    def install_google():
        from pathlib import Path

        db.execute(
            (Path(app.root_path) / "migrations/google.sql")
            .read_text(encoding="utf-8")
        )

        print("Google identity table ready.")

    @app.cli.command("install-spotlight")
    def install_spotlight():
        """Install only the additional Spotlight tables."""

        from pathlib import Path

        script = Path(app.root_path) / "migrations" / "spotlight.sql"

        with db.transaction() as cursor:
            cursor.execute(script.read_text(encoding="utf-8"))

        print("Spotlight tables ready.")

    # --------------------------------------------------
    # REQUEST VALIDATION
    # --------------------------------------------------

    @app.before_request
    def require_json_for_writes():

        if request.endpoint == "spotlight.publish":
            if request.headers.get("X-Talentra-Upload") != "1":
                return jsonify(message="Missing upload header."), 403

            request.max_content_length = 51 * 1024 * 1024
            return

        # Cheap CSRF defence on top of SameSite cookies.
        if (
            request.method in ("POST", "PUT", "PATCH", "DELETE")
            and request.content_length
        ):
            if not request.is_json:
                return jsonify(
                    success=False,
                    message="Content-Type must be application/json.",
                ), 415

    # --------------------------------------------------
    # DATABASE SESSION VALIDATION
    # --------------------------------------------------

    @app.before_request
    def validate_active_session():
        """
        Ensure every authenticated request has a valid database session.
        """

        if not current_user.is_authenticated:
            return None

        try:
            valid = validate_login_session(current_user.id)

        except Exception:
            log.exception(
                "Unable to validate login session for user %s",
                current_user.id,
            )

            return jsonify(
                success=False,
                authenticated=False,
                message="Unable to verify your session. Please try again.",
            ), 503

        if valid:
            return None

        logout_user()

        public_auth_endpoints = {
            "auth.login",
            "auth.register",
            "google_login.start",
            "google_login.google_login",
        }

        if request.endpoint in public_auth_endpoints:
            return None

        return jsonify(
            success=False,
            authenticated=False,
            message=(
                "Your session has expired or is no longer valid. "
                "Please sign in again."
            ),
        ), 401

    # --------------------------------------------------
    # SECURITY HEADERS
    # --------------------------------------------------

    @app.after_request
    def security_headers(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "same-origin")

        if request.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")

        return resp

    # --------------------------------------------------
    # BASIC ROUTES
    # --------------------------------------------------

    @app.get("/")
    def home():
        return jsonify(
            message="Talentra API",
            status="running",
        )

    @app.get("/api/health")
    def health():
        try:
            version = db.check_connection()

            return jsonify(
                success=True,
                status="ok",
                database="connected",
                version=version.split(",")[0],
            )

        except Exception:
            log.exception("Health check failed")

            return jsonify(
                success=False,
                status="error",
                database="unavailable",
            ), 503

    # --------------------------------------------------
    # ERROR HANDLING
    # --------------------------------------------------

    @app.errorhandler(ApiError)
    def api_error(e):
        body = {
            "success": False,
            "message": e.message,
        }

        if e.errors:
            body["errors"] = e.errors

        return jsonify(body), e.status

    @app.errorhandler(404)
    def not_found(_):
        return jsonify(
            success=False,
            message="Resource not found.",
        ), 404

    @app.errorhandler(405)
    def not_allowed(_):
        return jsonify(
            success=False,
            message="Method not allowed.",
        ), 405

    @app.errorhandler(413)
    def too_large(_):
        return jsonify(
            success=False,
            message="Request is too large.",
        ), 413

    @app.errorhandler(db.IntegrityError)
    def integrity(e):
        log.warning(
            "Integrity error: %s",
            getattr(e, "pgerror", e),
        )

        return jsonify(
            success=False,
            message="That change conflicts with existing data or database rules.",
        ), 409

    @app.errorhandler(Exception)
    def unexpected(e):
        from werkzeug.exceptions import HTTPException

        if isinstance(e, HTTPException):
            return jsonify(
                success=False,
                message=e.description,
            ), e.code

        log.exception(
            "Unhandled error on %s %s",
            request.method,
            request.path,
        )

        log_error(
            f"{type(e).__name__}: {e}",
            code="500",
            source=request.path,
        )

        return jsonify(
            success=False,
            message="Something went wrong on our side. Please try again.",
        ), 500

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=Config.DEBUG,
    )
