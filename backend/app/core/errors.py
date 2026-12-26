"""Every error from the API has the same shape:

{"error": {"code": "not_found", "message": "...", "fields": {"email": "..."}}}
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger(__name__)


class AppError(Exception):
    status = 400
    code = "bad_request"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class Unauthorized(AppError):
    status = 401
    code = "unauthorized"


class Forbidden(AppError):
    status = 403
    code = "forbidden"


class NotFound(AppError):
    status = 404
    code = "not_found"


class Conflict(AppError):
    status = 409
    code = "conflict"


class RateLimited(AppError):
    status = 429
    code = "rate_limited"


def error_response(status: int, code: str, message: str, fields: dict | None = None):
    error = {"code": code, "message": message}
    if fields:
        error["fields"] = fields
    return JSONResponse({"error": error}, status_code=status)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, error: AppError):
        return error_response(error.status, error.code, error.message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, error: RequestValidationError):
        fields = {}
        for item in error.errors():
            name = ".".join(str(part) for part in item["loc"][1:]) or "body"
            fields[name] = item["msg"].removeprefix("Value error, ")
        return error_response(422, "validation_error", "Please check the form.", fields)

    @app.exception_handler(HTTPException)
    async def handle_http_error(request: Request, error: HTTPException):
        return error_response(error.status_code, "http_error", str(error.detail))

    @app.exception_handler(Exception)
    async def handle_unknown_error(request: Request, error: Exception):
        # Log the details for us, but never show them to the user.
        logger.exception("Unexpected error on %s %s", request.method, request.url.path)
        return error_response(500, "internal_error", "Something went wrong. Please try again.")
