"""Tài khoản: đăng ký (bệnh nhân) và đăng nhập."""
from fastapi import APIRouter
from psycopg2 import errors as pg_errors

from ..core.errors import ApiError
from ..core.security import generate_token, hash_password, verify_password
from ..db.models import User
from ..schemas.requests import LoginIn, RegisterIn
from .deps import DB

router = APIRouter(tags=['auth'])

@router.post('/register', status_code=201)
def register(body: RegisterIn, db: DB):
    if User.find_by_email(db, body.email):
        raise ApiError("email_exists", "This email address is already registered.", 409)
    try:
        user_id = User.create(
            db,
            full_name=body.full_name,
            email=body.email,
            password_hash=hash_password(body.password),
            role='PATIENT',
        )
    except pg_errors.UniqueViolation:
        raise ApiError("email_exists", "This email address is already registered.", 409)

    return {"message": "User registered successfully.", "user": User.find_by_id(db, user_id)}


@router.post('/login')
def login(body: LoginIn, db: DB):
    user = User.find_by_email(db, body.email)
    if not user or not verify_password(user['password_hash'], body.password):
        raise ApiError("invalid_credentials", "Invalid email or password.", 401)

    return {
        "token": generate_token(user_id=user['id'], role=user['role']),
        "user": {
            "id": user['id'],
            "full_name": user['full_name'],
            "email": user['email'],
            "role": user['role'],
        },
    }
