"""
Thanh toán đặt cọc qua VNPay (sandbox) – bản FastAPI.

Luồng:
  1. POST /api/payment/vnpay/create/{id}  -> trả `payment_url`, frontend chuyển người dùng sang VNPay.
  2. GET  /api/payment/vnpay/ipn          -> VNPay server báo kết quả. NƠI DUY NHẤT cập nhật DB.
  3. GET  /api/payment/vnpay/return       -> trình duyệt quay về; chỉ kiểm tra chữ ký rồi redirect
                                            sang frontend /my-appointments?payment=...
"""
import logging
import os
import secrets
import urllib.parse
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, BackgroundTasks, Request
from fastapi.responses import RedirectResponse

from ..core.config import get_settings
from ..core.errors import ApiError
from ..db.models import Appointment, Doctor, PaymentOrder, PaymentTransaction
from ..services import vnpay
from ..services.realtime import emit_to_user
from .deps import DB, CurrentUserDep

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/payment/vnpay', tags=['payment'])

DEPOSIT_AMOUNT = 20000
PAYMENT_EXPIRE_MINUTES = 7
VN_TZ = timezone(timedelta(hours=7))


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get('x-forwarded-for', '')
    ip = forwarded.split(',')[0].strip() if forwarded else (request.client.host if request.client else '')
    # VNPay chỉ nhận IPv4; khi chạy local (::1) dùng 127.0.0.1
    return ip if ip and ':' not in ip else '127.0.0.1'


def _frontend_url() -> str:
    # Đọc biến môi trường trước để đổi được lúc chạy (test), không thì lấy từ cấu hình
    return (os.getenv('FRONTEND_URL') or get_settings().frontend_url).rstrip('/')


def _new_txn_ref(appointment_id: int, now: datetime) -> str:
    """Mã đơn duy nhất cho mỗi lần bấm thanh toán (VNPay không cho trùng vnp_TxnRef)."""
    return f"{appointment_id}{now.strftime('%y%m%d%H%M%S')}{secrets.randbelow(1000):03d}"


@router.post('/create/{appointment_id:int}')
def create_vnpay_payment(appointment_id: int, request: Request, user: CurrentUserDep, db: DB):
    """Tạo URL thanh toán VNPay cho tiền đặt cọc."""
    appt = Appointment.find_by_id(db, appointment_id)
    if not appt:
        raise ApiError("not_found", "Lịch hẹn không tồn tại", 404)
    if appt['patient_id'] != user.user_id:
        raise ApiError("forbidden", "Bạn không có quyền truy cập lịch này", 403)
    if appt['status'] != 'PENDING':
        raise ApiError("invalid_state", "Chỉ lịch hẹn đang chờ xác nhận mới cần đặt cọc", 422)

    cfg = vnpay.get_config()
    if not cfg['tmn_code'] or not cfg['hash_secret'] or not cfg['return_url']:
        logger.error('Thiếu VNPAY_TMN_CODE / VNPAY_HASH_SECRET / VNPAY_RETURN_URL')
        raise ApiError("payment_unavailable", "Cổng thanh toán chưa được cấu hình.", 503)

    now = datetime.now(VN_TZ)
    txn_ref = _new_txn_ref(appointment_id, now)
    PaymentOrder.create(db, txn_ref=txn_ref, appointment_id=appointment_id, amount=DEPOSIT_AMOUNT)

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
        'vnp_IpAddr': _client_ip(request),
        'vnp_CreateDate': now.strftime('%Y%m%d%H%M%S'),
        'vnp_ExpireDate': (now + timedelta(minutes=PAYMENT_EXPIRE_MINUTES)).strftime('%Y%m%d%H%M%S'),
    }
    return {
        "success": True,
        "appointment_id": appointment_id,
        "amount": DEPOSIT_AMOUNT,
        "txn_ref": txn_ref,
        "payment_url": vnpay.build_payment_url(params, cfg['hash_secret'], cfg['payment_url']),
    }


def _ipn(code: str, message: str) -> dict:
    """VNPay bắt buộc phản hồi IPN dạng {"RspCode": "..", "Message": ".."} với HTTP 200."""
    return {"RspCode": code, "Message": message}


