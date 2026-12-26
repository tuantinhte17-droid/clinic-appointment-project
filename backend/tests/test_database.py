"""Giai đoạn 1: tầng database (app/db/database.py) + models (app/db/models.py) – không cần framework.
Cần TEST_DATABASE_URL (xem conftest.py); không có thì tự bỏ qua."""
import concurrent.futures

import pytest
from psycopg2 import errors as pg_errors

from app.db import database
from app.db.database import db_session, execute_db, get_db, query_db
from app.db.models import Appointment, Doctor, PaymentOrder, PaymentTransaction, Specialty, User

FUTURE = ('2031-03-10', '09:00')


# ----------------------------- query_db / execute_db -----------------------------

def test_query_db_returns_dicts_and_iso_dates(db):
    rows = query_db(db, "SELECT id, email, created_at FROM users ORDER BY id")
    assert len(rows) == 11
    assert isinstance(rows[0], dict) and rows[0]['email'] == 'admin@clinic.com'
    assert isinstance(rows[0]['created_at'], str) and 'T' in rows[0]['created_at']


def test_query_db_one(db):
    assert query_db(db, "SELECT id FROM users WHERE id = ?", (1,), one=True) == {'id': 1}
    assert query_db(db, "SELECT id FROM users WHERE id = ?", (99999,), one=True) is None


def test_execute_db_insert_returns_id(db):
    new_id, count = execute_db(db, "INSERT INTO specialties (name) VALUES (?)", ('Khoa Test',))
    assert count == 1 and new_id > 4
    assert Specialty.find_by_id(db, new_id)['name'] == 'Khoa Test'


def test_execute_db_on_conflict_do_nothing_returns_none(db):
    new_id, count = execute_db(
        db, "INSERT INTO specialties (name) VALUES (?) ON CONFLICT DO NOTHING RETURNING id", ('Mắt',))
    assert new_id is None and count == 0


def test_execute_db_commit_false_can_be_rolled_back(db):
    execute_db(db, "INSERT INTO specialties (name) VALUES (?)", ('Tạm',), commit=False)
    db.rollback()
    assert query_db(db, "SELECT id FROM specialties WHERE name = ?", ('Tạm',), one=True) is None


def test_connection_usable_after_sql_error(db):
    with pytest.raises(pg_errors.UndefinedTable):
        query_db(db, "SELECT * FROM bang_khong_ton_tai")
    # Không bị kẹt ở "current transaction is aborted"
    assert query_db(db, "SELECT 1 AS ok", one=True) == {'ok': 1}


# ----------------------------- pool / get_db -----------------------------

def test_get_db_rolls_back_uncommitted_work_and_returns_conn(db_pool):
    gen = get_db()
    conn = next(gen)
    execute_db(conn, "INSERT INTO specialties (name) VALUES (?)", ('Chưa commit',), commit=False)
    used_before = len(db_pool._used)
    with pytest.raises(StopIteration):
        next(gen)                                   # FastAPI làm bước này khi request kết thúc
    assert len(db_pool._used) == used_before - 1    # connection đã trả về pool
    with db_session() as other:
        assert query_db(other, "SELECT id FROM specialties WHERE name = ?", ('Chưa commit',), one=True) is None


def test_broken_connection_is_discarded(db_pool):
    with db_session() as conn:
        conn.close()                                # giả lập server ngắt kết nối
    with db_session() as conn2:                     # pool phải cấp connection còn sống
        assert query_db(conn2, "SELECT 1 AS ok", one=True) == {'ok': 1}


def test_pool_handles_concurrent_sessions(db):
    def work(i):
        with db_session() as conn:
            return query_db(conn, "SELECT ?::int AS n, pg_sleep(0.05)", (i,), one=True)['n']
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        assert sorted(ex.map(work, range(10))) == list(range(10))


def test_init_db_is_idempotent(db, test_db_url):
    database.init_db(test_db_url)                   # chạy lại schema trên DB đã có dữ liệu
    assert len(Doctor.get_all(db)) == 8


# ----------------------------- models -----------------------------

def test_user_lookup_normalizes_email(db):
    user = User.find_by_email(db, '  ADMIN@clinic.com ')
    assert user and user['role'] == 'ADMIN' and user['password_hash'].startswith('scrypt:')
    assert 'password_hash' not in User.find_by_id(db, user['id'])


def test_user_create_duplicate_email(db):
    User.create(db, 'A', 'dup@test.vn', 'h')
    with pytest.raises(pg_errors.UniqueViolation):
        User.create(db, 'B', ' DUP@test.vn ', 'h')


