from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Response
from psycopg2 import errors as pg_errors

from .auth import AdminUser, CurrentUserDep, DoctorUser, PatientUser, generate_token, hash_password, verify_password
from .database import Connection, get_db, query_db
from .errors import ApiError
from .lock import acquire_lock
from .models import Appointment, Doctor, Specialty, User
from .realtime import emit_to_user
from .schemas import AppointmentPatchIn, BookIn, DoctorCreateIn, LoginIn, RegisterIn, StatusUpdateIn

router = APIRouter()
DB = Annotated[Connection, Depends(get_db)]
VN_TZ = timezone(timedelta(hours=7))

# Bảng chuyển trạng thái hợp lệ cho Bác sĩ
ALLOWED_TRANSITIONS = {
    'PENDING': {'CONFIRMED', 'CANCELLED'},
    'CONFIRMED': {'COMPLETED'},   # đã xác nhận thì bác sĩ không được huỷ
    'COMPLETED': set(),
    'CANCELLED': set(),
}

SLOT_BLOCKED = ('slot_blocked',
                'Khung giờ này đang có người thao tác hoặc đặt lịch. Vui lòng thử lại sau.', 409)
APPOINTMENT_CONFLICT = ('appointment_conflict', 'This doctor is already booked at this time.', 409)
STATUS_CHANGED = ('status_changed',
                  'Trạng thái lịch hẹn vừa được thay đổi bởi thao tác khác. Vui lòng tải lại.', 409)
DOCTOR_NOT_FOUND = ('not_found', 'Doctor not found.', 404)
APPOINTMENT_NOT_FOUND = ('not_found', 'Appointment not found.', 404)
DOCTOR_PROFILE_NOT_FOUND = ('not_found', 'Doctor profile not found for this user.', 404)
DOCTOR_UNAVAILABLE = ('doctor_unavailable', 'This doctor is not accepting appointments.', 422)


def parse_appt_datetime(date_str, time_str):
    try:
        return datetime.strptime(f"{date_str} {time_str}", '%Y-%m-%d %H:%M').replace(tzinfo=VN_TZ)
    except (TypeError, ValueError):
        return None


def notify_doctor(db: Connection, tasks: BackgroundTasks, doctor_id: int, event: str, payload: dict) -> None:
    doctor = Doctor.find_by_id(db, doctor_id)
    if doctor:
        tasks.add_task(emit_to_user, doctor['user_id'], event, payload)


def get_bookable_doctor(db: Connection, doctor_id: int) -> dict:
    doctor = Doctor.find_by_id(db, doctor_id)
    if not doctor:
        raise ApiError(*DOCTOR_NOT_FOUND)
    if not doctor.get('available'):
        raise ApiError(*DOCTOR_UNAVAILABLE)
    return doctor


def get_own_doctor_profile(db: Connection, user_id: int) -> dict:
    doctor = Doctor.find_by_user_id(db, user_id)
    if not doctor:
        raise ApiError(*DOCTOR_PROFILE_NOT_FOUND)
    return doctor

# Chung
@router.get('/health', tags=['system'])
def health():
    return {"status": "ok", "service": "Clinic Appointment System"}


@router.get('/specialties', tags=['public'])
def get_specialties(db: DB):
    return Specialty.get_all(db)

# 1–2. Tài khoản
@router.post('/register', status_code=201, tags=['auth'])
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


@router.post('/login', tags=['auth'])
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

# 3–4. Bác sĩ (công khai)
@router.get('/doctors', tags=['public'])
def get_doctors(db: DB):
    return Doctor.get_all(db)

@router.get('/doctors/{doctor_id:int}', tags=['public'])
def get_doctor(doctor_id: int, db: DB):
    doctor = Doctor.find_by_id(db, doctor_id)
    if not doctor:
        raise ApiError(*DOCTOR_NOT_FOUND)
    return doctor

