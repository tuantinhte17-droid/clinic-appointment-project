import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.errors import ApiError, register_error_handlers, validation_details
from app.schemas.requests import (AppointmentPatchIn, BookIn, DoctorCreateIn, LoginIn, RegisterIn,
                                  StatusUpdateIn)

FUTURE_DATE, PAST_DATE = '2031-05-20', '2020-01-01'
PAST_MSG = 'Không thể đặt lịch hẹn vào thời điểm đã qua. Vui lòng chọn ngày và giờ trong tương lai.'
ALL_SCHEMAS = [RegisterIn, LoginIn, BookIn, AppointmentPatchIn, StatusUpdateIn, DoctorCreateIn]
DOCTOR = {'full_name': 'BS. Test', 'email': 'bs@clinic.com', 'password': '123456', 'specialty_id': 1}


def new_errors(schema, payload) -> dict:
    try:
        schema.model_validate(payload)
        return {}
    except ValidationError as exc:
        return validation_details(exc.errors())


def book(**kw):
    return {'doctor_id': 1, 'date': FUTURE_DATE, 'time': '23:59', 'reason': 'Đau răng', **kw}


def register(**kw):
    return {k: v for k, v in {'full_name': 'An', 'email': 'a@b.c', 'password': '123456', **kw}.items()
            if v is not None}

ERROR_CASES = [
    (RegisterIn, register(full_name=None), {'full_name': 'Full name is required.'}),
    (RegisterIn, register(email=None), {'email': 'Email is required.'}),
    (RegisterIn, register(email='   '), {'email': 'Invalid email format.'}),
    (RegisterIn, register(password=None), {'password': 'Password is required.'}),
    (RegisterIn, register(password='12345'), {'password': 'Password must be at least 6 characters long.'}),

    (LoginIn, {'email': None, 'password': 'x'}, {'email': 'Email is required.'}),
    (LoginIn, {'email': '   ', 'password': 'x'}, {'email': 'Invalid email format.'}),
    (LoginIn, {'email': 'a@b.c', 'password': None}, {'password': 'Password is required.'}),

    (BookIn, book(doctor_id=None), {'doctor_id': 'Doctor ID is required.'}),
    (BookIn, book(doctor_id=0), {'doctor_id': 'Doctor ID must be a positive integer.'}),
    (BookIn, book(doctor_id='abc'), {'doctor_id': 'Doctor ID must be an integer.'}),
    (BookIn, book(date=None), {'date': 'Appointment date is required.'}),
    (BookIn, book(date='2031-02-30'), {'date': 'Invalid calendar date.'}),
    (BookIn, book(date='2031/05/20'), {'date': 'Date must be in format YYYY-MM-DD.'}),
    (BookIn, book(time=None), {'time': 'Appointment time is required.'}),
    (BookIn, book(time='9:00'), {'time': 'Time must be in format HH:MM.'}),
    (BookIn, book(time='09:60'), {'time': 'Invalid time range.'}),
    (BookIn, book(date=PAST_DATE), {'datetime': PAST_MSG}),

    (AppointmentPatchIn, {}, {'body': 'At least one field (doctor_id, date, time, reason) must be provided.'}),
    (AppointmentPatchIn, {'time': ''}, {'time': 'Time must be in format HH:MM.'}),
    (AppointmentPatchIn, {'time': '09:60'}, {'time': 'Invalid time range.'}),
    (AppointmentPatchIn, {'date': ''}, {'date': 'Date must be in format YYYY-MM-DD.'}),
    (AppointmentPatchIn, {'date': '2031-02-30'}, {'date': 'Invalid calendar date.'}),
    (AppointmentPatchIn, {'date': PAST_DATE, 'time': '23:59'}, {'datetime': PAST_MSG}),
    (AppointmentPatchIn, {'doctor_id': 0}, {'doctor_id': 'Doctor ID must be a positive integer.'}),
    (AppointmentPatchIn, {'doctor_id': 'abc'}, {'doctor_id': 'Doctor ID must be an integer.'}),

    (StatusUpdateIn, {}, {'status': 'Status is required.'}),
    (StatusUpdateIn, {'status': 'DONE'},
     {'status': 'Status must be one of: CANCELLED, COMPLETED, CONFIRMED, PENDING.'}),

    (DoctorCreateIn, {**DOCTOR, 'full_name': None}, {'full_name': "Doctor's full name is required."}),
    (DoctorCreateIn, {**DOCTOR, 'email': None}, {'email': 'Email is required.'}),
    (DoctorCreateIn, {**DOCTOR, 'email': '   '}, {'email': 'Invalid email format.'}),
    (DoctorCreateIn, {**DOCTOR, 'password': None}, {'password': 'Password is required.'}),
    (DoctorCreateIn, {**DOCTOR, 'password': '12345'}, {'password': 'Password must be at least 6 characters long.'}),
    (DoctorCreateIn, {**DOCTOR, 'specialty_id': None}, {'specialty_id': 'Specialty ID is required.'}),
    (DoctorCreateIn, {**DOCTOR, 'specialty_id': 0}, {'specialty_id': 'Specialty ID must be a positive integer.'}),
    (DoctorCreateIn, {**DOCTOR, 'specialty_id': 'abc'}, {'specialty_id': 'Specialty ID must be an integer.'}),
    (DoctorCreateIn, {**DOCTOR, 'experience': -1}, {'experience': 'Experience must be non-negative.'}),
    (DoctorCreateIn, {**DOCTOR, 'experience': 'abc'}, {'experience': 'Experience must be an integer.'}),
]