def test_seed_has_four_specialties_and_two_doctors_each(db):
    assert [s['name'] for s in Specialty.get_all(db)] == ['Răng Hàm Mặt', 'Da liễu', 'Tai Mũi Họng', 'Mắt']
    per_specialty = {}
    for d in Doctor.get_all(db):
        per_specialty[d['specialty_id']] = per_specialty.get(d['specialty_id'], 0) + 1
    assert per_specialty == {1: 2, 2: 2, 3: 2, 4: 2}
    assert Doctor.find_by_user_id(db, 2)['id'] == 1


def test_appointment_slot_is_unique_until_cancelled(db):
    appt_id = Appointment.create(db, 8, 1, *FUTURE, reason='lần 1')
    assert Appointment.check_conflict(db, 1, *FUTURE)
    with pytest.raises(pg_errors.UniqueViolation):          # chốt chặn ở DB, kể cả khi Redis lỗi
        Appointment.create(db, 9, 1, *FUTURE)
    assert Appointment.cancel(db, appt_id) is True
    assert Appointment.cancel(db, appt_id) is False          # đã huỷ rồi
    assert not Appointment.check_conflict(db, 1, *FUTURE)
    assert Appointment.create(db, 9, 1, *FUTURE)             # slot được giải phóng


def test_update_status_is_optimistic(db):
    appt_id = Appointment.create(db, 8, 2, *FUTURE)
    assert Appointment.update_status(db, appt_id, 'CONFIRMED', 'PENDING') is True
    # Thao tác thứ 2 vẫn tưởng đang PENDING -> không ghi đè
    assert Appointment.update_status(db, appt_id, 'CANCELLED', 'PENDING') is False
    assert Appointment.find_by_id(db, appt_id)['status'] == 'CONFIRMED'


def test_find_by_patient_and_doctor(db):
    assert {a['id'] for a in Appointment.find_by_patient(db, 8)} == {1, 3}
    assert [a['id'] for a in Appointment.find_by_doctor(db, 1)] == [1]
    assert len(Appointment.get_all(db)) == 3


def test_payment_order_marked_only_once(db):
    PaymentOrder.create(db, 'TXN1', 2, 20000)
    assert PaymentOrder.mark(db, 'TXN1', 'PAID') is True
    assert PaymentOrder.mark(db, 'TXN1', 'FAILED') is False
    assert PaymentOrder.find_by_txn_ref(db, 'TXN1')['status'] == 'PAID'


def test_payment_transaction_duplicate_ignored(db):
    first = PaymentTransaction.create(db, 2, 'VNP-1', 'TXN1', 20000, bank_code='NCB')
    assert first is not None
    assert PaymentTransaction.create(db, 2, 'VNP-1', 'TXN1', 20000) is None
    assert PaymentTransaction.find_by_provider_id(db, 'VNP-1')['provider'] == 'VNPAY'


def test_paid_ipn_transaction_is_atomic(db):
    """Mô phỏng IPN: chốt đơn + ghi giao dịch + xác nhận lịch trong 1 transaction."""
    PaymentOrder.create(db, 'TXN2', 2, 20000)
    assert PaymentOrder.mark(db, 'TXN2', 'PAID', commit=False)
    PaymentTransaction.create(db, 2, 'VNP-2', 'TXN2', 20000, commit=False)
    assert Appointment.confirm_after_payment(db, 2, commit=False)
    db.rollback()                                            # lỗi giữa chừng -> không để lại gì
    assert PaymentOrder.find_by_txn_ref(db, 'TXN2')['status'] == 'PENDING'
    assert PaymentTransaction.find_by_provider_id(db, 'VNP-2') is None
    assert Appointment.find_by_id(db, 2)['status'] == 'PENDING'


def test_delete_doctor_with_payment_is_blocked(db):
    PaymentTransaction.create(db, 2, 'VNP-3', None, 20000)   # lịch #2 thuộc doctor 3
    with pytest.raises(pg_errors.ForeignKeyViolation):       # routes.py bắt lỗi này -> 409
        Doctor.delete(db, 3)
    assert Doctor.find_by_id(db, 3) is not None
    assert Doctor.delete(db, 2) is True                      # bác sĩ không có thanh toán -> xoá được
    assert Doctor.delete(db, 99999) is False


# ----------------------------- seed.py -----------------------------

def test_seed_script_hides_password():
    import importlib.util
    from app.core.config import BACKEND_DIR
    spec = importlib.util.spec_from_file_location('seed_script', BACKEND_DIR / 'scripts' / 'seed.py')
    seed = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(seed)
    label = seed._safe_db_label('postgresql://admin:SieuBiMat@db.neon.tech:5432/clinic')
    assert label == 'db.neon.tech:5432/clinic' and 'SieuBiMat' not in label
