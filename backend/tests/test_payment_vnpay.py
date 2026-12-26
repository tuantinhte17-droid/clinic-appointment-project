import random
import concurrent.futures
from urllib.parse import urlparse, parse_qs
import pytest
from app.core.config import get_settings
from app.services import vnpay
from app.db.models import Appointment
from app.db.database import query_db

TEST_SECRET = "TESTVNPAYHASHSECRET1234567890ABCD"

@pytest.fixture(autouse=True)
def vnpay_env(monkeypatch):
    monkeypatch.setenv("VNPAY_TMN_CODE", "TESTTMN1")
    monkeypatch.setenv("VNPAY_HASH_SECRET", TEST_SECRET)
    monkeypatch.setenv("VNPAY_RETURN_URL", "http://localhost:5005/api/payment/vnpay/return")
    monkeypatch.setenv("FRONTEND_URL", "http://localhost:5173")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()

def get_unique_slot():
    """Ngày giờ ngẫu nhiên trong tương lai để không bị trùng slot 409."""
    return (
        f"2028-{random.randint(1, 12):02d}-{random.randint(10, 28):02d}",
        f"{random.randint(8, 16):02d}:{random.choice(['00', '30'])}",)

def book(client, token):
    date_str, time_str = get_unique_slot()
    res = client.post('/api/appointments', json={
        'doctor_id': 1, 'date': date_str, 'time': time_str, 'reason': 'Kham test VNPay'
    }, headers={'Authorization': f'Bearer {token}'})
    assert res.status_code == 201, res.json()
    return res.json()['appointment']['id']

def create_payment(client, token, appt_id):
    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={'Authorization': f'Bearer {token}'})
    assert res.status_code == 200, res.json()
    data = res.json()
    params = {k: v[0] for k, v in parse_qs(urlparse(data['payment_url']).query).items()}
    return data, params

def ipn_params(payment_params, response_code='00', amount=None, transaction_no=None, secret=TEST_SECRET):
    """Giả lập query string mà VNPay gửi tới IPN URL."""
    params = {
        'vnp_TmnCode': payment_params['vnp_TmnCode'],
        'vnp_Amount': str(amount if amount is not None else payment_params['vnp_Amount']),
        'vnp_BankCode': 'NCB',
        'vnp_OrderInfo': payment_params['vnp_OrderInfo'],
        'vnp_PayDate': '20281010101010',
        'vnp_ResponseCode': response_code,
        'vnp_TransactionNo': transaction_no or str(random.randint(10**7, 10**8)),
        'vnp_TransactionStatus': response_code,
        'vnp_TxnRef': payment_params['vnp_TxnRef'],
    }
    params['vnp_SecureHash'] = vnpay.sign(params, secret)
    return params

def test_create_payment_url_is_signed(client, patient_token):
    appt_id = book(client, patient_token)
    data, params = create_payment(client, patient_token, appt_id)

    assert data['amount'] * 100 == int(params['vnp_Amount'])
    assert params['vnp_TxnRef'] == data['txn_ref']
    assert vnpay.verify(params, TEST_SECRET), "Chữ ký trong payment_url phải hợp lệ"

def test_create_payment_forbidden_for_other_patient(client, patient_token, patient2_token):
    appt_id = book(client, patient_token)
    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={'Authorization': f'Bearer {patient2_token}'})
    assert res.status_code == 403

def test_ipn_success_then_duplicate(db, client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params)

    res1 = client.get('/api/payment/vnpay/ipn', params=ipn)
    assert res1.json() == {"RspCode": "00", "Message": "Confirm Success"}

    # VNPay gọi lại IPN -> không xử lý lần 2
    res2 = client.get('/api/payment/vnpay/ipn', params=ipn)
    assert res2.json()["RspCode"] == "02"

    assert Appointment.find_by_id(db, appt_id)['status'] == 'CONFIRMED'
    rows = query_db(db, "SELECT * FROM payment_transactions WHERE txn_ref = ?", (params['vnp_TxnRef'],))
    assert len(rows) == 1

