import os
import sys
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from urllib.parse import urlparse
from app.database import init_db, seed_db, execute_db, init_pool, close_pool, db_session

RESET_SQL = ("TRUNCATE payment_transactions, payment_orders, appointments, doctors, users, specialties "
             "RESTART IDENTITY CASCADE")


# ---------------------------------------------------------------------------
# Fixture cho tầng database (FastAPI migration) – CHỈ chạy trên DB test riêng.
# Đặt biến môi trường TEST_DATABASE_URL, ví dụ:
#   TEST_DATABASE_URL=postgresql://postgres:<pass>@localhost:5432/clinic_test
# Không có biến này -> các test dùng DB được bỏ qua (không bao giờ đụng vào DATABASE_URL thật).
# ---------------------------------------------------------------------------
@pytest.fixture(scope='session')
def test_db_url():
    url = os.environ.get('TEST_DATABASE_URL')
    if not url:
        pytest.skip('TEST_DATABASE_URL chưa được đặt -> bỏ qua test cần PostgreSQL')
    return url


@pytest.fixture(scope='session')
def db_pool(test_db_url):
    init_db(test_db_url)
    pool = init_pool(test_db_url)
    yield pool
    close_pool()


@pytest.fixture
def db(db_pool, test_db_url):
    """Connection tới DB test đã reset về dữ liệu seed sạch."""
    with db_session() as conn:
        execute_db(conn, RESET_SQL)
        seed_db(test_db_url)
        yield conn


# ---------------------------------------------------------------------------
# Fixture Flask cũ – sẽ được viết lại ở Giai đoạn 7 (TestClient của FastAPI).
# ---------------------------------------------------------------------------
def _is_dedicated_test_db(db_url):
    """Chỉ reset dữ liệu khi chắc chắn là DB test (tránh xoá nhầm DB dev/production)."""
    if os.environ.get('TEST_DATABASE_URL'):
        return True
    db_name = urlparse(db_url or '').path.lstrip('/')
    return 'test' in db_name.lower()


@pytest.fixture
def app():
    from app import create_app  # noqa: F401  (Flask – không còn tồn tại cho tới Giai đoạn 4)
    test_db_url = os.environ.get('TEST_DATABASE_URL') or os.environ.get('DATABASE_URL')

    app = create_app({
        'TESTING': True,
        'DATABASE_URL': test_db_url,
        'JWT_SECRET_KEY': 'test-secret-key-for-pytest-super-secure-32-chars-long'
    })

    with app.app_context():
        init_db()
        if _is_dedicated_test_db(test_db_url):
            # Reset để mỗi test chạy trên dữ liệu seed sạch (test lặp lại không bị 409)
            execute_db(
                "TRUNCATE payment_transactions, payment_orders, appointments, doctors, users, specialties "
                "RESTART IDENTITY CASCADE"
            )
        seed_db()

    yield app

@pytest.fixture
def client(app):
    return app.test_client()

@pytest.fixture
def runner(app):
    return app.test_cli_runner()

def login_as(client, email, password):
    res = client.post('/api/login', json={'email': email, 'password': password})
    assert res.status_code == 200
    data = res.get_json()
    return data['token']

@pytest.fixture
def patient_token(client):
    return login_as(client, 'patient.hung@gmail.com', 'Patient@123')

@pytest.fixture
def patient2_token(client):
    return login_as(client, 'patient.lan@gmail.com', 'Patient@123')

@pytest.fixture
def doctor_token(client):
    return login_as(client, 'doctor.an@clinic.com', 'Doctor@123')

@pytest.fixture
def doctor2_token(client):
    return login_as(client, 'doctor.mai@clinic.com', 'Doctor@123')

@pytest.fixture
def admin_token(client):
    return login_as(client, 'admin@clinic.com', 'Admin@123')
