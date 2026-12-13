"""
Tiện ích VNPay (phiên bản API 2.1.0): cấu hình, ký và kiểm tra chữ ký HMAC-SHA512.

Tài liệu: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
"""
import hmac
import hashlib
import urllib.parse

from ..core.config import get_settings

VNPAY_VERSION = '2.1.0'


def get_config() -> dict:
    """Lấy từ Settings (đọc được cả biến môi trường lẫn file .env)."""
    s = get_settings()
    return {
        'tmn_code': s.VNPAY_TMN_CODE.strip(),
        'hash_secret': s.VNPAY_HASH_SECRET.strip(),
        'payment_url': s.VNPAY_PAYMENT_URL.strip(),
        'return_url': s.VNPAY_RETURN_URL.strip(),
    }


def build_query(params: dict) -> str:
    """Sắp xếp theo key, encode kiểu quote_plus (dấu cách -> '+'), giống code mẫu Python của VNPay.
    Giữ cả tham số rỗng vì VNPay cũng đưa chúng vào chuỗi ký khi gửi IPN / Return."""
    items = sorted((k, str(v)) for k, v in params.items() if v is not None)
    return '&'.join(f"{k}={urllib.parse.quote_plus(v)}" for k, v in items)


def sign(params: dict, secret: str) -> str:
    return hmac.new(secret.encode('utf-8'), build_query(params).encode('utf-8'), hashlib.sha512).hexdigest()


def build_payment_url(params: dict, secret: str, base_url: str) -> str:
    return f"{base_url}?{build_query(params)}&vnp_SecureHash={sign(params, secret)}"


def verify(query_args: dict, secret: str) -> bool:
    """Kiểm tra chữ ký của dữ liệu VNPay gửi về (IPN / Return URL)."""
    received = query_args.get('vnp_SecureHash') or ''
    if not secret or not received:
        return False
    data = {
        k: v for k, v in query_args.items()
        if k.startswith('vnp_') and k not in ('vnp_SecureHash', 'vnp_SecureHashType')
    }
    return hmac.compare_digest(sign(data, secret).lower(), received.strip().lower())