def test_ipn_invalid_signature(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params, secret="WRONG_SECRET")

    res = client.get('/api/payment/vnpay/ipn', params=ipn)
    assert res.json()["RspCode"] == "97"

def test_ipn_wrong_amount(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params, amount=100)

    res = client.get('/api/payment/vnpay/ipn', params=ipn)
    assert res.json()["RspCode"] == "04"

def test_ipn_order_not_found(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    params = {**params, 'vnp_TxnRef': 'KHONG_TON_TAI'}
    ipn = ipn_params(params)

    res = client.get('/api/payment/vnpay/ipn', params=ipn)
    assert res.json()["RspCode"] == "01"


def test_ipn_failed_payment_keeps_pending(db, client, patient_token):
    """Khách huỷ giao dịch trên trang VNPay (mã 24) -> đơn FAILED, lịch vẫn PENDING."""
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    res = client.get('/api/payment/vnpay/ipn', params=ipn_params(params, response_code='24'))
    assert res.json()["RspCode"] == "00"

    assert Appointment.find_by_id(db, appt_id)['status'] == 'PENDING'
    order = query_db(db, "SELECT status FROM payment_orders WHERE txn_ref = ?", (params['vnp_TxnRef'],), one=True)
    assert order['status'] == 'FAILED'


def test_concurrent_ipn_only_one_processed(db, client, patient_token):
    """VNPay bắn 5 IPN cùng lúc -> chỉ 1 request ghi DB, 4 request còn lại nhận 02."""
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params)

    def fire():
        return client.get('/api/payment/vnpay/ipn', params=ipn).json()["RspCode"]

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        codes = [f.result() for f in [executor.submit(fire) for _ in range(5)]]

    assert codes.count("00") == 1, codes
    assert codes.count("02") == 4, codes

    rows = query_db(db, "SELECT * FROM payment_transactions WHERE txn_ref = ?", (params['vnp_TxnRef'],))
    assert len(rows) == 1


def test_return_url_redirects_to_frontend(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    res = client.get('/api/payment/vnpay/return', params=ipn_params(params), follow_redirects=False)
    assert res.status_code == 302
    location = res.headers['Location']
    assert location.startswith('http://localhost:5173/my-appointments?')
    assert 'payment=success' in location and f'appointment={appt_id}' in location

    # Return URL không được tự cập nhật DB
    tampered = ipn_params(params, secret="WRONG_SECRET")
    res_bad = client.get('/api/payment/vnpay/return', params=tampered, follow_redirects=False)
    assert 'payment=invalid' in res_bad.headers['Location']


# ---------------------------------------------------------------------------
# Bổ sung cho bản FastAPI (Giai đoạn 6)
# ---------------------------------------------------------------------------
def test_create_payment_requires_login(client):
    res = client.post('/api/payment/vnpay/create/1')
    assert res.status_code == 401
    assert res.json()['error']['code'] == 'unauthorized'


def test_create_payment_not_found(client, patient_token):
    res = client.post('/api/payment/vnpay/create/999999', headers={'Authorization': f'Bearer {patient_token}'})
    assert res.status_code == 404
    assert res.json()['error'] == {'code': 'not_found', 'message': 'Lịch hẹn không tồn tại', 'details': {}}


def test_create_payment_only_for_pending(client, patient_token):
    # Lịch #1 trong seed của bệnh nhân Hùng đang CONFIRMED
    res = client.post('/api/payment/vnpay/create/1', headers={'Authorization': f'Bearer {patient_token}'})
    assert res.status_code == 422
    assert res.json()['error']['code'] == 'invalid_state'


def test_create_payment_unconfigured_returns_503(client, monkeypatch, patient_token):
    appt_id = book(client, patient_token)
    monkeypatch.setenv("VNPAY_HASH_SECRET", "")   # rỗng thay vì xoá, để không rơi về giá trị trong .env
    get_settings.cache_clear()
    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={'Authorization': f'Bearer {patient_token}'})
    assert res.status_code == 503
    assert res.json()['error']['code'] == 'payment_unavailable'


