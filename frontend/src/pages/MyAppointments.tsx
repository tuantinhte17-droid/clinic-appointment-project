import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AppointmentCard from '../components/AppointmentCard';
import DayRuler from '../components/DayRuler';
import PaymentModal from '../components/PaymentModal';
import { Alert, Field, SkeletonList, Modal, Toast, type Notice } from '../components/ui';
import { api, errorMessage, isApiError } from '../services/api';
import { createSocket } from '../services/socket';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentUpdatedEvent,
  Doctor,
  PaymentSuccessEvent
} from '../types';
import { STATUS_LABEL, STATUS_ORDER, countByStatus, splitByTime } from '../utils/appointments';
import { formatDateVN, formatVND, getDefaultTime, isSlotPast, localToday } from '../utils/datetime';
import { isDoctorAvailable } from '../utils/doctorImages';

type Filter = AppointmentStatus | 'ALL';

interface NavState {
  payAppointmentId?: number;
  notice?: Notice;
}

/**
 * Đọc kết quả VNPay khi được chuyển về từ /api/payment/vnpay/return:
 *   ?payment=success|failed|invalid&appointment=<id>&code=<vnp_ResponseCode>
 * Chỉ để hiển thị; trạng thái thật lấy từ API (do IPN cập nhật).
 */
const paymentResultNotice = (search: string): Notice => {
  const params = new URLSearchParams(search);
  const result = params.get('payment');
  if (!result) return null;
  const apptId = params.get('appointment');
  const label = apptId ? ` cho lịch hẹn #${apptId}` : '';
  if (result === 'success') {
    return { tone: 'success', text: `Đặt cọc${label} thành công. Lịch đã được xác nhận.` };
  }
  if (params.get('code') === '24') {
    return { tone: 'info', text: `Bạn đã huỷ thanh toán${label}. Có thể đặt cọc lại bất cứ lúc nào.` };
  }
  return { tone: 'danger', text: `Thanh toán${label} không thành công. Vui lòng thử lại.` };
};

