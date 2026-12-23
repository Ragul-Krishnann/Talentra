"""Application configuration, read from environment variables / backend/.env."""
import os
from dotenv import load_dotenv

load_dotenv()


def _bool(name, default=False):
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


class Config:
    BILLING_ENABLED = _bool("BILLING_ENABLED")
    BILLING_SIMULATION = _bool("BILLING_SIMULATION")
    SECRET_KEY = os.getenv("SECRET_KEY", "")
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = os.getenv("DB_NAME", "postgres")
    DB_USER = os.getenv("DB_USER", "postgres")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_POOL_MAX = int(os.getenv("DB_POOL_MAX", "10"))

    # Frontend origins allowed to call the API with credentials (only needed when the
    # browser talks to the API directly instead of through the Vite proxy).
    CORS_ORIGINS = [o.strip() for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = _bool("SESSION_COOKIE_SECURE", False)  # True behind HTTPS
    PERMANENT_SESSION_LIFETIME = int(os.getenv("SESSION_LIFETIME_SECONDS", str(60 * 60 * 12)))
    REMEMBER_COOKIE_HTTPONLY = True
    MAX_CONTENT_LENGTH = 1024 * 1024  # 1 MB request bodies are plenty for JSON

    DEBUG = _bool("FLASK_DEBUG", False)
