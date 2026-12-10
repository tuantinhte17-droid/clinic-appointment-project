import os
import secrets
import urllib.parse
from datetime import datetime, timedelta, timezone
from flask import Blueprint, request, jsonify, redirect, current_app
from .models import Appointment, Doctor, PaymentOrder, PaymentTransaction
from .auth import token_required
from .extensions import socket_io, user_room
from .database import get_db
from . import vnpay

payment_bp = Blueprint("payment", __name__)
DEPOSIT_AMOUNT = 20000
PAYMENT_EXPIRE_MINUTES = 7
VN_TZ = timezone(timedelta(hours=7))

def _error(code, message, status_code):
    return jsonify({"error": {"code": code, "message": message, "details": {}}}), status_code

def _client_ip() -> str:
    forwarded = request.headers.get('X-Forwarded-For', '')
    ip = forwarded.split(',')[0].strip() if forwarded else (request.remote_addr or '')
    # VNPay chỉ nhận IPv4; khi chạy local (::1) dùng 127.0.0.1
    return ip if ip and ':' not in ip else '127.0.0.1'

def _frontend_url() -> str:
    url = os.getenv('FRONTEND_URL')
    if not url:
        origins = current_app.config.get('CORS_ORIGINS') or ['http://localhost:5173']
        url = origins[0]
    return url.rstrip('/')

def _new_txn_ref(appointment_id: int, now: datetime) -> str:
    """Mã đơn duy nhất cho mỗi lần bấm thanh toán (VNPay không cho trùng vnp_TxnRef)."""
    return f"{appointment_id}{now.strftime('%y%m%d%H%M%S')}{secrets.randbelow(1000):03d}"

@payment_bp.post('/payment/vnpay/create/<int:appointment_id>')
@token_required
def create_vnpay_payment(current_user, appointment_id):
    """Tạo URL thanh toán VNPay cho tiền đặt cọc. Frontend chuyển hướng người dùng tới `payment_url`."""
    appt = Appointment.find_by_id(appointment_id)
    if not appt:
        return _error("not_found", "Lịch hẹn không tồn tại", 404)
    if appt['patient_id'] != current_user['user_id']:
        return _error("forbidden", "Bạn không có quyền truy cập lịch này", 403)
    if appt['status'] != 'PENDING':
        return _error("invalid_state", "Chỉ lịch hẹn đang chờ xác nhận mới cần đặt cọc", 422)

    cfg = vnpay.get_config()
    if not cfg['tmn_code'] or not cfg['hash_secret'] or not cfg['return_url']:
        print("[VNPay Config Error] Thiếu VNPAY_TMN_CODE / VNPAY_HASH_SECRET / VNPAY_RETURN_URL")
        return _error("payment_unavailable", "Cổng thanh toán chưa được cấu hình.", 503)

    now = datetime.now(VN_TZ)
    txn_ref = _new_txn_ref(appointment_id, now)
    PaymentOrder.create(txn_ref=txn_ref, appointment_id=appointment_id, amount=DEPOSIT_AMOUNT)

    params = {
        'vnp_Version': vnpay.VNPAY_VERSION,
        'vnp_Command': 'pay',
        'vnp_TmnCode': cfg['tmn_code'],
        'vnp_Amount': DEPOSIT_AMOUNT * 100,  # VNPay tính theo đơn vị x100
        'vnp_CurrCode': 'VND',
        'vnp_TxnRef': txn_ref,
        'vnp_OrderInfo': f"Dat coc lich kham {appointment_id}",  # không dấu, không ký tự đặc biệt
        'vnp_OrderType': 'other',
        'vnp_Locale': 'vn',
        'vnp_ReturnUrl': cfg['return_url'],
        'vnp_IpAddr': _client_ip(),
        'vnp_CreateDate': now.strftime('%Y%m%d%H%M%S'),
        'vnp_ExpireDate': (now + timedelta(minutes=PAYMENT_EXPIRE_MINUTES)).strftime('%Y%m%d%H%M%S'),
    }
    payment_url = vnpay.build_payment_url(params, cfg['hash_secret'], cfg['payment_url'])

    return jsonify({
        "success": True,
        "appointment_id": appointment_id,
        "amount": DEPOSIT_AMOUNT,
        "txn_ref": txn_ref,
        "payment_url": payment_url,
    }), 200

def _ipn(code: str, message: str):
    """VNPay bắt buộc phản hồi IPN dạng {"RspCode": "..", "Message": ".."} với HTTP 200."""
    return jsonify({"RspCode": code, "Message": message}), 200

