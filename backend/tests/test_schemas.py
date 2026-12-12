"""
Giai đoạn 2: app/schemas.py + app/errors.py.

1. Parity: chạy CÙNG một input qua validation.py (bản Flask) và schema Pydantic mới,
   `details` phải giống hệt (key + câu thông báo).
2. HTTP: format lỗi 400 / 404 / 405 / 409 / 422 / 500 qua TestClient của FastAPI.
"""
import itertools

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

import legacy_validation as old
from app.core.errors import ApiError, register_error_handlers, validation_details
from app.schemas.requests import (AppointmentPatchIn, BookIn, DoctorCreateIn, LoginIn, RegisterIn,
                         StatusUpdateIn)

FUTURE_DATE, PAST_DATE = '2031-05-20', '2020-01-01'


def new_errors(schema, payload) -> dict:
    try:
        schema.model_validate(payload)
        return {}
    except ValidationError as exc:
        return validation_details(exc.errors())


def assert_parity(schema, old_fn, payloads):
    for payload in payloads:
        assert new_errors(schema, payload) == old_fn(payload), f'Lệch với bản cũ cho input: {payload!r}'


# Giá trị "khó" dùng chung để sinh tổ hợp
NOT_OBJECTS = [[], [1, 2], 'abc', 123, None, True]
EMAILS = [None, '', '   ', 'abc', 'a@b', 'a@b.c', ' User@Mail.COM ', 123, ['a@b.c']]
NAMES = [None, '', '   ', 'An', 42, ['An']]
NEW_PASSWORDS = [None, '', '12345', '123456', 123456, ['x' * 6]]
IDS = [None, 0, -1, 1, '3', 'abc', 2.7, '', [], True, False]
DATES = [None, '', '2031-02-30', '2031/05/20', '31-05-2031', FUTURE_DATE, PAST_DATE, 20310520]
TIMES = [None, '', '9:00', '09:60', '24:00', '23:59', '09:00', '0900', 900, 'ab:cd']


# ----------------------------- Parity -----------------------------

def test_body_must_be_object_everywhere():
    pairs = [(RegisterIn, old.validate_register), (LoginIn, old.validate_login),
             (BookIn, old.validate_appointment), (AppointmentPatchIn, old.validate_appointment_update),
             (StatusUpdateIn, old.validate_status_update), (DoctorCreateIn, old.validate_doctor_create)]
    for schema, fn in pairs:
        assert_parity(schema, fn, [x for x in NOT_OBJECTS if x is not None])


def test_register_parity():
    payloads = [{}] + [
        {k: v for k, v in (('full_name', n), ('email', e), ('password', p)) if v is not None}
        for n, e, p in itertools.product(NAMES, EMAILS, NEW_PASSWORDS)
    ]
    assert_parity(RegisterIn, old.validate_register, payloads)


def test_login_parity():
    payloads = [{}] + [
        {'email': e, 'password': p} for e, p in itertools.product(EMAILS, [None, '', 'x', 'secret123'])
    ]
    assert_parity(LoginIn, old.validate_login, payloads)


def test_book_parity():
    payloads = [{}] + [
        {'doctor_id': d, 'date': dt, 'time': t, 'reason': 'Đau răng'}
        for d, dt, t in itertools.product(IDS, DATES, TIMES)
    ]
    assert_parity(BookIn, old.validate_appointment, payloads)


def test_patch_parity():
    payloads = [{}, {'other': 1}, {'reason': 'x'}, {'reason': None}, {'doctor_id': None}] + [
        {k: v for k, v in (('doctor_id', d), ('date', dt), ('time', t)) if v != 'OMIT'}
        for d, dt, t in itertools.product(IDS + ['OMIT'], DATES + ['OMIT'], TIMES + ['OMIT'])
    ]
    assert_parity(AppointmentPatchIn, old.validate_appointment_update, payloads)


def test_status_parity():
    statuses = [None, '', 'confirmed', 'COMPLETED', 'Cancelled', 'pending', 'DONE', 1, ['PENDING']]
    assert_parity(StatusUpdateIn, old.validate_status_update, [{}] + [{'status': s} for s in statuses])


def test_doctor_create_parity():
    base = {'full_name': 'BS. Test', 'email': 'bs@clinic.com', 'password': '123456', 'specialty_id': 1}
    payloads = [{}, base] + \
        [{**base, 'full_name': n} for n in NAMES] + \
        [{**base, 'email': e} for e in EMAILS] + \
        [{**base, 'password': p} for p in NEW_PASSWORDS] + \
        [{**base, 'specialty_id': s} for s in IDS] + \
        [{**base, 'experience': x} for x in [None, 0, 5, '7', -1, 'abc', 2.5, []]] + \
        [{k: v for k, v in base.items() if k != 'specialty_id'}]
    assert_parity(DoctorCreateIn, old.validate_doctor_create, payloads)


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
