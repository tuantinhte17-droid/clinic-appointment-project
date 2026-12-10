"""
Xác thực (JWT) và phân quyền theo vai trò – dạng dependency của FastAPI.

Bản Flask dùng decorator:            Bản FastAPI dùng dependency:

    @token_required                      def my_appts(user: PatientUser): ...
    @role_required('PATIENT')            def any_user(user: CurrentUserDep): ...
    def my_appts(current_user): ...      def staff(user = Depends(require_role('DOCTOR', 'ADMIN'))): ...

Giữ nguyên hợp đồng lỗi của bản Flask:
    thiếu / sai định dạng / token hỏng-hết hạn -> 401 unauthorized
    sai vai trò                                 -> 403 forbidden
"""
import datetime
from dataclasses import dataclass
from typing import Annotated, Any, Callable

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from werkzeug.security import check_password_hash, generate_password_hash

from .config import get_settings
from .errors import ApiError

JWT_ALGORITHM = 'HS256'
ROLES = ('PATIENT', 'DOCTOR', 'ADMIN')

MISSING_TOKEN_MESSAGE = 'Authentication token is required.'
BAD_HEADER_MESSAGE = 'Authorization header must be in format: Bearer <token>'
INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token.'


# ---------------------------------------------------------------------------
# Mật khẩu (werkzeug: giữ tương thích hash "scrypt:..." đã có trong DB / seed)
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    return generate_password_hash(password)


def verify_password(stored_hash: str | None, password: Any) -> bool:
    if not stored_hash or not password or not isinstance(password, str):
        return False
    try:
        return check_password_hash(stored_hash, password)
    except (ValueError, TypeError):      # hash hỏng / thuật toán lạ -> coi như sai mật khẩu
        return False

# JWT
def get_jwt_secret() -> str:
    return get_settings().JWT_SECRET_KEY

def generate_token(user_id: int, role: str, hours: float | None = None) -> str:
    now = datetime.datetime.now(datetime.timezone.utc)
    lifetime = get_settings().JWT_EXPIRE_HOURS if hours is None else hours
    payload = {
        'user_id': user_id,
        'role': role,
        'iat': now,
        'exp': now + datetime.timedelta(hours=lifetime),
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_token(token: str | None) -> dict | None:
    """Payload nếu token hợp lệ, ngược lại None (sai chữ ký, hết hạn, thiếu claim, sai kiểu...)."""
    if not token or not isinstance(token, str):
        return None
    try:
        payload = jwt.decode(
            token, get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],                 # chặn tấn công đổi alg (vd 'none')
            options={'require': ['exp', 'iat']},
        )
    except jwt.InvalidTokenError:                       # gồm cả ExpiredSignatureError
        return None
    user_id, role = payload.get('user_id'), payload.get('role')
    if not isinstance(user_id, int) or isinstance(user_id, bool) or role not in ROLES:
        return None
    return payload


# Dependencies
@dataclass(frozen=True)
class CurrentUser:
    user_id: int
    role: str

# auto_error=False: tự xử lý lỗi để giữ đúng câu thông báo cũ.
# Khai báo scheme này giúp trang /docs có nút "Authorize" (Bearer token).
_bearer_scheme = HTTPBearer(auto_error=False, description='JWT lấy từ POST /api/login')

def _unauthorized(message: str) -> ApiError:
    return ApiError('unauthorized', message, 401)

def get_current_user(
    request: Request,
    _: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)] = None,
) -> CurrentUser:
    """Đọc header `Authorization: Bearer <token>` -> CurrentUser, hoặc 401."""
    auth_header = request.headers.get('Authorization')
    if not auth_header:
        raise _unauthorized(MISSING_TOKEN_MESSAGE)

    parts = auth_header.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        raise _unauthorized(BAD_HEADER_MESSAGE)

    payload = decode_token(parts[1])
    if not payload:
        raise _unauthorized(INVALID_TOKEN_MESSAGE)

    return CurrentUser(user_id=payload['user_id'], role=payload['role'])


def require_role(*allowed_roles: str) -> Callable[..., CurrentUser]:
    """Tạo dependency chỉ cho phép các vai trò được liệt kê; sai vai trò -> 403."""
    unknown = set(allowed_roles) - set(ROLES)
    if not allowed_roles or unknown:
        raise ValueError(f'require_role: vai trò không hợp lệ {sorted(unknown) or allowed_roles}')

    def dependency(user: Annotated[CurrentUser, Depends(get_current_user)]) -> CurrentUser:
        if user.role not in allowed_roles:
            raise ApiError(
                'forbidden',
                f"Access forbidden. Required role: {', '.join(allowed_roles)}.",
                403,
            )
        return user

    dependency.__name__ = f"require_role_{'_'.join(r.lower() for r in allowed_roles)}"
    return dependency


# Viết tắt cho chữ ký route
CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]
PatientUser = Annotated[CurrentUser, Depends(require_role('PATIENT'))]
DoctorUser = Annotated[CurrentUser, Depends(require_role('DOCTOR'))]
AdminUser = Annotated[CurrentUser, Depends(require_role('ADMIN'))]
