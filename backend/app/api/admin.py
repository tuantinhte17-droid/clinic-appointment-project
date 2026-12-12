"""Quản trị: thêm / xoá bác sĩ, xem toàn bộ bệnh nhân và lịch hẹn."""
from fastapi import APIRouter, Response
from psycopg2 import errors as pg_errors

from ..core.errors import ApiError
from ..core.security import hash_password
from ..db.models import Appointment, Doctor, Specialty, User
from ..schemas.requests import DoctorCreateIn
from .deps import DB, AdminUser
from .doctors import DOCTOR_NOT_FOUND

router = APIRouter(prefix='/admin', tags=['admin'])

@router.post('/doctors', status_code=201)
def create_doctor(body: DoctorCreateIn, user: AdminUser, db: DB):
    if User.find_by_email(db, body.email):
        raise ApiError("email_exists", "A user with this email address already exists.", 409)
    if not Specialty.find_by_id(db, body.specialty_id):
        raise ApiError("not_found", "Specialty not found.", 404)

    try:
        user_id = User.create(
            db,
            full_name=body.full_name,
            email=body.email,
            password_hash=hash_password(body.password),
            role='DOCTOR',
        )
    except pg_errors.UniqueViolation:
        raise ApiError("email_exists", "A user with this email address already exists.", 409)

    doctor_id = Doctor.create(
        db,
        user_id=user_id,
        specialty_id=body.specialty_id,
        phone=body.phone,
        experience=body.experience,
        description=body.description,
        available=1,
    )
    return {"message": "Doctor created successfully.", "doctor": Doctor.find_by_id(db, doctor_id)}


@router.delete('/doctors/{doctor_id:int}', status_code=204)
def delete_doctor(doctor_id: int, user: AdminUser, db: DB):
    if not Doctor.find_by_id(db, doctor_id):
        raise ApiError(*DOCTOR_NOT_FOUND)
    try:
        Doctor.delete(db, doctor_id)
    except pg_errors.ForeignKeyViolation:
        raise ApiError(
            "doctor_has_payments",
            "Bác sĩ có lịch hẹn đã thanh toán, không thể xoá. Hãy chuyển sang trạng thái ngừng nhận lịch.",
            409,
        )
    return Response(status_code=204)

@router.get('/patients')
def get_all_patients(user: AdminUser, db: DB):
    return User.get_all_patients(db)

@router.get('/appointments')
def get_all_appointments(user: AdminUser, db: DB):
    return Appointment.get_all(db)
