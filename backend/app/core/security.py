import datetime
from typing import Any

import jwt
from werkzeug.security import check_password_hash, generate_password_hash

from .config import get_settings

JWT_ALGORITHM = 'HS256'
ROLES = ('PATIENT', 'DOCTOR', 'ADMIN')


# Mật khẩu (werkzeug: giữ tương thích hash "scrypt:..." đã có trong DB / seed)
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
