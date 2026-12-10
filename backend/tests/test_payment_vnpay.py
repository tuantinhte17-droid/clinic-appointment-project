import random
import concurrent.futures
from urllib.parse import urlparse, parse_qs
import pytest
from app import vnpay
from app.models import Appointment
from app.database import query_db

TEST_SECRET = "TESTVNPAYHASHSECRET1234567890ABCD"

@pytest.fixture(autouse=True)
def vnpay_env(monkeypatch):
    monkeypatch.setenv("VNPAY_TMN_CODE", "TESTTMN1")
    monkeypatch.setenv("VNPAY_HASH_SECRET", TEST_SECRET)
    monkeypatch.setenv("VNPAY_RETURN_URL", "http://localhost:5005/api/payment/vnpay/return")
    monkeypatch.setenv("FRONTEND_URL", "http://localhost:5173")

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
    assert res.status_code == 201, res.get_json()
    return res.get_json()['appointment']['id']

def create_payment(client, token, appt_id):
    res = client.post(f'/api/payment/vnpay/create/{appt_id}', headers={'Authorization': f'Bearer {token}'})
    assert res.status_code == 200, res.get_json()
    data = res.get_json()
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

def test_ipn_success_then_duplicate(app, client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params)

    res1 = client.get('/api/payment/vnpay/ipn', query_string=ipn)
    assert res1.get_json() == {"RspCode": "00", "Message": "Confirm Success"}

    # VNPay gọi lại IPN -> không xử lý lần 2
    res2 = client.get('/api/payment/vnpay/ipn', query_string=ipn)
    assert res2.get_json()["RspCode"] == "02"

    with app.app_context():
        assert Appointment.find_by_id(appt_id)['status'] == 'CONFIRMED'
        rows = query_db("SELECT * FROM payment_transactions WHERE txn_ref = ?", (params['vnp_TxnRef'],))
        assert len(rows) == 1

def test_ipn_invalid_signature(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params, secret="WRONG_SECRET")

    res = client.get('/api/payment/vnpay/ipn', query_string=ipn)
    assert res.get_json()["RspCode"] == "97"

def test_ipn_wrong_amount(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params, amount=100)

    res = client.get('/api/payment/vnpay/ipn', query_string=ipn)
    assert res.get_json()["RspCode"] == "04"

def test_ipn_order_not_found(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    params = {**params, 'vnp_TxnRef': 'KHONG_TON_TAI'}
    ipn = ipn_params(params)

    res = client.get('/api/payment/vnpay/ipn', query_string=ipn)
    assert res.get_json()["RspCode"] == "01"


def test_ipn_failed_payment_keeps_pending(app, client, patient_token):
    """Khách huỷ giao dịch trên trang VNPay (mã 24) -> đơn FAILED, lịch vẫn PENDING."""
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    res = client.get('/api/payment/vnpay/ipn', query_string=ipn_params(params, response_code='24'))
    assert res.get_json()["RspCode"] == "00"

    with app.app_context():
        assert Appointment.find_by_id(appt_id)['status'] == 'PENDING'
        order = query_db("SELECT status FROM payment_orders WHERE txn_ref = ?", (params['vnp_TxnRef'],), one=True)
        assert order['status'] == 'FAILED'


def test_concurrent_ipn_only_one_processed(app, client, patient_token):
    """VNPay bắn 5 IPN cùng lúc -> chỉ 1 request ghi DB, 4 request còn lại nhận 02."""
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)
    ipn = ipn_params(params)

    def fire():
        return client.get('/api/payment/vnpay/ipn', query_string=ipn).get_json()["RspCode"]

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        codes = [f.result() for f in [executor.submit(fire) for _ in range(5)]]

    assert codes.count("00") == 1, codes
    assert codes.count("02") == 4, codes

    with app.app_context():
        rows = query_db("SELECT * FROM payment_transactions WHERE txn_ref = ?", (params['vnp_TxnRef'],))
        assert len(rows) == 1


def test_return_url_redirects_to_frontend(client, patient_token):
    appt_id = book(client, patient_token)
    _, params = create_payment(client, patient_token, appt_id)

    res = client.get('/api/payment/vnpay/return', query_string=ipn_params(params))
    assert res.status_code == 302
    location = res.headers['Location']
    assert location.startswith('http://localhost:5173/my-appointments?')
    assert 'payment=success' in location and f'appointment={appt_id}' in location

    # Return URL không được tự cập nhật DB
    tampered = ipn_params(params, secret="WRONG_SECRET")
    res_bad = client.get('/api/payment/vnpay/return', query_string=tampered)
    assert 'payment=invalid' in res_bad.headers['Location']