# 5–7. Lịch hẹn (bệnh nhân)
@router.post('/appointments', status_code=201, tags=['patient'])
def book_appointment(body: BookIn, user: PatientUser, db: DB, tasks: BackgroundTasks):
    doctor = get_bookable_doctor(db, body.doctor_id)
    date, time = body.date, body.time

    with acquire_lock(f"lock:doctor:{body.doctor_id}:{date}:{time}", timeout=15) as acquired:
        if not acquired:
            raise ApiError(*SLOT_BLOCKED)
        if Appointment.check_conflict(db, body.doctor_id, date, time):
            raise ApiError(*APPOINTMENT_CONFLICT)
        try:
            appt_id = Appointment.create(
                db,
                patient_id=user.user_id,
                doctor_id=body.doctor_id,
                date=date,
                time=time,
                reason=body.reason,
            )
        except pg_errors.UniqueViolation:
            raise ApiError(*APPOINTMENT_CONFLICT)

    created_appt = Appointment.find_by_id(db, appt_id)
    # Thông báo lịch khám mới CHỈ tới bác sĩ được đặt
    tasks.add_task(emit_to_user, doctor['user_id'], 'new_appt_created', {
        'appointment': created_appt,
        'doctor_id': created_appt['doctor_id'],
    })
    return {"message": "Appointment booked successfully.", "appointment": created_appt}


@router.get('/my-appointments', tags=['patient'])
def get_my_appointments(user: PatientUser, db: DB):
    return Appointment.find_by_patient(db, user.user_id)


@router.delete('/appointments/{appointment_id:int}', status_code=204, tags=['patient'])
def cancel_appointment(appointment_id: int, user: CurrentUserDep, db: DB, tasks: BackgroundTasks):
    appt = Appointment.find_by_id(db, appointment_id)
    if not appt:
        raise ApiError(*APPOINTMENT_NOT_FOUND)

    if user.role != 'PATIENT' or appt['patient_id'] != user.user_id:
        raise ApiError("forbidden", "You can only cancel your own appointments.", 403)

    if appt['status'] != 'PENDING':
        raise ApiError(
            "validation_failed",
            f"Không thể huỷ lịch hẹn đang ở trạng thái '{appt['status']}'.",
            422,
            {"status": f"Appointment is already {appt['status']}."},
        )

    # Huỷ mềm: giữ bản ghi + lịch sử thanh toán (không DELETE)
    if not Appointment.cancel(db, appointment_id):
        raise ApiError(*STATUS_CHANGED)

    notify_doctor(db, tasks, appt['doctor_id'], 'appointment_changed', {
        'appointment_id': appointment_id,
        'action': 'cancelled',
        'status': 'CANCELLED',
    })
    return Response(status_code=204)


@router.patch('/appointments/{appointment_id:int}', tags=['patient'])
def edit_appointment(appointment_id: int, body: AppointmentPatchIn, user: PatientUser,
                     db: DB, tasks: BackgroundTasks):
    appt = Appointment.find_by_id(db, appointment_id)
    if not appt:
        raise ApiError(*APPOINTMENT_NOT_FOUND)
    if appt['patient_id'] != user.user_id:
        raise ApiError("forbidden", "You can only edit your own appointments.", 403)
    if appt['status'] != 'PENDING':
        raise ApiError(
            "validation_failed",
            "Chỉ có thể sửa lịch hẹn đang ở trạng thái 'Chờ xác nhận' (PENDING).",
            422,
            {"status": "Only PENDING appointments can be edited."},
        )

    # Field nào không gửi thì giữ giá trị cũ
    new_doctor_id = body.doctor_id if body.doctor_id is not None else appt['doctor_id']
    new_date = body.date or appt['date']
    new_time = body.time or appt['time']
    new_reason = (body.reason if body.reason is not None else (appt['reason'] or '')).strip()

    if new_doctor_id != appt['doctor_id']:
        get_bookable_doctor(db, new_doctor_id)

    appt_dt = parse_appt_datetime(new_date, new_time)
    if appt_dt is None:
        raise ApiError("validation_failed", "Invalid date/time.", 422,
                       {"datetime": "Invalid date or time."})
    if appt_dt <= datetime.now(VN_TZ):
        raise ApiError(
            "validation_failed",
            "Không thể đặt lịch hẹn vào thời điểm đã qua. Vui lòng chọn ngày và giờ trong tương lai.",
            422,
            {"datetime": "Appointment datetime must be in the future."},
        )

    conflict_sql = """
        SELECT id FROM appointments
        WHERE doctor_id = ? AND date = ? AND time = ? AND status != 'CANCELLED' AND id != ?
    """
    with acquire_lock(f"lock:doctor:{new_doctor_id}:{new_date}:{new_time}", timeout=15) as acquired:
        if not acquired:
            raise ApiError(*SLOT_BLOCKED)
        if query_db(db, conflict_sql, (new_doctor_id, new_date, new_time, appointment_id), one=True):
            raise ApiError(*APPOINTMENT_CONFLICT)
        try:
            updated = Appointment.update(db, appointment_id, new_doctor_id, new_date, new_time, new_reason)
        except pg_errors.UniqueViolation:
            raise ApiError(*APPOINTMENT_CONFLICT)
        if not updated:
            raise ApiError(*STATUS_CHANGED)

    updated_appt = Appointment.find_by_id(db, appointment_id)

    # Báo cho bác sĩ: lịch bị sửa (nếu đổi bác sĩ thì báo cả bác sĩ cũ lẫn mới)
    event = {'appointment_id': appointment_id, 'action': 'updated', 'status': updated_appt['status']}
    notify_doctor(db, tasks, new_doctor_id, 'appointment_changed', event)
    if new_doctor_id != appt['doctor_id']:
        notify_doctor(db, tasks, appt['doctor_id'], 'appointment_changed', {**event, 'action': 'reassigned'})

    return {"message": "Appointment updated successfully.", "appointment": updated_appt}

