"""API exceptions and the JSON envelope used by every endpoint."""


class ApiError(Exception):
    def __init__(self, message, status=400, errors=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.errors = errors or {}


class ValidationError(ApiError):
    def __init__(self, errors, message="Please correct the highlighted fields."):
        super().__init__(message, 422, errors)


class NotFound(ApiError):
    def __init__(self, message="Not found."):
        super().__init__(message, 404)


class Forbidden(ApiError):
    def __init__(self, message="You do not have permission to do that."):
        super().__init__(message, 403)


class Conflict(ApiError):
    def __init__(self, message):
        super().__init__(message, 409)