def test_create_payment_uses_forwarded_ipv4(client, patient_token):
    appt_id = book(client, patient_token)
    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={
        'Authorization': f'Bearer {patient_token}', 'X-Forwarded-For': '203.0.113.7, 10.0.0.1'})
    params = parse_qs(urlparse(res.json()['payment_url']).query)
    assert params['vnp_IpAddr'] == ['203.0.113.7']

    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={
        'Authorization': f'Bearer {patient_token}', 'X-Forwarded-For': '2001:db8::1'})
    params = parse_qs(urlparse(res.json()['payment_url']).query)
    assert params['vnp_IpAddr'] == ['127.0.0.1']      # VNPay chỉ nhận IPv4


def test_ipn_success_notifies_patient_and_doctor(client, patient_token):
    from app.services import realtime

    class Recorder:
        def __init__(self):
            self.events = []

        async def emit(self, event, data, to=None):
            self.events.append((event, data, to))

    recorder = Recorder()
    appt_id = book(client, patient_token)          # doctor 1 -> user 2, bệnh nhân Hùng -> user 8
    _, params = create_payment(client, patient_token, appt_id)
    realtime.set_server(recorder)
    try:
        assert client.get('/api/payment/vnpay/ipn', params=ipn_params(params)).json()['RspCode'] == '00'
    finally:
        realtime.set_server(None)

    assert recorder.events == [
        ('payment_success', {'appointment_id': appt_id, 'amount': 20000, 'status': 'CONFIRMED',
                             'patient_id': 8, 'doctor_id': 1}, 'user:8'),
        ('appointment_changed', {'appointment_id': appt_id, 'action': 'paid', 'status': 'CONFIRMED'}, 'user:2'),
    ]


def test_ipn_paid_after_cancel_keeps_cancelled(db, client, patient_token):
    """Bệnh nhân huỷ lịch rồi mới trả tiền: đơn vẫn PAID (đã trừ tiền), lịch giữ CANCELLED."""
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    assert client.delete(f'/api/appointments/{appt_id}',
                         headers={'Authorization': f'Bearer {patient_token}'}).status_code == 204

    assert client.get('/api/payment/vnpay/ipn', params=ipn_params(params)).json()['RspCode'] == '00'
    assert Appointment.find_by_id(db, appt_id)['status'] == 'CANCELLED'
    order = query_db(db, "SELECT status FROM payment_orders WHERE txn_ref = ?", (params['vnp_TxnRef'],), one=True)
    assert order['status'] == 'PAID'


def test_ipn_db_error_rolls_back_and_returns_99(db, client, monkeypatch, patient_token):
    from app.api import payment

    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    original = payment.Appointment.confirm_after_payment

    def broken(*args, **kwargs):
        raise RuntimeError('db down')

    monkeypatch.setattr(payment.Appointment, 'confirm_after_payment', broken)
    assert client.get('/api/payment/vnpay/ipn', params=ipn_params(params)).json()['RspCode'] == '99'

    # Không có gì được ghi nửa chừng -> VNPay gọi lại thì xử lý được bình thường
    order = query_db(db, "SELECT status FROM payment_orders WHERE txn_ref = ?", (params['vnp_TxnRef'],), one=True)
    assert order['status'] == 'PENDING'
    assert query_db(db, "SELECT id FROM payment_transactions WHERE txn_ref = ?", (params['vnp_TxnRef'],)) == []
    monkeypatch.setattr(payment.Appointment, 'confirm_after_payment', original)
    assert client.get('/api/payment/vnpay/ipn', params=ipn_params(params)).json()['RspCode'] == '00'


def test_return_url_failed_and_unknown_order(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    res = client.get('/api/payment/vnpay/return', params=ipn_params(params, response_code='24'),
                     follow_redirects=False)
    assert res.status_code == 302
    assert 'payment=failed' in res.headers['Location'] and 'code=24' in res.headers['Location']

    unknown = ipn_params({**params, 'vnp_TxnRef': 'KHONG_TON_TAI'})
    res = client.get('/api/payment/vnpay/return', params=unknown, follow_redirects=False)
    assert 'payment=success' in res.headers['Location'] and 'appointment=' not in res.headers['Location']
