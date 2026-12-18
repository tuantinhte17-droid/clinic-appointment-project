import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import DayRuler, { type RulerMark } from '../components/DayRuler';
import { Alert, Field, SkeletonList, Modal, StatusTag, Toast, type Notice } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, errorMessage } from '../services/api';
import { createSocket } from '../services/socket';
import type { Appointment, AppointmentChangedEvent, AppointmentStatus } from '../types';
import { STATUS_LABEL, STATUS_ORDER, countByStatus, isTimeReached, splitByTime } from '../utils/appointments';
import { addDays, formatDateVN, initialOf, localToday, relativeDay } from '../utils/datetime';

type Filter = AppointmentStatus | 'ALL';

const CHANGE_TEXT: Record<AppointmentChangedEvent['action'], string> = {
  cancelled: 'vừa bị bệnh nhân huỷ',
  updated: 'vừa được bệnh nhân đổi',
  reassigned: 'đã được chuyển sang bác sĩ khác',
  paid: 'đã được đặt cọc và tự xác nhận'
};

const DoctorDashboard = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [notice, setNotice] = useState<Notice>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [completing, setCompleting] = useState<Appointment | null>(null);
  const [agendaDay, setAgendaDay] = useState(localToday);

  const closeNotice = useCallback(() => setNotice(null), []);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      setAppointments((await api.getDoctorAppointments()) || []);
    } catch (err) {
      if (!silent) setError(errorMessage(err, 'Không tải được lịch khám.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const socket = createSocket();
    if (!socket) return undefined;
    socket.on('new_appt_created', () => {
      void load(true);
      setNotice({ tone: 'info', text: 'Có lịch hẹn mới vừa được đặt.' });
    });
    socket.on('appointment_changed', (e: AppointmentChangedEvent) => {
      void load(true);
      setNotice({ tone: 'info', text: `Lịch hẹn #${e.appointment_id} ${CHANGE_TEXT[e.action] ?? 'vừa thay đổi'}.` });
    });
    socket.on('connect', () => void load(true));
    return () => {
      socket.disconnect();
    };
  }, [load]);

  const setStatus = async (a: Appointment, status: AppointmentStatus) => {
    if (status === 'CANCELLED' && !window.confirm(`Từ chối lịch hẹn #${a.id} của ${a.patient_name}?`)) return;
    setUpdatingId(a.id);
    try {
      await api.updateAppointmentStatus(a.id, status);
      setAppointments((list) => list.map((x) => (x.id === a.id ? { ...x, status } : x)));
      setNotice({ tone: 'success', text: `Lịch hẹn #${a.id}: ${STATUS_LABEL[status].toLowerCase()}.` });
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err, 'Chưa cập nhật được trạng thái.') });
      void load(true);
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = useMemo(() => countByStatus(appointments), [appointments]);
  const { upcoming, past } = useMemo(
    () => splitByTime(filter === 'ALL' ? appointments : appointments.filter((a) => a.status === filter)),
    [appointments, filter]
  );

  // Lịch trong ngày đặt lên thước giờ
  const marks = useMemo(() => {
    const m: Record<string, RulerMark> = {};
    appointments
      .filter((a) => a.date === agendaDay && a.status !== 'CANCELLED')
      .forEach((a) => {
        m[a.time] = {
          label: initialOf(a.patient_name),
          title: `${a.time} – ${a.patient_name} (${STATUS_LABEL[a.status]})`,
          tone: a.status
        };
      });
    return m;
  }, [appointments, agendaDay]);
  const agendaCount = Object.keys(marks).length;
  const today = localToday();

  const renderRows = (title: string, list: Appointment[]) =>
    list.length > 0 && (
      <section className="appt-group">
        <h2 className="appt-group-title">
          {title} <span>{list.length}</span>
        </h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Giờ khám</th>
                <th scope="col">Bệnh nhân</th>
                <th scope="col">Lý do khám</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const busy = updatingId === a.id;
                const reached = isTimeReached(a);
                return (
                  <tr key={a.id}>
                    <td className="cell-when">
                      <strong>{a.time}</strong>
                      <span>
                        {relativeDay(a.date)}, {formatDateVN(a.date)}
                      </span>
                    </td>
                    <td>
                      <strong>{a.patient_name}</strong>
                      <span className="cell-sub">{a.patient_email}</span>
                      <span className="cell-sub">Mã #{a.id}</span>
                    </td>
                    <td className="cell-reason">{a.reason || '—'}</td>
                    <td>
                      <StatusTag status={a.status} />
                    </td>
                    <td className="cell-actions">
                      {a.status === 'PENDING' && (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setStatus(a, 'CONFIRMED')}>
                            Xác nhận
                          </button>
                          <button type="button" className="btn btn-danger-quiet btn-sm" disabled={busy} onClick={() => setStatus(a, 'CANCELLED')}>
                            Từ chối
                          </button>
                        </>
                      )}
                      {a.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busy || !reached}
                          title={reached ? undefined : 'Chỉ ghi kết quả khi đã tới giờ hẹn'}
                          onClick={() => setCompleting(a)}
                        >
                          {reached ? 'Ghi kết quả khám' : 'Chưa tới giờ'}
                        </button>
                      )}
                      {a.status === 'COMPLETED' && a.diagnosis && <span className="cell-sub">Chẩn đoán: {a.diagnosis}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );

  return (
    <div className="container page">
      <Toast notice={notice} onClose={closeNotice} />

      <header className="page-head">
        <h1>Lịch khám</h1>
        <p className="lead">
          {user?.full_name ? `${user.full_name}: d` : 'D'}uyệt lịch mới và ghi kết quả cho bệnh nhân đã khám.
        </p>
      </header>

      <section className="agenda" aria-labelledby="agenda-title">
        <div className="agenda-head">
          <h2 id="agenda-title">
            {relativeDay(agendaDay)}, {formatDateVN(agendaDay)}
            <span>{agendaCount ? `${agendaCount} lượt khám` : 'Chưa có lượt khám'}</span>
          </h2>
          <div className="quickbook-days" role="group" aria-label="Xem ngày">
            {[today, addDays(today, 1), addDays(today, 2)].map((d) => (
              <button key={d} type="button" className="day-pill day-pill-sm" aria-pressed={d === agendaDay} onClick={() => setAgendaDay(d)}>
                <strong>{relativeDay(d)}</strong>
              </button>
            ))}
          </div>
        </div>
        <DayRuler date={agendaDay} marks={marks} label={`Lịch khám ${formatDateVN(agendaDay)}`} />
        <ul className="agenda-legend" aria-label="Chú thích màu">
          <li className="tone-pending">Chờ xác nhận</li>
          <li className="tone-confirmed">Đã xác nhận</li>
          <li className="tone-completed">Đã khám</li>
        </ul>
      </section>

      {loading && <SkeletonList count={5} label="Đang tải lịch khám…" />}

      {!loading && error && (
        <Alert>
          {error}{' '}
          <button type="button" className="link-btn" onClick={() => load()}>
            Tải lại
          </button>
        </Alert>
      )}

      {!loading && !error && (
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
              <h2>{filter === 'ALL' ? 'Chưa có lịch hẹn nào' : `Không có lịch "${STATUS_LABEL[filter]}"`}</h2>
              <p>Khi bệnh nhân đặt lịch với bạn, lịch hẹn sẽ hiện ở đây ngay lập tức.</p>
            </div>
          ) : (
            <>
              {renderRows('Sắp tới', upcoming)}
              {renderRows('Đã qua', past)}
            </>
          )}
        </>
      )}

      <AnimatePresence>
        {completing && (
          <CompleteModal
            key={completing.id}
            appointment={completing}
            onClose={() => setCompleting(null)}
            onSaved={(diagnosis, prescription) => {
              setAppointments((list) =>
                list.map((x) => (x.id === completing.id ? { ...x, status: 'COMPLETED', diagnosis, prescription } : x))
              );
              setNotice({ tone: 'success', text: `Đã lưu kết quả khám cho ${completing.patient_name}.` });
              setCompleting(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

/* ---------------- Hộp thoại ghi kết quả khám ---------------- */

interface CompleteProps {
  appointment: Appointment;
  onClose: () => void;
  onSaved: (diagnosis: string, prescription: string) => void;
}

const CompleteModal = ({ appointment, onClose, onSaved }: CompleteProps) => {
  const [diagnosis, setDiagnosis] = useState(appointment.diagnosis || '');
  const [prescription, setPrescription] = useState(appointment.prescription || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.updateAppointmentStatus(appointment.id, 'COMPLETED', {
        diagnosis: diagnosis.trim(),
        prescription: prescription.trim()
      });
      onSaved(diagnosis.trim(), prescription.trim());
    } catch (err) {
      setError(errorMessage(err, 'Chưa lưu được kết quả khám.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Kết quả khám"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={saving}>
            Để sau
          </button>
          <button type="submit" form="complete-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu kết quả khám'}
          </button>
        </>
      }
    >
      <form id="complete-form" className="stack" onSubmit={submit}>
        <p className="muted">
          {appointment.patient_name}, {appointment.time} ngày {formatDateVN(appointment.date)}
          {appointment.reason ? ` – ${appointment.reason}` : ''}
        </p>
        {error && <Alert>{error}</Alert>}
        <Field label="Chẩn đoán" htmlFor="diagnosis">
          <input
            id="diagnosis"
            className="input"
            required
            placeholder="Ví dụ: Viêm họng cấp"
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
          />
        </Field>
        <Field label="Đơn thuốc, lời dặn" htmlFor="prescription">
          <textarea
            id="prescription"
            className="input"
            rows={4}
            placeholder="Ví dụ: Paracetamol 500mg, 2 lần/ngày. Uống nhiều nước ấm, tái khám sau 3 ngày."
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
};

export default DoctorDashboard;
