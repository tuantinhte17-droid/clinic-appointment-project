"""Thông tin công khai: chuyên khoa và bác sĩ."""
from fastapi import APIRouter

from ..core.errors import ApiError
from ..db.models import Doctor, Specialty
from .deps import DB

router = APIRouter(tags=['public'])

DOCTOR_NOT_FOUND = ('not_found', 'Doctor not found.', 404)


@router.get('/specialties')
def get_specialties(db: DB):
    return Specialty.get_all(db)


@router.get('/doctors')
def get_doctors(db: DB):
    return Doctor.get_all(db)

@router.get('/doctors/{doctor_id:int}')
def get_doctor(doctor_id: int, db: DB):
    doctor = Doctor.find_by_id(db, doctor_id)
    if not doctor:
        raise ApiError(*DOCTOR_NOT_FOUND)
    return doctor
