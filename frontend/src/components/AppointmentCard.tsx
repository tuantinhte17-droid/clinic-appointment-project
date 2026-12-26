import { Link } from 'react-router-dom';
import type { Appointment, AppointmentStatus } from '../types';
import { formatDateVN, relativeDay } from '../utils/datetime';
import { getDoctorImage } from '../utils/doctorImages';
import Icon from './Icon';
import { Avatar, StatusTag } from './ui';

const NOTE: Record<AppointmentStatus, string> = {
  PENDING: 'Đặt cọc 20.000đ để lịch được xác nhận ngay, hoặc chờ bác sĩ duyệt.',
  CONFIRMED: 'Có mặt trước giờ hẹn 10–15 phút và đọc mã lịch hẹn ở quầy tiếp đón.',
  COMPLETED: 'Buổi khám đã hoàn tất.',
  CANCELLED: 'Lịch hẹn đã huỷ. Bạn có thể đặt lại với cùng bác sĩ.'
};

interface Props {
  appointment: Appointment;
  onCancel?: (a: Appointment) => void;
  onEdit?: (a: Appointment) => void;
  onPay?: (a: Appointment) => void;
  busy?: boolean;
}

const AppointmentCard = ({ appointment: a, onCancel, onEdit, onPay, busy = false }: Props) => {
  const pending = a.status === 'PENDING';
  const doctorName = a.doctor_name || `Bác sĩ #${a.doctor_id}`;

  return (
    <article className={`appt tone-${a.status.toLowerCase()}`}>
      <div className="appt-when">
        <span className="appt-time">{a.time}</span>
        <span className="appt-day">{relativeDay(a.date)}</span>
        <span className="appt-date">{formatDateVN(a.date)}</span>
      </div>

      <div className="appt-main">
        <div className="appt-head">
          <Avatar name={a.doctor_name} photo={getDoctorImage(a.doctor_id)} size={44} />
          <div>
            <h3 className="appt-doctor">{doctorName}</h3>
            <p className="appt-specialty">{a.specialty_name || 'Chuyên khoa'}</p>
          </div>
          <div className="appt-status">
            <StatusTag status={a.status} />
            <span className="appt-code">Mã #{a.id}</span>
          </div>
        </div>

        {a.reason && (
          <p className="appt-reason">
            <span>Lý do khám</span>
            {a.reason}
          </p>
        )}

        {a.status === 'COMPLETED' && a.diagnosis && (
          <div className="appt-result">
            <p>
              <span>Chẩn đoán</span>
              {a.diagnosis}
            </p>
            {a.prescription && (
              <p>
                <span>Đơn thuốc, lời dặn</span>
                {a.prescription}
              </p>
            )}
          </div>
        )}

        <p className="appt-note">{NOTE[a.status]}</p>

        <div className="appt-actions">
          {pending && onPay && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onPay(a)}>
              <Icon name="card" size={16} /> Đặt cọc 20.000đ
            </button>
          )}
          {pending && onEdit && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(a)}>
              <Icon name="edit" size={16} /> Đổi lịch
            </button>
          )}
          {a.status === 'CANCELLED' && (
            <Link to={`/book/${a.doctor_id}`} className="btn btn-outline btn-sm">
              Đặt lại lịch
            </Link>
          )}
          <Link to={`/doctors/${a.doctor_id}`} className="btn btn-quiet btn-sm">
            Hồ sơ bác sĩ
          </Link>
          {/* Backend chỉ cho huỷ lịch đang PENDING */}
          {pending && onCancel && (
            <button type="button" className="btn btn-danger-quiet btn-sm" onClick={() => onCancel(a)} disabled={busy}>
              {busy ? 'Đang huỷ…' : 'Huỷ lịch'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default AppointmentCard;