const MyAppointments = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const navState = (location.state as NavState | null) ?? {};

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [notice, setNotice] = useState<Notice>(
    () => paymentResultNotice(location.search) ?? navState.notice ?? null
  );
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  // Lưu id thay vì object để hộp thoại luôn đọc status mới nhất
  const [payingId, setPayingId] = useState<number | null>(navState.payAppointmentId ?? null);
  const [editing, setEditing] = useState<Appointment | null>(null);

  const closeNotice = useCallback(() => setNotice(null), []);

  // Xoá state điều hướng và query kết quả VNPay để F5 không hiện lại thông báo
  useEffect(() => {
    if (location.state || location.search) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      setAppointments((await api.getMyAppointments()) || []);
    } catch (err) {
      if (!silent) setError(errorMessage(err, 'Không tải được lịch hẹn của bạn.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const refreshSilently = useCallback(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    void load();
    const socket = createSocket();
    if (!socket) return undefined;

    // Bác sĩ xác nhận / huỷ / ghi kết quả khám
    socket.on('appointment_updated', (e: AppointmentUpdatedEvent) => {
      setAppointments((list) =>
        list.map((a) =>
          a.id === e.appointment_id
            ? { ...a, status: e.status, diagnosis: e.diagnosis ?? a.diagnosis, prescription: e.prescription ?? a.prescription }
            : a
        )
      );
      setNotice({ tone: 'info', text: `Lịch hẹn #${e.appointment_id} chuyển sang "${STATUS_LABEL[e.status]}".` });
    });

    // IPN VNPay báo đã thanh toán -> lịch CONFIRMED
    socket.on('payment_success', (e: PaymentSuccessEvent) => {
      setAppointments((list) =>
        list.map((a) => (a.id === e.appointment_id ? { ...a, status: e.status || 'CONFIRMED' } : a))
      );
      setNotice({
        tone: 'success',
        text: `Đã nhận ${formatVND(e.amount)} đặt cọc cho lịch hẹn #${e.appointment_id}. Lịch đã được xác nhận.`
      });
    });

    // Kết nối lại -> đồng bộ để không lỡ sự kiện
    socket.on('connect', refreshSilently);
    return () => {
      socket.disconnect();
    };
  }, [load, refreshSilently]);

  const handleCancel = async (a: Appointment) => {
    if (!window.confirm(`Huỷ lịch hẹn #${a.id} lúc ${a.time} ngày ${formatDateVN(a.date)}?`)) return;
    setCancellingId(a.id);
    try {
      await api.cancelAppointment(a.id); // 204 – huỷ mềm
      setAppointments((list) => list.map((x) => (x.id === a.id ? { ...x, status: 'CANCELLED' } : x)));
      setNotice({ tone: 'success', text: `Đã huỷ lịch hẹn #${a.id}.` });
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err, 'Chưa huỷ được lịch hẹn.') });
    } finally {
      setCancellingId(null);
    }
  };

  const counts = useMemo(() => countByStatus(appointments), [appointments]);
  const { upcoming, past } = useMemo(
    () => splitByTime(filter === 'ALL' ? appointments : appointments.filter((a) => a.status === filter)),
    [appointments, filter]
  );
  const paying = payingId ? appointments.find((a) => a.id === payingId) ?? null : null;

  const renderList = (title: string, list: Appointment[]) =>
    list.length > 0 && (
      <section className="appt-group">
        <h2 className="appt-group-title">
          {title} <span>{list.length}</span>
        </h2>
        <div className="appt-list">
          {list.map((a) => (
            <AppointmentCard
              key={a.id}
              appointment={a}
              onPay={(x) => setPayingId(x.id)}
              onEdit={setEditing}
              onCancel={handleCancel}
              busy={cancellingId === a.id}
            />
          ))}
        </div>
      </section>
    );

  return (
    <div className="container page">
      <Toast notice={notice} onClose={closeNotice} />

      <header className="page-head page-head-row">
        <div>
          <h1>Lịch hẹn của tôi</h1>
          <p className="lead">Theo dõi trạng thái, đặt cọc và đổi lịch khám.</p>
        </div>
        <Link to="/doctors" className="btn btn-primary">
          Đặt lịch mới
        </Link>
      </header>

      {loading && <SkeletonList count={3} label="Đang tải lịch hẹn…" />}

      {!loading && error && (
        <Alert>
          {error}{' '}
          <button type="button" className="link-btn" onClick={() => load()}>
            Tải lại
          </button>
        </Alert>
      )}

      {!loading && !error && appointments.length === 0 && (
        <div className="empty">
          <h2>Bạn chưa có lịch hẹn nào</h2>
          <p>Chọn một bác sĩ và một mốc giờ để tạo lịch khám đầu tiên.</p>
          <Link to="/doctors" className="btn btn-primary">
            Chọn bác sĩ
          </Link>
        </div>
      )}

      {!loading && !error && appointments.length > 0 && (
        <>
          <div className="segmented segmented-counts" role="group" aria-label="Lọc theo trạng thái">
            {(['ALL', ...STATUS_ORDER] as Filter[]).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === 'ALL' ? 'Tất cả' : STATUS_LABEL[f]} <span>{counts[f]}</span>
              </button>
            ))}
          </div>

          {upcoming.length + past.length === 0 ? (
            <div className="empty">
              <h2>Không có lịch hẹn ở trạng thái này</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setFilter('ALL')}>
                Xem tất cả ({counts.ALL})
              </button>
            </div>
          ) : (
            <>
              {renderList('Sắp tới', upcoming)}
              {renderList('Đã qua', past)}
            </>
          )}
        </>
      )}

      <AnimatePresence>
        {editing && (
          <RescheduleModal
            key={editing.id}
            appointment={editing}
            onClose={() => setEditing(null)}
            onSaved={(updated) => {
              // Giữ các field không có trong phản hồi PATCH
              setAppointments((list) => list.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
              setEditing(null);
              setNotice({ tone: 'success', text: `Đã đổi lịch hẹn #${updated.id} sang ${updated.time} ngày ${formatDateVN(updated.date)}.` });
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {paying && <PaymentModal key={paying.id} appointment={paying} onClose={() => setPayingId(null)} onRefresh={refreshSilently} />}
      </AnimatePresence>
    </div>
  );
};

/* ---------------- Hộp thoại đổi lịch ---------------- */

interface RescheduleProps {
  appointment: Appointment;
  onClose: () => void;
  onSaved: (a: Appointment) => void;
}

const RescheduleModal = ({ appointment, onClose, onSaved }: RescheduleProps) => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState(String(appointment.doctor_id));
  const [date, setDate] = useState(appointment.date);
  const [time, setTime] = useState(appointment.time);
  const [reason, setReason] = useState(appointment.reason || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getDoctors()
      .then((list) => setDoctors((list || []).filter((d) => isDoctorAvailable(d.available) || d.id === appointment.doctor_id)))
      .catch(() => setDoctors([]));
  }, [appointment.doctor_id]);

  const pickDate = (d: string) => {
    setDate(d);
    if (isSlotPast(d, time)) setTime(getDefaultTime(d));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSlotPast(date, time)) {
      setError('Khung giờ này đã qua. Chọn một mốc giờ khác.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.updateAppointment(appointment.id, {
        doctor_id: Number(doctorId),
        date,
        time,
        reason: reason.trim()
      });
      onSaved(res.appointment);
    } catch (err) {
      const code = isApiError(err) ? err.code : '';
      if (code === 'slot_blocked') setError('Có người đang đặt đúng giờ này. Đợi vài giây rồi thử lại.');
      else if (code === 'appointment_conflict') setError('Bác sĩ đã có lịch vào giờ này. Chọn giờ hoặc ngày khác.');
      else if (isApiError(err) && err.details.datetime) setError(err.details.datetime);
      else setError(errorMessage(err, 'Chưa đổi được lịch hẹn.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Đổi lịch hẹn #${appointment.id}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={saving}>
            Giữ lịch cũ
          </button>
          <button type="submit" form="reschedule-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang đổi lịch…' : `Đổi sang ${time}, ${formatDateVN(date)}`}
          </button>
        </>
      }
    >
      <form id="reschedule-form" onSubmit={submit} className="stack">
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="Bác sĩ" htmlFor="edit-doctor">
            <select
              id="edit-doctor"
              className="input"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              disabled={saving || doctors.length === 0}
            >
              {doctors.length === 0 ? (
                <option value={appointment.doctor_id}>{appointment.doctor_name}</option>
              ) : (
                doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} – {d.specialty_name}
                  </option>
                ))
              )}
            </select>
          </Field>
          <Field label="Ngày khám" htmlFor="edit-date">
            <input
              id="edit-date"
              type="date"
              className="input"
              min={localToday()}
              value={date}
              onChange={(e) => e.target.value && pickDate(e.target.value)}
              disabled={saving}
              required
            />
          </Field>
        </div>
        <DayRuler date={date} value={time} onSelect={setTime} disabled={saving} />
        <Field label="Lý do khám" htmlFor="edit-reason">
          <textarea
            id="edit-reason"
            className="input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={saving}
          />
        </Field>
      </form>
    </Modal>
  );
};

export default MyAppointments;