@pytest.mark.parametrize('schema, payload, expected', ERROR_CASES)
def test_error_messages_match_flask(schema, payload, expected):
    assert new_errors(schema, payload) == expected


@pytest.mark.parametrize('schema, payload', [
    (RegisterIn, register()), (LoginIn, {'email': 'a@b.c', 'password': 'x'}), (BookIn, book()),
    (AppointmentPatchIn, {'reason': 'x'}), (StatusUpdateIn, {'status': 'confirmed'}), (DoctorCreateIn, DOCTOR),
])
def test_valid_payloads_pass(schema, payload):
    assert new_errors(schema, payload) == {}


@pytest.mark.parametrize('schema', ALL_SCHEMAS)
@pytest.mark.parametrize('body', [[], [1, 2], 'abc', 123, True])
def test_body_must_be_object_everywhere(schema, body):
    assert new_errors(schema, body) == {'body': 'Request body must be a JSON object'}


def test_past_datetime_message_and_key():
    errs = new_errors(BookIn, {'doctor_id': 1, 'date': PAST_DATE, 'time': '09:00'})
    assert errs == {'datetime': 'Không thể đặt lịch hẹn vào thời điểm đã qua. '
                                'Vui lòng chọn ngày và giờ trong tương lai.'}


def test_values_are_normalized_for_routes():
    reg = RegisterIn.model_validate({'full_name': '  An  ', 'email': ' AN@Mail.COM ', 'password': '123456'})
    assert (reg.full_name, reg.email) == ('An', 'an@mail.com')

    book = BookIn.model_validate({'doctor_id': '3', 'date': FUTURE_DATE, 'time': '09:00', 'reason': ' đau '})
    assert (book.doctor_id, book.reason) == (3, 'đau')
    assert BookIn.model_validate({'doctor_id': 1, 'date': FUTURE_DATE, 'time': '09:00'}).reason == ''

    assert StatusUpdateIn.model_validate({'status': 'completed'}).status == 'COMPLETED'

    doc = DoctorCreateIn.model_validate({'full_name': 'BS', 'email': 'b@c.vn', 'password': '123456',
                                         'specialty_id': '2', 'phone': 901234567, 'experience': None})
    assert (doc.specialty_id, doc.phone, doc.experience, doc.description) == (2, '901234567', 0, '')


