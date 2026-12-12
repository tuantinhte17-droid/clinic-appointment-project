"""Gom toàn bộ route REST; main.py gắn `api_router` vào tiền tố /api."""
from fastapi import APIRouter

from . import admin, appointments, auth, doctors, payment

api_router = APIRouter()


@api_router.get('/health', tags=['system'])
def health():
    return {"status": "ok", "service": "Clinic Appointment System"}


for module in (auth, doctors, appointments, admin, payment):
    api_router.include_router(module.router)