@payment_bp.get('/payment/vnpay/ipn')
def vnpay_ipn():
    """
    VNPay server gọi (GET) để báo kết quả giao dịch. CHỈ nơi này được cập nhật DB.

    Mã phản hồi:
      00 – đã nhận và xử lý      01 – không tìm thấy đơn
      02 – đơn đã xử lý trước đó  04 – sai số tiền
      97 – sai chữ ký            99 – lỗi khác (VNPay sẽ gọi lại)
    """
    args = request.args.to_dict()
    cfg = vnpay.get_config()

    if not vnpay.verify(args, cfg['hash_secret']):
        return _ipn('97', 'Invalid signature')

    txn_ref = args.get('vnp_TxnRef', '')
    try:
        order = PaymentOrder.find_by_txn_ref(txn_ref)
        if not order:
            return _ipn('01', 'Order not found')

        try:
            vnp_amount = int(args.get('vnp_Amount', 0))
        except (TypeError, ValueError):
            vnp_amount = -1
        if vnp_amount != order['amount'] * 100:
            return _ipn('04', 'Invalid amount')

        if order['status'] != 'PENDING':
            return _ipn('02', 'Order already confirmed')

        paid = args.get('vnp_ResponseCode') == '00' and args.get('vnp_TransactionStatus') == '00'
        appointment_id = order['appointment_id']

        if not paid:
            if not PaymentOrder.mark(txn_ref, 'FAILED'):
                return _ipn('02', 'Order already confirmed')
            return _ipn('00', 'Confirm Success')

        # Một transaction: chốt đơn + ghi giao dịch + xác nhận lịch.
        # UPDATE ... WHERE status='PENDING' khoá dòng -> IPN gọi trùng/đồng thời chỉ 1 request lọt qua.
        if not PaymentOrder.mark(txn_ref, 'PAID', commit=False):
            get_db().rollback()
            return _ipn('02', 'Order already confirmed')

        PaymentTransaction.create(
            appointment_id=appointment_id,
            provider_transaction_id=args.get('vnp_TransactionNo') or txn_ref,
            txn_ref=txn_ref,
            amount=order['amount'],
            bank_code=args.get('vnp_BankCode', ''),
            content=args.get('vnp_OrderInfo', ''),
            commit=False,
        )
        updated = Appointment.confirm_after_payment(appointment_id, commit=False)
        get_db().commit()
    except Exception as e:
        try:
            get_db().rollback()
        except Exception:
            pass
        print(f"[VNPay IPN Error] {txn_ref}: {e}")
        return _ipn('99', 'Unknown error')

    appt = Appointment.find_by_id(appointment_id)
    if updated:
        socket_io.emit('payment_success', {
            'appointment_id': appointment_id,
            'amount': order['amount'],
            'status': 'CONFIRMED',
            'patient_id': appt['patient_id'],
            'doctor_id': appt['doctor_id'],
        }, to=user_room(appt['patient_id']))
        doctor = Doctor.find_by_id(appt['doctor_id'])
        if doctor:
            socket_io.emit('appointment_changed', {
                'appointment_id': appointment_id,
                'action': 'paid',
                'status': 'CONFIRMED',
            }, to=user_room(doctor['user_id']))
    else:
        # Tiền đã bị trừ nhưng lịch không còn PENDING (đã huỷ / đã được xác nhận trước đó)
        print(f"[VNPay IPN Warning] Đơn {txn_ref} đã thanh toán nhưng lịch #{appointment_id} "
              f"đang '{appt['status'] if appt else 'N/A'}' -> cần admin kiểm tra hoàn tiền")

    return _ipn('00', 'Confirm Success')

@payment_bp.get('/payment/vnpay/return')
def vnpay_return():
    """
    Trình duyệt được VNPay chuyển về đây sau khi thanh toán.
    KHÔNG cập nhật DB (người dùng có thể sửa URL) – chỉ kiểm tra chữ ký rồi chuyển về frontend.
    """
    args = request.args.to_dict()
    cfg = vnpay.get_config()
    valid = vnpay.verify(args, cfg['hash_secret'])
    success = valid and args.get('vnp_ResponseCode') == '00' and args.get('vnp_TransactionStatus') == '00'

    order = PaymentOrder.find_by_txn_ref(args.get('vnp_TxnRef', '')) if valid else None
    query = {
        'payment': 'success' if success else ('invalid' if not valid else 'failed'),
        'code': args.get('vnp_ResponseCode', ''),
    }
    if order:
        query['appointment'] = order['appointment_id']

    return redirect(f"{_frontend_url()}/my-appointments?{urllib.parse.urlencode(query)}", code=302)