@router.get('/ipn')
def vnpay_ipn(request: Request, db: DB, tasks: BackgroundTasks):
    """
    VNPay server gọi (GET) để báo kết quả giao dịch.

    Mã phản hồi:
      00 – đã nhận và xử lý      01 – không tìm thấy đơn
      02 – đơn đã xử lý trước đó  04 – sai số tiền
      97 – sai chữ ký            99 – lỗi khác (VNPay sẽ gọi lại)
    """
    args = dict(request.query_params)
    if not vnpay.verify(args, vnpay.get_config()['hash_secret']):
        return _ipn('97', 'Invalid signature')

    txn_ref = args.get('vnp_TxnRef', '')
    try:
        order = PaymentOrder.find_by_txn_ref(db, txn_ref)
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
            if not PaymentOrder.mark(db, txn_ref, 'FAILED'):
                return _ipn('02', 'Order already confirmed')
            return _ipn('00', 'Confirm Success')

        # Một transaction: chốt đơn + ghi giao dịch + xác nhận lịch.
        # UPDATE ... WHERE status='PENDING' khoá dòng -> IPN gọi trùng/đồng thời chỉ 1 request lọt qua.
        if not PaymentOrder.mark(db, txn_ref, 'PAID', commit=False):
            db.rollback()
            return _ipn('02', 'Order already confirmed')

        PaymentTransaction.create(
            db,
            appointment_id=appointment_id,
            provider_transaction_id=args.get('vnp_TransactionNo') or txn_ref,
            txn_ref=txn_ref,
            amount=order['amount'],
            bank_code=args.get('vnp_BankCode', ''),
            content=args.get('vnp_OrderInfo', ''),
            commit=False,
        )
        updated = Appointment.confirm_after_payment(db, appointment_id, commit=False)
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        logger.exception('VNPay IPN lỗi với đơn %s', txn_ref)
        return _ipn('99', 'Unknown error')

    appt = Appointment.find_by_id(db, appointment_id)
    if updated:
        tasks.add_task(emit_to_user, appt['patient_id'], 'payment_success', {
            'appointment_id': appointment_id,
            'amount': order['amount'],
            'status': 'CONFIRMED',
            'patient_id': appt['patient_id'],
            'doctor_id': appt['doctor_id'],
        })
        doctor = Doctor.find_by_id(db, appt['doctor_id'])
        if doctor:
            tasks.add_task(emit_to_user, doctor['user_id'], 'appointment_changed', {
                'appointment_id': appointment_id,
                'action': 'paid',
                'status': 'CONFIRMED',
            })
    else:
        # Tiền đã bị trừ nhưng lịch không còn PENDING (đã huỷ / đã được xác nhận trước đó)
        logger.warning('Đơn %s đã thanh toán nhưng lịch #%s đang %s -> cần admin kiểm tra hoàn tiền',
                       txn_ref, appointment_id, appt['status'] if appt else 'N/A')

    return _ipn('00', 'Confirm Success')


@router.get('/return')
def vnpay_return(request: Request, db: DB):
    """
    Trình duyệt được VNPay chuyển về đây sau khi thanh toán.
    KHÔNG cập nhật DB (người dùng có thể sửa URL) – chỉ kiểm tra chữ ký rồi chuyển về frontend.
    """
    args = dict(request.query_params)
    valid = vnpay.verify(args, vnpay.get_config()['hash_secret'])
    success = valid and args.get('vnp_ResponseCode') == '00' and args.get('vnp_TransactionStatus') == '00'

    order = PaymentOrder.find_by_txn_ref(db, args.get('vnp_TxnRef', '')) if valid else None
    query = {
        'payment': 'success' if success else ('invalid' if not valid else 'failed'),
        'code': args.get('vnp_ResponseCode', ''),
    }
    if order:
        query['appointment'] = order['appointment_id']

    return RedirectResponse(f"{_frontend_url()}/my-appointments?{urllib.parse.urlencode(query)}",
                            status_code=302)
