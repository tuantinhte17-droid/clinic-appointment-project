"""
Schema request body (Pydantic) – thay cho app/validation.py của bản Flask.

Giữ NGUYÊN câu thông báo lỗi và key trong `details` để frontend không phải sửa.
Mỗi field dùng validator mode='before' nhận giá trị thô (bất kể kiểu) rồi tự kiểm tra,
thay vì để Pydantic tự sinh câu tiếng Anh như "Field required" / "Input should be a valid string".

Khi validator cần gắn lỗi vào key khác tên field (vd 'datetime', 'body'), dùng
`fail(msg, field=...)`; app/errors.py đọc ctx['field'] để đặt key.
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator, model_validator
from pydantic_core import PydanticCustomError

VN_TZ = timezone(timedelta(hours=7))

EMAIL_REGEX = re.compile(r'^[\w\.-]+@[\w\.-]+\.\w+$')
DATE_REGEX = re.compile(r'^\d{4}-\d{2}-\d{2}$')
TIME_REGEX = re.compile(r'^\d{2}:\d{2}$')

ALLOWED_STATUSES = ('CANCELLED', 'COMPLETED', 'CONFIRMED', 'PENDING')   # sorted như bản cũ

NOT_OBJECT_MESSAGE = 'Request body must be a JSON object'
PAST_DATETIME_MESSAGE = ('Không thể đặt lịch hẹn vào thời điểm đã qua. '
                         'Vui lòng chọn ngày và giờ trong tương lai.')
PATCH_EMPTY_MESSAGE = 'At least one field (doctor_id, date, time, reason) must be provided.'
REQUIRED = Field(default=None, validate_default=True)   # thiếu field vẫn chạy validator

def fail(message: str, field: str | None = None):
    raise PydanticCustomError('value_error', message, {'field': field} if field else None)

# Hàm kiểm tra dùng chung
def _check_email(value: Any) -> str:
    if not value:
        fail('Email is required.')
    if not isinstance(value, str) or not EMAIL_REGEX.match(value.strip()):
        fail('Invalid email format.')
    return value.strip().lower()


def _check_new_password(value: Any) -> str:
    if not value:
        fail('Password is required.')
    if not isinstance(value, str) or len(value) < 6:
        fail('Password must be at least 6 characters long.')
    return value


def _check_positive_int(value: Any, label: str) -> int:
    """int(value) như bản cũ: chấp nhận 3, '3', 3.0; từ chối 'abc', [], 0, -1."""
    if isinstance(value, bool):
        value = int(value)
    try:
        number = int(value)
    except (TypeError, ValueError):
        fail(f'{label} must be an integer.')
    if number <= 0:
        fail(f'{label} must be a positive integer.')
    return number


def _check_date_format(value: str) -> str:
    try:
        datetime.strptime(value, '%Y-%m-%d')
    except ValueError:
        fail('Invalid calendar date.')
    return value


def _check_time_format(value: str) -> str:
    try:
        hour, minute = (int(part) for part in value.split(':'))
    except ValueError:
        fail('Invalid time format.')
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        fail('Invalid time range.')
    return value


def _check_not_past(date_str: str, time_str: str) -> None:
    appt_dt = datetime.strptime(f'{date_str} {time_str}', '%Y-%m-%d %H:%M').replace(tzinfo=VN_TZ)
    if appt_dt <= datetime.now(VN_TZ):
        fail(PAST_DATETIME_MESSAGE, field='datetime')


def _check_optional_text(value: Any, label: str) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        fail(f'{label} must be a string.')
    return value


class RequestBody(BaseModel):
    """Body phải là JSON object; field lạ bị bỏ qua (giống bản Flask)."""
    model_config = ConfigDict(extra='ignore')

    @model_validator(mode='before')
    @classmethod
    def _must_be_object(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            fail(NOT_OBJECT_MESSAGE, field='body')
        return data


# ---------------------------------------------------------------------------
# Tài khoản
# ---------------------------------------------------------------------------
class RegisterIn(RequestBody):
    full_name: str = REQUIRED
    email: str = REQUIRED
    password: str = REQUIRED

    @field_validator('full_name', mode='before')
    @classmethod
    def _full_name(cls, v: Any) -> str:
        if not v or not isinstance(v, str) or not v.strip():
            fail('Full name is required.')
        return v.strip()

    @field_validator('email', mode='before')
    @classmethod
    def _email(cls, v: Any) -> str:
        return _check_email(v)

    @field_validator('password', mode='before')
    @classmethod
    def _password(cls, v: Any) -> str:
        return _check_new_password(v)


class LoginIn(RequestBody):
    email: str = REQUIRED
    password: str = REQUIRED

    @field_validator('email', mode='before')
    @classmethod
    def _email(cls, v: Any) -> str:
        return _check_email(v)

    @field_validator('password', mode='before')
    @classmethod
    def _password(cls, v: Any) -> str:
        if not v:
            fail('Password is required.')
        if not isinstance(v, str):
            fail('Password must be a string.')
        return v


# ---------------------------------------------------------------------------
# Lịch hẹn
# ---------------------------------------------------------------------------
class BookIn(RequestBody):
    """POST /api/appointments"""
    doctor_id: int = REQUIRED
    date: str = REQUIRED
    time: str = REQUIRED
    reason: str = ''

    @field_validator('doctor_id', mode='before')
    @classmethod
    def _doctor_id(cls, v: Any) -> int:
        if v is None:
            fail('Doctor ID is required.')
        return _check_positive_int(v, 'Doctor ID')

    @field_validator('date', mode='before')
    @classmethod
    def _date(cls, v: Any) -> str:
        if not v or not isinstance(v, str):
            fail('Appointment date is required.')
        if not DATE_REGEX.match(v):
            fail('Date must be in format YYYY-MM-DD.')
        return _check_date_format(v)

    @field_validator('time', mode='before')
    @classmethod
    def _time(cls, v: Any, info: ValidationInfo) -> str:
        if not v or not isinstance(v, str):
            fail('Appointment time is required.')
        if not TIME_REGEX.match(v):
            fail('Time must be in format HH:MM.')
        _check_time_format(v)
        if 'date' in info.data:          # chỉ khi date hợp lệ (field trước đã qua)
            _check_not_past(info.data['date'], v)
        return v

    @field_validator('reason', mode='before')
    @classmethod
    def _reason(cls, v: Any) -> str:
        return (_check_optional_text(v, 'Reason') or '').strip()


class AppointmentPatchIn(RequestBody):
    """PATCH /api/appointments/{id} – field nào không gửi thì giữ giá trị cũ (None)."""
    doctor_id: int | None = None
    date: str | None = None
    time: str | None = None
    reason: str | None = None

    @model_validator(mode='before')
    @classmethod
    def _at_least_one_field(cls, data: Any) -> Any:
        if isinstance(data, dict) and not any(k in data for k in ('doctor_id', 'date', 'time', 'reason')):
            fail(PATCH_EMPTY_MESSAGE, field='body')
        return data

    @field_validator('doctor_id', mode='before')
    @classmethod
    def _doctor_id(cls, v: Any) -> int | None:
        return None if v is None else _check_positive_int(v, 'Doctor ID')

    @field_validator('date', mode='before')
    @classmethod
    def _date(cls, v: Any) -> str | None:
        if v is None:
            return None
        if not isinstance(v, str) or not DATE_REGEX.match(v):
            fail('Date must be in format YYYY-MM-DD.')
        return _check_date_format(v)

    @field_validator('time', mode='before')
    @classmethod
    def _time(cls, v: Any, info: ValidationInfo) -> str | None:
        if v is None:
            return None
        if not isinstance(v, str) or not TIME_REGEX.match(v):
            fail('Time must be in format HH:MM.')
        _check_time_format(v)
        if info.data.get('date'):        # chỉ kiểm tra quá khứ khi gửi cả date lẫn time
            _check_not_past(info.data['date'], v)
        return v

    @field_validator('reason', mode='before')
    @classmethod
    def _reason(cls, v: Any) -> str | None:
        return _check_optional_text(v, 'Reason')


class StatusUpdateIn(RequestBody):
    """PUT /api/doctor/appointments/{id}"""
    status: str = REQUIRED
    diagnosis: str | None = None
    prescription: str | None = None

    @field_validator('status', mode='before')
    @classmethod
    def _status(cls, v: Any) -> str:
        if not v:
            fail('Status is required.')
        if not isinstance(v, str) or v.upper() not in ALLOWED_STATUSES:
            fail(f"Status must be one of: {', '.join(ALLOWED_STATUSES)}.")
        return v.upper()

    @field_validator('diagnosis', 'prescription', mode='before')
    @classmethod
    def _notes(cls, v: Any, info: ValidationInfo) -> str | None:
        return _check_optional_text(v, info.field_name.capitalize())

# Quản trị
class DoctorCreateIn(RequestBody):
    """POST /api/admin/doctors"""
    full_name: str = REQUIRED
    email: str = REQUIRED
    password: str = REQUIRED
    specialty_id: int = REQUIRED
    phone: str = ''
    experience: int = 0
    description: str = ''

    @field_validator('full_name', mode='before')
    @classmethod
    def _full_name(cls, v: Any) -> str:
        if not v or not isinstance(v, str) or not v.strip():
            fail("Doctor's full name is required.")
        return v.strip()

    @field_validator('email', mode='before')
    @classmethod
    def _email(cls, v: Any) -> str:
        return _check_email(v)

    @field_validator('password', mode='before')
    @classmethod
    def _password(cls, v: Any) -> str:
        return _check_new_password(v)

    @field_validator('specialty_id', mode='before')
    @classmethod
    def _specialty_id(cls, v: Any) -> int:
        if v is None:
            fail('Specialty ID is required.')
        return _check_positive_int(v, 'Specialty ID')

    @field_validator('experience', mode='before')
    @classmethod
    def _experience(cls, v: Any) -> int:
        if v is None:
            return 0
        if isinstance(v, bool):
            v = int(v)
        try:
            years = int(v)
        except (TypeError, ValueError):
            fail('Experience must be an integer.')
        if years < 0:
            fail('Experience must be non-negative.')
        return years

    @field_validator('phone', 'description', mode='before')
    @classmethod
    def _optional_text(cls, v: Any) -> str:
        return str(v or '').strip()
