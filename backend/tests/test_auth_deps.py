import datetime
import re

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.deps import AdminUser, CurrentUserDep, DoctorUser, PatientUser, require_role
from app.core import security
from app.core.security import decode_token, generate_token, hash_password, verify_password
from app.core.config import PROJECT_DIR, get_settings
from app.core.errors import register_error_handlers

SECRET = 'test-secret-key-for-pytest-super-secure-and-long-enough-for-hs512-keys'


@pytest.fixture(autouse=True)
def settings_env(monkeypatch):
    monkeypatch.setenv('DATABASE_URL', 'postgresql://u:p@localhost:5432/unused')
    monkeypatch.setenv('JWT_SECRET_KEY', SECRET)
    monkeypatch.delenv('JWT_EXPIRE_HOURS', raising=False)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def seed_hash(email: str) -> str:
    sql = (PROJECT_DIR / 'database' / 'seed_pg.sql').read_text(encoding='utf-8')
    return re.search(rf"'{re.escape(email)}', '([^']+)'", sql).group(1)

def raw_token(payload: dict, secret: str = SECRET, algorithm: str = 'HS256') -> str:
    return jwt.encode(payload, secret, algorithm=algorithm)

def now():
    return datetime.datetime.now(datetime.timezone.utc)


# ----------------------------- Mật khẩu -----------------------------
def test_existing_seed_hashes_still_verify():
    """Tài khoản đã có trong DB (hash werkzeug 'scrypt:') vẫn đăng nhập được."""
    assert verify_password(seed_hash('admin@clinic.com'), 'Admin@123')
    assert verify_password(seed_hash('doctor.an@clinic.com'), 'Doctor@123')
    assert verify_password(seed_hash('patient.hung@gmail.com'), 'Patient@123')
    assert not verify_password(seed_hash('admin@clinic.com'), 'admin@123')


def test_hash_roundtrip_and_bad_inputs():
    h = hash_password('MatKhau@1')
    assert h != 'MatKhau@1' and verify_password(h, 'MatKhau@1')
    assert not verify_password(h, 'sai')
    for stored, pwd in [(None, 'x'), ('', 'x'), (h, ''), (h, None), (h, 123456), ('not-a-hash', 'x'),
                        ('scrypt:broken', 'x')]:
        assert verify_password(stored, pwd) is False


# ----------------------------- JWT -----------------------------
def test_token_roundtrip_and_default_lifetime():
    payload = decode_token(generate_token(8, 'PATIENT'))
    assert payload['user_id'] == 8 and payload['role'] == 'PATIENT'
    lifetime = payload['exp'] - payload['iat']
    assert lifetime == 24 * 3600


def test_token_lifetime_from_settings(monkeypatch):
    monkeypatch.setenv('JWT_EXPIRE_HOURS', '2')
    get_settings.cache_clear()
    payload = decode_token(generate_token(1, 'ADMIN'))
    assert payload['exp'] - payload['iat'] == 2 * 3600


@pytest.mark.parametrize('token', [
    None, '', 'abc', 'a.b.c',
    raw_token({'user_id': 1, 'role': 'ADMIN', 'iat': now(), 'exp': now() - datetime.timedelta(seconds=1)}),
    raw_token({'user_id': 1, 'role': 'ADMIN', 'iat': now(), 'exp': now() + datetime.timedelta(hours=1)},
              secret='other-secret-other-secret-other-secret'),
    raw_token({'user_id': 1, 'role': 'ADMIN', 'iat': now()}),                       # thiếu exp
    raw_token({'user_id': 1, 'role': 'ADMIN', 'exp': now() + datetime.timedelta(hours=1)}),  # thiếu iat
    raw_token({'user_id': '1', 'role': 'ADMIN', 'iat': now(), 'exp': now() + datetime.timedelta(hours=1)}),
    raw_token({'user_id': True, 'role': 'ADMIN', 'iat': now(), 'exp': now() + datetime.timedelta(hours=1)}),
    raw_token({'user_id': 1, 'role': 'ROOT', 'iat': now(), 'exp': now() + datetime.timedelta(hours=1)}),
    raw_token({'user_id': 1, 'role': 'ADMIN', 'iat': now(), 'exp': now() + datetime.timedelta(hours=1)},
              secret=SECRET, algorithm='HS512'),                                    # sai thuật toán
    jwt.encode({'user_id': 1, 'role': 'ADMIN'}, None, algorithm='none'),           # alg=none
], ids=['none', 'empty', 'garbage', 'dots', 'expired', 'wrong-secret', 'no-exp', 'no-iat',
        'str-id', 'bool-id', 'bad-role', 'hs512', 'alg-none'])
def test_invalid_tokens_rejected(token):
    assert decode_token(token) is None


def test_tampered_token_rejected():
    header, payload, sig = generate_token(8, 'PATIENT').split('.')
    admin = generate_token(8, 'ADMIN').split('.')[1]
    assert decode_token(f'{header}.{admin}.{sig}') is None   # đổi role nhưng giữ chữ ký cũ