def test_patch_tracks_which_fields_were_sent():
    patch = AppointmentPatchIn.model_validate({'time': '10:30', 'extra': 'ignored'})
    assert patch.model_fields_set == {'time'}
    assert patch.date is None and patch.doctor_id is None


def test_new_type_checks_that_used_to_crash_routes():
    """Bản Flask: reason/diagnosis không phải chuỗi -> route gọi .strip() -> 500. Giờ trả 422."""
    assert new_errors(BookIn, {'doctor_id': 1, 'date': FUTURE_DATE, 'time': '09:00', 'reason': 5}) == \
        {'reason': 'Reason must be a string.'}
    assert new_errors(AppointmentPatchIn, {'reason': ['x']}) == {'reason': 'Reason must be a string.'}
    assert new_errors(StatusUpdateIn, {'status': 'COMPLETED', 'diagnosis': 1}) == \
        {'diagnosis': 'Diagnosis must be a string.'}
    assert new_errors(LoginIn, {'email': 'a@b.vn', 'password': 123}) == \
        {'password': 'Password must be a string.'}


# ----------------------------- HTTP / errors.py -----------------------------

@pytest.fixture(scope='module')
def client():
    app = FastAPI()
    register_error_handlers(app)

    @app.post('/api/register', status_code=201)
    def register(body: RegisterIn):
        if body.email == 'taken@clinic.com':
            raise ApiError('email_exists', 'This email address is already registered.', 409)
        return {'email': body.email}

    @app.get('/api/boom')
    def boom():
        raise RuntimeError('secret internal detail')

    return TestClient(app, raise_server_exceptions=False)


def _error(res):
    body = res.json()
    assert set(body) == {'error'} and set(body['error']) == {'code', 'message', 'details'}
    return body['error']


def test_http_success(client):
    res = client.post('/api/register', json={'full_name': 'An', 'email': 'An@x.vn', 'password': '123456'})
    assert res.status_code == 201 and res.json() == {'email': 'an@x.vn'}


@pytest.mark.parametrize('kwargs', [
    {'content': '{"full_name": ', 'headers': {'Content-Type': 'application/json'}},   # JSON hỏng
    {'content': '', 'headers': {'Content-Type': 'application/json'}},                 # body rỗng
    {},                                                                               # không gửi body
])
def test_http_bad_json_is_400(client, kwargs):
    res = client.post('/api/register', **kwargs)
    assert res.status_code == 400
    assert _error(res) == {'code': 'bad_request', 'message': 'Malformed request body or invalid JSON.',
                           'details': {}}


def test_http_validation_is_422(client):
    res = client.post('/api/register', json={'email': 'abc', 'password': '1'})
    assert res.status_code == 422
    err = _error(res)
    assert err['code'] == 'validation_failed' and err['message'] == 'The request body is invalid.'
    assert err['details'] == {'full_name': 'Full name is required.', 'email': 'Invalid email format.',
                              'password': 'Password must be at least 6 characters long.'}


def test_http_non_object_body_is_422(client):
    res = client.post('/api/register', json=[1, 2])
    assert res.status_code == 422
    assert _error(res)['details'] == {'body': 'Request body must be a JSON object'}


def test_http_api_error(client):
    res = client.post('/api/register', json={'full_name': 'A', 'email': 'taken@clinic.com', 'password': '123456'})
    assert res.status_code == 409 and _error(res)['code'] == 'email_exists'


def test_http_404_and_405(client):
    res = client.get('/api/khong-ton-tai')
    assert res.status_code == 404 and _error(res)['code'] == 'not_found'
    res = client.get('/api/register')
    assert res.status_code == 405 and _error(res)['code'] == 'method_not_allowed'


def test_http_500_hides_details(client):
    res = client.get('/api/boom')
    assert res.status_code == 500
    err = _error(res)
    assert err['code'] == 'internal_server_error' and 'secret' not in err['message']
