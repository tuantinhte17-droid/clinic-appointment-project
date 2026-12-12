"""
Tiện ích VNPay (phiên bản API 2.1.0): cấu hình, ký và kiểm tra chữ ký HMAC-SHA512.

Tài liệu: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
"""
import os
import hmac
import hashlib
import urllib.parse

VNPAY_VERSION = '2.1.0'
SANDBOX_PAYMENT_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'


def get_config() -> dict:
    """Đọc cấu hình mỗi lần gọi (để test có thể monkeypatch env)."""
    return {
        'tmn_code': os.getenv('VNPAY_TMN_CODE', ''),
        'hash_secret': os.getenv('VNPAY_HASH_SECRET', ''),
        'payment_url': os.getenv('VNPAY_PAYMENT_URL', SANDBOX_PAYMENT_URL),
        'return_url': os.getenv('VNPAY_RETURN_URL', ''),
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
