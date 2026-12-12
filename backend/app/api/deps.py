"""Dependency dùng chung cho route: connection DB và người dùng hiện tại (theo vai trò)."""
from dataclasses import dataclass
from typing import Annotated, Callable

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..core.errors import ApiError
from ..core.security import ROLES, decode_token
from ..db.database import Connection, get_db

MISSING_TOKEN_MESSAGE = 'Authentication token is required.'
BAD_HEADER_MESSAGE = 'Authorization header must be in format: Bearer <token>'
INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token.'

DB = Annotated[Connection, Depends(get_db)]

# Dependencies
@dataclass(frozen=True)
class CurrentUser:
    user_id: int
    role: str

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
