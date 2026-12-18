import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import Icon from '../components/Icon';
import { Alert, Field, SkeletonList, Modal, StatusTag, Toast, type Notice } from '../components/ui';
import { api, errorMessage, isApiError } from '../services/api';
import type { Appointment, Doctor, Patient, Specialty } from '../types';
import { formatDateVN } from '../utils/datetime';
import { isDoctorAvailable } from '../utils/doctorImages';

type Tab = 'doctors' | 'patients' | 'appointments';

const AdminDashboard = () => {
  const [tab, setTab] = useState<Tab>('doctors');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const closeNotice = useCallback(() => setNotice(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docs, specs, pats, appts] = await Promise.all([
        api.getDoctors(),
        api.getSpecialties().catch(() => [] as Specialty[]),
        api.getAdminPatients().catch(() => [] as Patient[]),
        api.getAdminAppointments().catch(() => [] as Appointment[])
      ]);
      setDoctors(docs || []);
      setSpecialties(specs || []);
      setPatients(pats || []);
      setAppointments(appts || []);
    } catch (err) {
      setError(errorMessage(err, 'Không tải được dữ liệu quản trị.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async (d: Doctor) => {
    if (!window.confirm(`Xoá bác sĩ "${d.full_name}"? Hồ sơ và tài khoản đăng nhập của bác sĩ sẽ bị xoá.`)) return;
    setDeletingId(d.id);
    try {
      await api.deleteDoctor(d.id);
      setDoctors((list) => list.filter((x) => x.id !== d.id));
      setNotice({ tone: 'success', text: `Đã xoá bác sĩ "${d.full_name}".` });
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err, 'Chưa xoá được bác sĩ.') });
    } finally {
      setDeletingId(null);
    }
  };

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'doctors', label: 'Bác sĩ', count: doctors.length },
    { key: 'patients', label: 'Bệnh nhân', count: patients.length },
    { key: 'appointments', label: 'Lịch hẹn', count: appointments.length }
  ];

  return (
    <div className="container page">
      <Toast notice={notice} onClose={closeNotice} />

      <header className="page-head page-head-row">
        <div>
          <h1>Quản trị phòng khám</h1>
          <p className="lead">Bác sĩ, bệnh nhân và toàn bộ lịch hẹn.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} /> Thêm bác sĩ
        </button>
      </header>

      <div className="tabs" role="tablist" aria-label="Dữ liệu quản trị">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className="tab"
            onClick={() => setTab(t.key)}
          >
            <span className="tab-count">{t.count}</span>
            {t.label}
          </button>
        ))}
      </div>

      {loading && <SkeletonList count={5} label="Đang tải dữ liệu…" />}

      {!loading && error && (
        <Alert>
          {error}{' '}
          <button type="button" className="link-btn" onClick={load}>
            Tải lại
          </button>
        </Alert>
      )}

      {!loading && !error && tab === 'doctors' && (
        <div className="table-wrap" role="tabpanel">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Bác sĩ</th>
                <th scope="col">Chuyên khoa</th>
                <th scope="col">Liên hệ</th>
                <th scope="col">Kinh nghiệm</th>
                <th scope="col">Nhận lịch</th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {doctors.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.full_name}</strong>
                    <span className="cell-sub">Mã #{d.id}</span>
                  </td>
                  <td>{d.specialty_name}</td>
                  <td>
                    {d.email}
                    <span className="cell-sub">{d.phone || 'Chưa có số điện thoại'}</span>
                  </td>
                  <td className="num">{d.experience || 0} năm</td>
                  <td>{isDoctorAvailable(d.available) ? 'Đang nhận' : 'Tạm ngưng'}</td>
                  <td className="cell-actions">
                    <button
                      type="button"
                      className="btn btn-danger-quiet btn-sm"
                      onClick={() => handleDelete(d)}
                      disabled={deletingId === d.id}
                    >
                      <Icon name="trash" size={15} /> {deletingId === d.id ? 'Đang xoá…' : 'Xoá'}
                    </button>
                  </td>
                </tr>
              ))}
              {doctors.length === 0 && (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Chưa có bác sĩ nào. Bấm "Thêm bác sĩ" để tạo hồ sơ đầu tiên.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && tab === 'patients' && (
        <div className="table-wrap" role="tabpanel">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Bệnh nhân</th>
                <th scope="col">Email</th>
                <th scope="col">Ngày đăng ký</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.full_name}</strong>
                    <span className="cell-sub">Mã #{p.id}</span>
                  </td>
                  <td>{p.email}</td>
                  <td className="num">{p.created_at ? new Date(p.created_at).toLocaleDateString('vi-VN') : '—'}</td>
                </tr>
              ))}
              {patients.length === 0 && (
                <tr>
                  <td colSpan={3} className="table-empty">
                    Chưa có bệnh nhân nào đăng ký.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && tab === 'appointments' && (
        <div className="table-wrap" role="tabpanel">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Giờ khám</th>
                <th scope="col">Bệnh nhân</th>
                <th scope="col">Bác sĩ</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((a) => (
                <tr key={a.id}>
                  <td className="cell-when">
                    <strong>{a.time}</strong>
                    <span>{formatDateVN(a.date)}</span>
                  </td>
                  <td>
                    <strong>{a.patient_name}</strong>
                    <span className="cell-sub">{a.patient_email}</span>
                  </td>
                  <td>
                    {a.doctor_name}
                    <span className="cell-sub">{a.specialty_name}</span>
                  </td>
                  <td>
                    <StatusTag status={a.status} />
                    <span className="cell-sub">Mã #{a.id}</span>
                  </td>
                </tr>
              ))}
              {appointments.length === 0 && (
                <tr>
                  <td colSpan={4} className="table-empty">
                    Chưa có lịch hẹn nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {adding && (
          <AddDoctorModal
            specialties={specialties}
            onClose={() => setAdding(false)}
            onCreated={(name) => {
              setAdding(false);
              setTab('doctors');
              setNotice({ tone: 'success', text: `Đã tạo tài khoản và hồ sơ cho ${name}.` });
              void load();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

/* ---------------- Hộp thoại thêm bác sĩ ---------------- */

interface AddDoctorProps {
  specialties: Specialty[];
  onClose: () => void;
  onCreated: (name: string) => void;
}

const AddDoctorModal = ({ specialties, onClose, onCreated }: AddDoctorProps) => {
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    specialty_id: specialties[0] ? String(specialties[0].id) : '',
    phone: '',
    experience: '1',
    description: ''
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    if (error) setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) {
      setError('Mật khẩu cần ít nhất 6 ký tự.');
      return;
    }
    setSaving(true);
    try {
      await api.createDoctor({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        specialty_id: Number(form.specialty_id),
        phone: form.phone.trim(),
        experience: Number(form.experience || 0),
        description: form.description.trim()
      });
      onCreated(form.full_name.trim());
    } catch (err) {
      setError(
        isApiError(err) && err.code === 'email_exists'
          ? 'Email này đã có tài khoản. Dùng email khác.'
          : errorMessage(err, 'Chưa thêm được bác sĩ.')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Thêm bác sĩ"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={saving}>
            Huỷ
          </button>
          <button type="submit" form="add-doctor-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang thêm…' : 'Thêm bác sĩ'}
          </button>
        </>
      }
    >
      <form id="add-doctor-form" className="stack" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="Họ và tên" htmlFor="full_name">
            <input id="full_name" name="full_name" className="input" required placeholder="BS. CKII Nguyễn Văn B" value={form.full_name} onChange={onChange} />
          </Field>
          <Field label="Chuyên khoa" htmlFor="specialty_id">
            <select id="specialty_id" name="specialty_id" className="input" required value={form.specialty_id} onChange={onChange}>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Email đăng nhập" htmlFor="email">
            <input id="email" name="email" type="email" className="input" required placeholder="bacsi.b@clinic.com" value={form.email} onChange={onChange} />
          </Field>
          <Field label="Mật khẩu khởi tạo" htmlFor="password" hint="Ít nhất 6 ký tự">
            <input id="password" name="password" type="password" className="input" required value={form.password} onChange={onChange} />
          </Field>
          <Field label="Số điện thoại" htmlFor="phone">
            <input id="phone" name="phone" type="tel" className="input" placeholder="0901234567" value={form.phone} onChange={onChange} />
          </Field>
          <Field label="Số năm kinh nghiệm" htmlFor="experience">
            <input id="experience" name="experience" type="number" min={0} className="input" value={form.experience} onChange={onChange} />
          </Field>
        </div>
        <Field label="Giới thiệu chuyên môn" htmlFor="description">
          <textarea
            id="description"
            name="description"
            rows={3}
            className="input"
            placeholder="Bằng cấp, lĩnh vực chuyên sâu…"
            value={form.description}
            onChange={onChange}
          />
        </Field>
      </form>
    </Modal>
  );
};

export default AdminDashboard;
