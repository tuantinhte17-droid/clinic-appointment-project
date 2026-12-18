import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import DayRuler from '../components/DayRuler';
import Icon from '../components/Icon';
import { Alert, Avatar, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, errorMessage, isApiError } from '../services/api';
import type { Doctor } from '../types';
import {
  ALL_SLOTS,
  addDays,
  firstBookableDate,
  formatDateVN,
  getDefaultTime,
  isSlotPast,
  localToday,
  relativeDay
} from '../utils/datetime';
import { getDoctorImage, isDoctorAvailable } from '../utils/doctorImages';

/** Khung xương đúng bố cục trang đặt lịch, để lúc dữ liệu về trang không bị nhảy. */
const BookingSkeleton = () => (
  <div className="container page" role="status" aria-live="polite" aria-label="Đang chuẩn bị trang đặt lịch…">
    <Skeleton style={{ width: 120, height: 14 }} />
    <div className="page-head">
      <Skeleton style={{ width: 260, height: 34, marginTop: 12 }} />
      <Skeleton style={{ width: '60%', maxWidth: 460, height: 14, marginTop: 12 }} />
    </div>
    <div className="booking">
      <div className="booking-form booking-skeleton">
        <Skeleton style={{ width: 90, height: 14 }} />
        <div className="quickbook-days">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} style={{ width: 92, height: 54 }} />
          ))}
        </div>
        <Skeleton style={{ width: 80, height: 14, marginTop: 32 }} />
        <Skeleton style={{ height: 96 }} />
        <Skeleton style={{ width: 90, height: 14, marginTop: 32 }} />
        <Skeleton style={{ height: 84 }} />
      </div>
      <div className="slip slip-skeleton">
        <Skeleton style={{ width: 120, height: 12 }} />
        <Skeleton style={{ width: 170, height: 56, margin: '16px 0 10px' }} />
        <Skeleton style={{ width: 150, height: 12 }} />
        <Skeleton style={{ height: 48, marginTop: 28 }} />
        <Skeleton style={{ height: 52, marginTop: 28 }} />
      </div>
    </div>
  </div>
);

/** Lấy ngày/giờ gợi ý từ URL (?date=&time=) nếu hợp lệ */
const initialSlot = (params: URLSearchParams) => {
  const d = params.get('date') ?? '';
  const t = params.get('time') ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d) && ALL_SLOTS.includes(t) && !isSlotPast(d, t)) return { date: d, time: t };
  const date = firstBookableDate();
  return { date, time: getDefaultTime(date) };
};