# 8–9. Bác sĩ
@router.get('/doctor/appointments', tags=['doctor'])
def get_doctor_appointments(user: DoctorUser, db: DB):
    doctor = get_own_doctor_profile(db, user.user_id)
    return Appointment.find_by_doctor(db, doctor['id'])

@router.put('/doctor/appointments/{appointment_id:int}', tags=['doctor'])
def update_appointment_status(appointment_id: int, body: StatusUpdateIn, user: DoctorUser,
                              db: DB, tasks: BackgroundTasks):
    doctor = get_own_doctor_profile(db, user.user_id)
    appt = Appointment.find_by_id(db, appointment_id)
    if not appt:
        raise ApiError(*APPOINTMENT_NOT_FOUND)
    if appt['doctor_id'] != doctor['id']:
        raise ApiError("forbidden", "You can only update appointments assigned to you.", 403)

    status = body.status
    current_status = appt['status']

    if status not in ALLOWED_TRANSITIONS.get(current_status, set()):
        if current_status in ('COMPLETED', 'CANCELLED'):
            message = f"Không thể thay đổi trạng thái của lịch hẹn đã ở trạng thái '{current_status}'."
        elif status == 'COMPLETED':
            message = "Lịch hẹn cần được Bác sĩ xác nhận (CONFIRMED) trước khi đánh dấu hoàn thành khám."
        elif current_status == 'CONFIRMED' and status == 'CANCELLED':
            message = "Lịch hẹn đã được xác nhận, Bác sĩ không thể huỷ."
        else:
            message = f"Không thể chuyển trạng thái từ '{current_status}' sang '{status}'."
        raise ApiError("validation_failed", message, 422,
                       {"status": f"Transition {current_status} -> {status} is not allowed."})

    if status == 'COMPLETED':
        appt_dt = parse_appt_datetime(appt['date'], appt['time'])
        if appt_dt is not None and datetime.now(VN_TZ) < appt_dt:
            raise ApiError(
                "validation_failed",
                "Chưa đến thời gian hẹn khám. Bác sĩ chỉ có thể đánh dấu hoàn tất khi ca khám đã hoặc đang diễn ra.",
                422,
                {"datetime": "Cannot complete appointment before its scheduled date and time."},
            )

    if not Appointment.update_status(db, appointment_id, status, current_status,
                                     body.diagnosis, body.prescription):
        raise ApiError(*STATUS_CHANGED)
    updated_appt = Appointment.find_by_id(db, appointment_id)

    # Chỉ gửi cho đúng bệnh nhân của lịch hẹn
    tasks.add_task(emit_to_user, appt['patient_id'], 'appointment_updated', {
        'appointment_id': appointment_id,
        'status': status,
        'diagnosis': body.diagnosis,
        'prescription': body.prescription,
        'patient_id': appt['patient_id'],
    })
    return {"message": "Appointment status updated successfully.", "appointment": updated_appt}

# 10. Quản trị
@router.post('/admin/doctors', status_code=201, tags=['admin'])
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


@router.delete('/admin/doctors/{doctor_id:int}', status_code=204, tags=['admin'])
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

@router.get('/admin/patients', tags=['admin'])
def get_all_patients(user: AdminUser, db: DB):
    return User.get_all_patients(db)

@router.get('/admin/appointments', tags=['admin'])
def get_all_appointments(user: AdminUser, db: DB):
    return Appointment.get_all(db)
