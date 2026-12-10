import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DayRuler from '../components/DayRuler';
import DoctorRow from '../components/DoctorRow';
import Footer, { CLINIC } from '../components/Footer';
import { Avatar, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Doctor } from '../types';
import {
  addDays,
  firstBookableDate,
  formatDateVN,
  getDefaultTime,
  isSlotPast,
  localToday,
  relativeDay
} from '../utils/datetime';
import { getDoctorImage, isDoctorAvailable } from '../utils/doctorImages';

const STEPS = [
  { title: 'Chọn bác sĩ', text: 'Lọc theo chuyên khoa hoặc tìm theo tên bác sĩ.' },
  { title: 'Chọn giờ trên thước', text: 'Ca sáng 08:00–10:30, ca chiều 14:00–16:30, mỗi lượt 30 phút.' },
  { title: 'Đặt cọc 50.000đ', text: 'Quét mã QR bằng app ngân hàng. Lịch được xác nhận ngay khi nhận tiền.' },
  { title: 'Đến khám', text: 'Có mặt trước 10–15 phút, đọc mã lịch hẹn ở quầy tiếp đón.' }
];

const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);

  const [specialty, setSpecialty] = useState<string>('');
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState(firstBookableDate);
  const [time, setTime] = useState(() => getDefaultTime(firstBookableDate()));

  useEffect(() => {
    api
      .getDoctors()
      .then((list) => setDoctors(list || []))
      .catch(() => setDoctors([]))
      .finally(() => setLoading(false));
  }, []);

  const bookable = useMemo(() => doctors.filter((d) => isDoctorAvailable(d.available)), [doctors]);
  const specialties = useMemo(() => Array.from(new Set(bookable.map((d) => d.specialty_name))), [bookable]);

  // Chọn sẵn chuyên khoa và bác sĩ đầu tiên khi có dữ liệu
  useEffect(() => {
    if (!specialty && specialties.length) setSpecialty(specialties[0]);
  }, [specialties, specialty]);

  const inSpecialty = bookable.filter((d) => d.specialty_name === specialty);
  const doctor = inSpecialty.find((d) => d.id === doctorId) ?? inSpecialty[0] ?? null;

  const today = localToday();
  const dayChoices = [today, addDays(today, 1), addDays(today, 2)];

  const pickDate = (d: string) => {
    setDate(d);
    if (isSlotPast(d, time)) setTime(getDefaultTime(d));
  };

  const goBook = () => {
    if (!doctor) return;
    navigate(`/book/${doctor.id}?date=${date}&time=${encodeURIComponent(time)}`);
  };

  const slotValid = !isSlotPast(date, time);

  return (
    <div className="home">
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <h1>Chọn giờ khám ngay trên trang này.</h1>
            <p className="lead">
              Chọn chuyên khoa, bác sĩ và một mốc giờ trên thước. Giữ chỗ bằng 50.000đ đặt cọc, nhận xác nhận ngay trên
              điện thoại.
            </p>
            <dl className="hero-facts">
              {CLINIC.hours.map((h) => (
                <div key={h.days}>
                  <dt>{h.days}</dt>
                  <dd>{h.time}</dd>
                </div>
              ))}
              <div>
                <dt>Địa chỉ</dt>
                <dd>{CLINIC.address}</dd>
              </div>
            </dl>
          </div>

          <div className="quickbook" aria-labelledby="quickbook-title">
            <h2 id="quickbook-title" className="sr-only">
              Đặt lịch nhanh
            </h2>
            {loading ? (
              <Loading message="Đang tải bác sĩ…" />
            ) : !doctor ? (
              <p className="muted">
                Chưa tải được danh sách bác sĩ. <Link to="/doctors">Mở trang bác sĩ</Link> để thử lại.
              </p>
            ) : (
              <>
                <div className="segmented" role="group" aria-label="Chuyên khoa">
                  {specialties.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={s === specialty}
                      onClick={() => {
                        setSpecialty(s);
                        setDoctorId(null);
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="quickbook-doctor">
                  <Avatar name={doctor.full_name} photo={getDoctorImage(doctor.id)} size={72} />
                  <div>
                    <p className="quickbook-name">{doctor.full_name}</p>
                    <p className="muted">
                      {doctor.specialty_name}, {doctor.experience || 0} năm kinh nghiệm
                    </p>
                    {inSpecialty.length > 1 && (
                      <select
                        className="input input-sm"
                        aria-label="Chọn bác sĩ khác trong chuyên khoa"
                        value={doctor.id}
                        onChange={(e) => setDoctorId(Number(e.target.value))}
                      >
                        {inSpecialty.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <Link to={`/doctors/${doctor.id}`} className="btn btn-quiet btn-sm">
                    Hồ sơ
                  </Link>
                </div>

                <div className="quickbook-days" role="group" aria-label="Ngày khám">
                  {dayChoices.map((d) => (
                    <button key={d} type="button" className="day-pill" aria-pressed={d === date} onClick={() => pickDate(d)}>
                      <strong>{relativeDay(d)}</strong>
                      <span>{formatDateVN(d).slice(0, 5)}</span>
                    </button>
                  ))}
                  <label className="day-pill day-pill-input">
                    <span>Ngày khác</span>
                    <input type="date" min={today} value={date} onChange={(e) => e.target.value && pickDate(e.target.value)} />
                  </label>
                </div>

                <DayRuler date={date} value={time} onSelect={setTime} />

                <div className="quickbook-foot">
                  <p>
                    {slotValid ? (
                      <>
                        <strong>{time}</strong>, {relativeDay(date).toLowerCase()} {formatDateVN(date)}
                      </>
                    ) : (
                      'Ngày này đã hết giờ khám, hãy chọn ngày khác.'
                    )}
                  </p>
                  <button type="button" className="btn btn-primary btn-lg" onClick={goBook} disabled={!slotValid}>
                    Tiếp tục đặt lịch
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Bốn bước để có một lịch khám</h2>
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {doctors.length > 0 && (
        <section className="section section-tint">
          <div className="container">
            <div className="section-head">
              <h2 className="section-title">Bác sĩ phụ trách từng chuyên khoa</h2>
              <Link to="/doctors" className="btn btn-quiet">
                Xem tất cả bác sĩ
              </Link>
            </div>
            <ul className="roster">
              {doctors.slice(0, 6).map((d) => (
                <DoctorRow key={d.id} doctor={d} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {!user && (
        <section className="section">
          <div className="container signup-band">
            <div>
              <h2>Lần đầu đặt khám ở Group 9?</h2>
              <p>Tạo tài khoản bệnh nhân bằng email, mất chưa tới một phút.</p>
            </div>
            <div className="signup-band-actions">
              <Link to="/register" className="btn btn-primary btn-lg">
                Tạo tài khoản
              </Link>
              <Link to="/login" className="btn btn-outline btn-lg">
                Đăng nhập
              </Link>
            </div>
          </div>
        </section>
      )}

      <Footer />
    </div>
  );
};

export default Home;