const BookAppointment = () => {
  const { doctorId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [{ date, time }, setSlot] = useState(() => initialSlot(params));
  const [reason, setReason] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);

  // Lỗi hiện ở đầu form: cuộn tới để người dùng thấy (nút Đặt lịch nằm ở phiếu bên phải / cuối trang)
  useEffect(() => {
    if (!error || !errorRef.current) return;
    const r = errorRef.current.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight) errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    api
      .getDoctor(doctorId)
      .then((d) => !ignore && setDoctor(d))
      .catch((err: unknown) => !ignore && setError(errorMessage(err, 'Không tìm thấy bác sĩ này.')))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [doctorId]);

  const today = localToday();
  const dayChoices = [today, addDays(today, 1), addDays(today, 2), addDays(today, 3)];

  const pickDate = (d: string) => setSlot((s) => ({ date: d, time: isSlotPast(d, s.time) ? getDefaultTime(d) : s.time }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSlotPast(date, time)) {
      setError('Khung giờ này đã qua. Chọn một mốc giờ khác trên thước.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.bookAppointment({ doctor_id: Number(doctorId), date, time, reason: reason.trim() });
      // Sang "Lịch hẹn của tôi" và tự mở QR đặt cọc cho lịch vừa tạo
      navigate('/my-appointments', {
        state: {
          payAppointmentId: res?.appointment?.id,
          notice: { tone: 'success', text: 'Đã đặt lịch. Đặt cọc 20.000đ để lịch được xác nhận ngay.' }
        }
      });
    } catch (err) {
      const code = isApiError(err) ? err.code : '';
      if (code === 'slot_blocked') setError('Có người đang đặt đúng giờ này. Đợi vài giây rồi thử lại, hoặc chọn giờ khác.');
      else if (code === 'appointment_conflict') setError('Bác sĩ đã có lịch vào giờ này. Chọn giờ hoặc ngày khác.');
      else if (code === 'doctor_unavailable') setError('Bác sĩ đang tạm ngưng nhận lịch.');
      else if (isApiError(err) && err.details.datetime) setError(err.details.datetime);
      else setError(errorMessage(err, 'Chưa đặt được lịch. Kiểm tra lại thông tin rồi thử lại.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <BookingSkeleton />;

  const available = doctor ? isDoctorAvailable(doctor.available) : false;
  const slotValid = !isSlotPast(date, time);

  return (
    <div className="container page">
      <Link to={`/doctors/${doctorId}`} className="back-link">
        <Icon name="arrowLeft" size={16} /> Hồ sơ bác sĩ
      </Link>
      <header className="page-head">
        <h1>Đặt lịch khám</h1>
        <p className="lead">Chọn ngày, chọn một mốc giờ trên thước và mô tả ngắn tình trạng sức khoẻ.</p>
      </header>

      {doctor && !available && <Alert tone="warning">Bác sĩ đang tạm ngưng nhận lịch. Bạn có thể chọn bác sĩ khác.</Alert>}

      <div className="booking">
        <form id="booking-form" className="booking-form" onSubmit={handleSubmit}>
          <div ref={errorRef}>{error && <Alert key={error}>{error}</Alert>}</div>

          <fieldset className="booking-step">
            <legend>Ngày khám</legend>
            <div className="quickbook-days">
              {dayChoices.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="day-pill"
                  aria-pressed={d === date}
                  onClick={() => pickDate(d)}
                  disabled={submitting}
                >
                  <strong>{relativeDay(d)}</strong>
                  <span>{formatDateVN(d).slice(0, 5)}</span>
                </button>
              ))}
              <label className="day-pill day-pill-input">
                <span>Ngày khác</span>
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => e.target.value && pickDate(e.target.value)}
                  disabled={submitting}
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="booking-step">
            <legend>Giờ khám</legend>
            {/* key theo ngày: đổi ngày thì các mốc giờ hiện lại lần lượt */}
            <DayRuler key={date} date={date} value={time} onSelect={(t) => setSlot({ date, time: t })} disabled={submitting} />
          </fieldset>

          <fieldset className="booking-step">
            <legend>
              <label htmlFor="reason">Lý do khám</label>
            </legend>
            <textarea
              id="reason"
              className="input"
              rows={3}
              placeholder="Ví dụ: ho kéo dài 1 tuần, sốt nhẹ về chiều"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
            />
          </fieldset>
        </form>

        <aside className="slip" aria-label="Phiếu khám dự kiến">
          <p className="slip-title">Phiếu khám dự kiến</p>
          <p className="slip-time" aria-live="polite">
            <span key={slotValid ? time : 'none'} className="slip-flip">
              {slotValid ? time : '--:--'}
            </span>
          </p>
          <p className="slip-date">
            <span key={date} className="slip-flip">
              {relativeDay(date)}, {formatDateVN(date)}
            </span>
          </p>
          {doctor && (
            <div className="slip-doctor">
              <Avatar name={doctor.full_name} photo={getDoctorImage(doctor.id)} size={48} />
              <div>
                <strong>{doctor.full_name}</strong>
                <span>{doctor.specialty_name}</span>
              </div>
            </div>
          )}
          <dl className="slip-meta">
            <div>
              <dt>Bệnh nhân</dt>
              <dd>{user?.full_name}</dd>
            </div>
            <div>
              <dt>Đặt cọc</dt>
              <dd>20.000đ</dd>
            </div>
          </dl>
          <button
            type="submit"
            form="booking-form"
            className="btn btn-primary btn-lg btn-block"
            disabled={submitting || !doctor || !available || !slotValid}
          >
            {submitting ? (
              <>
                <span className="spinner spinner-sm" aria-hidden="true" /> Đang đặt lịch…
              </>
            ) : (
              'Đặt lịch'
            )}
          </button>
          <p className="slip-hint">Sau khi đặt, bạn quét mã QR để đặt cọc. Lịch được xác nhận ngay khi nhận tiền.</p>
        </aside>
      </div>
    </div>
  );
};

export default BookAppointment;
