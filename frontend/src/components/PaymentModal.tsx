import { useState } from 'react';
import { api, isApiError, errorMessage } from '../services/api';
import type { Appointment } from '../types';
import { formatDateVN } from '../utils/datetime';
import Icon from './Icon';
import { Alert, Modal } from './ui';

/**
 * Đặt cọc qua cổng thanh toán VNPay.
 * 1. POST /api/payment/vnpay/create/:id -> payment_url, chuyển trình duyệt sang VNPay
 * 2. VNPay gọi IPN backend -> lịch chuyển sang CONFIRMED và bắn socket "payment_success"
 * 3. VNPay chuyển trình duyệt về /my-appointments?payment=success|failed&appointment=<id>
 */
interface Props {
  appointment: Appointment;
  onClose: () => void;
  onRefresh?: () => void;
}

const PaymentModal = ({ appointment, onClose, onRefresh }: Props) => {
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState('');

  const isPaid = appointment.status === 'CONFIRMED' || appointment.status === 'COMPLETED';
  const isCancelled = appointment.status === 'CANCELLED';

  const handlePay = async () => {
    setRedirecting(true);
    setError('');
    try {
      const { payment_url } = await api.createVnpayPayment(appointment.id);
      window.location.assign(payment_url);
    } catch (err: unknown) {
      // Lịch không còn PENDING (có thể vừa thanh toán xong) -> làm mới danh sách
      if (isApiError(err) && err.code === 'invalid_state') onRefresh?.();
      setError(errorMessage(err, 'Không tạo được giao dịch thanh toán. Thử lại sau ít phút.'));
      setRedirecting(false);
    }
  };

  return (
    <Modal title={`Đặt cọc cho lịch hẹn #${appointment.id}`} onClose={() => !redirecting && onClose()}>
      <p className="pay-summary">
        {appointment.doctor_name || `Bác sĩ #${appointment.doctor_id}`}, {appointment.time} ngày{' '}
        {formatDateVN(appointment.date)}
      </p>

      {isPaid ? (
        <div className="pay-done">
          <span className="pay-done-icon" aria-hidden="true">
            <Icon name="check" size={28} strokeWidth={2.4} />
          </span>
          <h3>Đã nhận tiền đặt cọc</h3>
          <p>Lịch hẹn đã được xác nhận. Hãy đến trước giờ hẹn 10–15 phút.</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Xong
          </button>
        </div>
      ) : isCancelled ? (
        <Alert>Lịch hẹn này đã huỷ nên không cần đặt cọc.</Alert>
      ) : (
        <div>
          <p className="pay-warning">
            Bạn sẽ được chuyển sang cổng <strong>VNPay</strong> để đặt cọc bằng thẻ ATM nội địa, thẻ quốc tế
            hoặc quét mã VNPAY-QR. Lịch hẹn được xác nhận ngay khi thanh toán thành công.
          </p>
          {error && <Alert>{error}</Alert>}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={handlePay}
            disabled={redirecting}
          >
            {redirecting ? 'Đang chuyển sang VNPay…' : 'Thanh toán qua VNPay'}
          </button>
        </div>
      )}
    </Modal>
  );
};

export default PaymentModal;
