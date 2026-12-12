"""Giai đoạn 0: kiểm tra app/core/config.py (không cần DB / Redis)."""
import pytest
from pydantic import ValidationError

from app.core.config import Settings, get_settings

REQUIRED = {'DATABASE_URL': 'postgresql://u:p@localhost:5432/db', 'JWT_SECRET_KEY': 'x' * 32}


@pytest.fixture
def clean_env(monkeypatch):
    """Xoá các biến liên quan để test không phụ thuộc máy đang chạy."""
    for key in ('DATABASE_URL', 'JWT_SECRET_KEY', 'SECRET_KEY', 'REDIS_URL',
                'CORS_ORIGINS', 'FRONTEND_URL', 'PORT', 'DEBUG'):
        monkeypatch.delenv(key, raising=False)
    return monkeypatch


def make(**env):
    # _env_file=None: bỏ qua file .env thật trên máy
    return Settings(_env_file=None, **env)


def test_missing_required_vars_fail_fast(clean_env):
    with pytest.raises(ValidationError) as exc:
        make()
    missing = {err['loc'][0] for err in exc.value.errors()}
    assert {'DATABASE_URL', 'JWT_SECRET_KEY'} <= missing


@pytest.mark.parametrize('field', ['DATABASE_URL', 'JWT_SECRET_KEY'])
def test_blank_required_var_rejected(clean_env, field):
    with pytest.raises(ValidationError):
        make(**{**REQUIRED, field: '   '})


def test_defaults(clean_env):
    s = make(**REQUIRED)
    assert s.REDIS_URL == 'redis://localhost:6379/0'
    assert s.cors_origins == ['http://localhost:5173', 'http://127.0.0.1:5173']
    assert s.frontend_url == 'http://localhost:5173'
    assert s.PORT == 5005 and s.DEBUG is False
    assert s.JWT_EXPIRE_HOURS == 24


def test_reads_from_environment(clean_env):
    clean_env.setenv('DATABASE_URL', REQUIRED['DATABASE_URL'])
    clean_env.setenv('JWT_SECRET_KEY', REQUIRED['JWT_SECRET_KEY'])
    clean_env.setenv('PORT', '8000')
    clean_env.setenv('DEBUG', 'true')
    s = make()
    assert s.PORT == 8000 and s.DEBUG is True


def test_postgres_scheme_normalized(clean_env):
    s = make(**{**REQUIRED, 'DATABASE_URL': 'postgres://u:p@host/db'})
    assert s.DATABASE_URL == 'postgresql://u:p@host/db'


def test_cors_origins_parsing(clean_env):
    s = make(**REQUIRED, CORS_ORIGINS=' https://a.vercel.app/ , ,http://localhost:5173 ')
    assert s.cors_origins == ['https://a.vercel.app', 'http://localhost:5173']
    assert s.frontend_url == 'https://a.vercel.app'


def test_frontend_url_overrides_cors(clean_env):
    s = make(**REQUIRED, FRONTEND_URL='https://clinic.example.com/')
    assert s.frontend_url == 'https://clinic.example.com'


def test_unknown_env_keys_ignored(clean_env, tmp_path):
    env = tmp_path / '.env'
    env.write_text(
        'DATABASE_URL=postgresql://u:p@h/db\nJWT_SECRET_KEY=abc\n'
        'VITE_API_URL=/api\nPOSTGRES_PASSWORD =secret\n', encoding='utf-8')
    s = Settings(_env_file=env)
    assert s.JWT_SECRET_KEY == 'abc'


def test_get_settings_is_cached(clean_env):
    clean_env.setenv('DATABASE_URL', REQUIRED['DATABASE_URL'])
    clean_env.setenv('JWT_SECRET_KEY', REQUIRED['JWT_SECRET_KEY'])
    get_settings.cache_clear()
    try:
        assert get_settings() is get_settings()
    finally:
        get_settings.cache_clear()
