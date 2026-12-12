import os
import sys
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db.database import init_db, seed_db, execute_db, init_pool, close_pool, db_session

if os.environ.get('TEST_DATABASE_URL'):
    os.environ['DATABASE_URL'] = os.environ['TEST_DATABASE_URL']
os.environ.setdefault('JWT_SECRET_KEY', 'test-secret-key-for-pytest-super-secure-32-chars-long')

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
# Fixture HTTP (FastAPI TestClient) – dùng chung pool của DB test ở trên.
# ---------------------------------------------------------------------------
@pytest.fixture
def client(db):
    """App FastAPI trên DB test đã reset về seed sạch."""
    from fastapi.testclient import TestClient
    from app.main import create_app

    with TestClient(create_app(manage_pool=False)) as test_client:
        yield test_client


def login_as(client, email, password):
    res = client.post('/api/login', json={'email': email, 'password': password})
    assert res.status_code == 200
    data = res.json()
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
