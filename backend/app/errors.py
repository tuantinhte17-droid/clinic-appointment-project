"""
Định dạng lỗi thống nhất cho toàn bộ API (giữ nguyên hợp đồng của bản Flask):

    {"error": {"code": "<snake_case>", "message": "<câu cho người dùng>", "details": {field: message}}}

- Lỗi nghiệp vụ trong route:          raise ApiError("email_exists", "...", 409)
- JSON hỏng / thiếu body:              400 bad_request
- Sai dữ liệu (Pydantic):              422 validation_failed, details = {field: message}
- 404 / 405 / lỗi HTTP khác:           not_found / method_not_allowed / ...
- Exception không lường trước:         500 internal_server_error (không lộ chi tiết)
"""
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

BAD_REQUEST_MESSAGE = 'Malformed request body or invalid JSON.'
VALIDATION_MESSAGE = 'The request body is invalid.'
NOT_OBJECT_MESSAGE = 'Request body must be a JSON object'

# Lỗi Pydantic nghĩa là "body không phải JSON object" (vd gửi list, số, chuỗi)
_NOT_OBJECT_TYPES = {'model_attributes_type', 'dict_type', 'model_type'}

_HTTP_CODES = {
    400: ('bad_request', 'Bad request.'),
    401: ('unauthorized', 'Authentication token is required.'),
    403: ('forbidden', 'Access forbidden.'),
    404: ('not_found', 'Resource not found.'),
    405: ('method_not_allowed', 'HTTP method not allowed for this endpoint.'),
    409: ('conflict', 'Conflict.'),
    422: ('validation_failed', VALIDATION_MESSAGE),
    503: ('service_unavailable', 'Service temporarily unavailable.'),
}


class ApiError(Exception):
    """Lỗi nghiệp vụ có chủ đích; handler chuyển thành JSON theo format chuẩn."""

    def __init__(self, code: str, message: str, status_code: int = 400,
                 details: dict[str, str] | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


def error_body(code: str, message: str, details: dict[str, Any] | None = None) -> dict:
    return {'error': {'code': code, 'message': message, 'details': details or {}}}


def error_response(code: str, message: str, status_code: int = 400,
                   details: dict[str, Any] | None = None) -> JSONResponse:
    return JSONResponse(error_body(code, message, details), status_code=status_code)


# ---------------------------------------------------------------------------
# Chuyển lỗi Pydantic -> {field: message}
# ---------------------------------------------------------------------------
def _field_of(err: dict) -> str:
    """Tên field để đưa vào `details`.
    - Validator có thể chỉ định field riêng qua ctx['field'] (vd 'datetime', 'body').
    - Bỏ tiền tố 'body' mà FastAPI thêm vào loc."""
    ctx = err.get('ctx') or {}
    if ctx.get('field'):
        return str(ctx['field'])
    loc = [str(p) for p in err.get('loc', ()) if p != 'body']
    return loc[-1] if loc else 'body'


def _message_of(err: dict) -> str:
    if err.get('type') in _NOT_OBJECT_TYPES and _field_of(err) == 'body':
        return NOT_OBJECT_MESSAGE
    return err.get('msg', 'Invalid value.')


def _is_bad_request(errors: list[dict]) -> bool:
    """JSON hỏng hoặc không gửi body -> 400 (giống request.get_json(silent=True) trả None)."""
    for err in errors:
        if err.get('type') == 'json_invalid':
            return True
        if err.get('type') == 'missing' and tuple(err.get('loc', ())) == ('body',):
            return True
    return False


def validation_details(errors: list[dict]) -> dict[str, str]:
    details: dict[str, str] = {}
    for err in errors:
        details.setdefault(_field_of(err), _message_of(err))   # giữ lỗi đầu tiên của mỗi field
    return details


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------
async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return error_response(exc.code, exc.message, exc.status_code, exc.details)


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = list(exc.errors())
    if _is_bad_request(errors):
        return error_response('bad_request', BAD_REQUEST_MESSAGE, 400)
    return error_response('validation_failed', VALIDATION_MESSAGE, 422, validation_details(errors))


async def http_error_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    code, default_message = _HTTP_CODES.get(exc.status_code, ('error', 'Request failed.'))
    # detail mặc định của Starlette ("Not Found", "Method Not Allowed") -> dùng câu chuẩn của API
    message = exc.detail if isinstance(exc.detail, str) and exc.detail not in (
        'Not Found', 'Method Not Allowed', 'Bad Request', 'Unauthorized', 'Forbidden') else default_message
    return JSONResponse(error_body(code, message), status_code=exc.status_code,
                        headers=getattr(exc, 'headers', None))


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception('Unhandled error on %s %s', request.method, request.url.path)
    return error_response('internal_server_error', 'An internal server error occurred.', 500)


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)
