"""Small server-side validation helpers. Each collects errors per field."""
import re
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation

from utils.errors import ValidationError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
PHONE_RE = re.compile(r"^[0-9+\-\s()]{7,20}$")


class Validator:
    """Collects field errors and raises one ValidationError at the end."""

    def __init__(self, data):
        if not isinstance(data, dict):
            raise ValidationError({"_": "Request body must be a JSON object."}, "Invalid request.")
        self.data = data
        self.errors = {}
        self.clean = {}

    def _fail(self, field, msg):
        self.errors.setdefault(field, msg)

    def text(self, field, label=None, required=False, max_len=255, min_len=0, nullable=True):
        label = label or field.replace("_", " ").capitalize()
        if field not in self.data:
            if required:
                self._fail(field, f"{label} is required.")
            return None
        value = self.data.get(field)
        if value is None or (isinstance(value, str) and not value.strip()):
            if required:
                self._fail(field, f"{label} is required.")
            self.clean[field] = None
            return None
        if not isinstance(value, str):
            self._fail(field, f"{label} must be text.")
            return None
        value = value.strip()
        if len(value) < min_len:
            self._fail(field, f"{label} must be at least {min_len} characters.")
        elif len(value) > max_len:
            self._fail(field, f"{label} must be at most {max_len} characters.")
        else:
            self.clean[field] = value
        return value

    def choice(self, field, allowed, label=None, required=False, default=None):
        label = label or field.replace("_", " ").capitalize()
        value = self.data.get(field)
        if value in (None, ""):
            if required and default is None:
                self._fail(field, f"{label} is required.")
            elif default is not None:
                self.clean[field] = default
            elif field in self.data:
                self.clean[field] = None
            return
        if value not in allowed:
            self._fail(field, f"{label} must be one of: {', '.join(sorted(allowed))}.")
        else:
            self.clean[field] = value

    def number(self, field, label=None, minimum=None, maximum=None, integer=False, required=False):
        label = label or field.replace("_", " ").capitalize()
        if field not in self.data or self.data[field] in (None, ""):
            if required:
                self._fail(field, f"{label} is required.")
            elif field in self.data:
                self.clean[field] = None
            return
        raw = self.data[field]
        try:
            if isinstance(raw, bool):
                raise InvalidOperation
            num = Decimal(str(raw))
            if integer and num != num.to_integral_value():
                raise InvalidOperation
        except (InvalidOperation, ValueError):
            self._fail(field, f"{label} must be a valid {'whole ' if integer else ''}number.")
            return
        if minimum is not None and num < minimum:
            self._fail(field, f"{label} must be at least {minimum}.")
        elif maximum is not None and num > maximum:
            self._fail(field, f"{label} must be at most {maximum}.")
        else:
            self.clean[field] = int(num) if integer else num

    def date_(self, field, label=None, required=False):
        label = label or field.replace("_", " ").capitalize()
        raw = self.data.get(field)
        if raw in (None, ""):
            if required:
                self._fail(field, f"{label} is required.")
            elif field in self.data:
                self.clean[field] = None
            return
        try:
            self.clean[field] = date.fromisoformat(str(raw)[:10])
        except ValueError:
            self._fail(field, f"{label} must be a valid date (YYYY-MM-DD).")

    def datetime_(self, field, label=None, required=False):
        label = label or field.replace("_", " ").capitalize()
        raw = self.data.get(field)
        if raw in (None, ""):
            if required:
                self._fail(field, f"{label} is required.")
            elif field in self.data:
                self.clean[field] = None
            return
        try:
            value = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            self.clean[field] = value
        except ValueError:
            self._fail(field, f"{label} must be a valid date/time.")

    def email(self, field="email"):
        raw = self.data.get(field)
        if not isinstance(raw, str) or not raw.strip():
            self._fail(field, "Email is required.")
            return
        value = raw.strip().lower()
        if len(value) > 255 or not EMAIL_RE.match(value):
            self._fail(field, "Enter a valid email address.")
        else:
            self.clean[field] = value

    def phone(self, field="phone"):
        raw = self.data.get(field)
        if raw in (None, ""):
            if field in self.data:
                self.clean[field] = None
            return
        if not isinstance(raw, str) or not PHONE_RE.match(raw.strip()):
            self._fail(field, "Enter a valid phone number (digits, +, -, spaces; up to 20 characters).")
        else:
            self.clean[field] = raw.strip()

    def url(self, field, label="Website"):
        raw = self.data.get(field)
        if raw in (None, ""):
            if field in self.data:
                self.clean[field] = None
            return
        if not isinstance(raw, str) or len(raw) > 500 or not re.match(r"^https?://[^\s]+\.[^\s]+$", raw.strip()):
            self._fail(field, f"{label} must start with http:// or https://")
        else:
            self.clean[field] = raw.strip()

    def finish(self):
        if self.errors:
            raise ValidationError(self.errors)
        return self.clean


def validate_password(password):
    if not isinstance(password, str) or len(password) < 8:
        return "Password must contain at least 8 characters."
    if len(password) > 128:
        return "Password must be at most 128 characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must include at least one letter and one number."
    return None


def parse_page(args, default_size=12, max_size=50):
    try:
        page = max(1, int(args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        size = min(max_size, max(1, int(args.get("per_page", default_size))))
    except (TypeError, ValueError):
        size = default_size
    return page, size, (page - 1) * size


def paginated(items, total, page, size, key="items"):
    return {key: items, "pagination": {
        "page": page, "per_page": size, "total": total,
        "pages": max(1, -(-total // size)),
    }}


def like(value):
    """Escape LIKE wildcards in user input and wrap for contains-matching."""
    value = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{value}%"