def test_require_role_rejects_unknown_roles():
    with pytest.raises(ValueError):
        require_role('SUPERADMIN')
    with pytest.raises(ValueError):
        require_role()


# ----------------------------- HTTP (dependency) -----------------------------
@pytest.fixture
def client():
    app = FastAPI()
    register_error_handlers(app)

    @app.get('/me')
    def me(user: CurrentUserDep):
        return {'user_id': user.user_id, 'role': user.role}

    @app.get('/patient')
    def patient_only(user: PatientUser):
        return {'ok': user.role}

    @app.get('/doctor')
    def doctor_only(user: DoctorUser):
        return {'ok': user.role}

    @app.get('/admin')
    def admin_only(user: AdminUser):
        return {'ok': user.role}

    @app.get('/staff')
    def staff(user=Depends(require_role('DOCTOR', 'ADMIN'))):
        return {'ok': user.role}

    return TestClient(app)


def bearer(user_id=8, role='PATIENT'):
    return {'Authorization': f'Bearer {generate_token(user_id, role)}'}


def assert_error(res, status, code, message):
    assert res.status_code == status
    assert res.json() == {'error': {'code': code, 'message': message, 'details': {}}}


def test_valid_token(client):
    res = client.get('/me', headers=bearer(2, 'DOCTOR'))
    assert res.status_code == 200 and res.json() == {'user_id': 2, 'role': 'DOCTOR'}


def test_bearer_keyword_case_insensitive(client):
    token = generate_token(1, 'ADMIN')
    assert client.get('/me', headers={'Authorization': f'bearer {token}'}).status_code == 200
    assert client.get('/me', headers={'Authorization': f'  BEARER   {token} '}).status_code == 200


def test_missing_header_is_401(client):
    assert_error(client.get('/me'), 401, 'unauthorized', 'Authentication token is required.')
    assert_error(client.get('/me', headers={'Authorization': ''}), 401, 'unauthorized',
                 'Authentication token is required.')


@pytest.mark.parametrize('header', ['Token abc', 'Bearer', 'Bearer a b', 'Basic dXNlcjpwYXNz', 'abc'])
def test_bad_header_format_is_401(client, header):
    assert_error(client.get('/me', headers={'Authorization': header}), 401, 'unauthorized',
                 'Authorization header must be in format: Bearer <token>')


def test_invalid_or_expired_token_is_401(client):
    expired = raw_token({'user_id': 8, 'role': 'PATIENT', 'iat': now(),
                         'exp': now() - datetime.timedelta(minutes=1)})
    for token in ['abc', expired]:
        assert_error(client.get('/me', headers={'Authorization': f'Bearer {token}'}), 401, 'unauthorized',
                     'Invalid or expired authentication token.')


def test_role_checks(client):
    assert client.get('/patient', headers=bearer(8, 'PATIENT')).json() == {'ok': 'PATIENT'}
    assert client.get('/doctor', headers=bearer(2, 'DOCTOR')).json() == {'ok': 'DOCTOR'}
    assert client.get('/admin', headers=bearer(1, 'ADMIN')).json() == {'ok': 'ADMIN'}
    assert_error(client.get('/admin', headers=bearer(8, 'PATIENT')), 403, 'forbidden',
                 'Access forbidden. Required role: ADMIN.')
    assert_error(client.get('/patient', headers=bearer(2, 'DOCTOR')), 403, 'forbidden',
                 'Access forbidden. Required role: PATIENT.')


def test_multi_role(client):
    assert client.get('/staff', headers=bearer(2, 'DOCTOR')).status_code == 200
    assert client.get('/staff', headers=bearer(1, 'ADMIN')).status_code == 200
    assert_error(client.get('/staff', headers=bearer(8, 'PATIENT')), 403, 'forbidden',
                 'Access forbidden. Required role: DOCTOR, ADMIN.')


def test_role_check_runs_after_auth(client):
    """Không có token vào route ADMIN -> 401 (chưa đăng nhập), không phải 403."""
    assert client.get('/admin').status_code == 401


def test_openapi_has_bearer_scheme(client):
    spec = client.get('/openapi.json').json()
    schemes = spec['components']['securitySchemes']
    assert any(s.get('scheme', '').lower() == 'bearer' for s in schemes.values())
    assert spec['paths']['/admin']['get'].get('security')


def test_secret_comes_from_settings(monkeypatch):
    token = generate_token(1, 'ADMIN')
    monkeypatch.setenv('JWT_SECRET_KEY', 'rotated-secret-rotated-secret-rotated')
    get_settings.cache_clear()
    assert decode_token(token) is None               # đổi secret -> token cũ mất hiệu lực
    assert security.get_jwt_secret() == 'rotated-secret-rotated-secret-rotated'
