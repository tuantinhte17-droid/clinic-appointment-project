import { CalendarDays, Clock, MapPin, UserRound } from 'lucide-react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DayRuler from '@/components/DayRuler';
import DoctorRow from '@/components/DoctorRow';
import Footer, { CLINIC } from '@/components/Footer';
import { Avatar, Loading } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { api } from '@/services/api';
import type { Doctor } from '@/types';
import {
  addDays,
  firstBookableDate,
  formatDateVN,
  getDefaultTime,
  isSlotPast,
  localToday,
  relativeDay
} from '@/utils/datetime';
import { getDoctorImage, isDoctorAvailable } from '@/utils/doctorImages';

const STEPS = [
  { title: 'Chọn bác sĩ', text: 'Lọc theo chuyên khoa hoặc tìm theo tên bác sĩ.' },
  { title: 'Chọn giờ trên thước', text: 'Ca sáng 08:00–10:30, ca chiều 14:00–16:30, mỗi lượt 30 phút.' },
  { title: 'Đặt cọc 50.000đ', text: 'Quét mã QR bằng app ngân hàng. Lịch được xác nhận ngay khi nhận tiền.' },
  { title: 'Đến khám', text: 'Có mặt trước 10–15 phút, đọc mã lịch hẹn ở quầy tiếp đón.' }
];

const fieldLabel = 'mb-2 block text-sm font-medium text-muted-foreground';

const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion() ?? false;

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

  // Chọn sẵn chuyên khoa đầu tiên khi có dữ liệu
  useEffect(() => {
    if (!specialty && specialties.length) setSpecialty(specialties[0]);
  }, [specialties, specialty]);

  const inSpecialty = bookable.filter((d) => d.specialty_name === specialty);
  const doctor = inSpecialty.find((d) => d.id === doctorId) ?? inSpecialty[0] ?? null;

  const today = localToday();
  const dayChoices = [today, addDays(today, 1), addDays(today, 2)];
  const customDate = !dayChoices.includes(date);

  const pickDate = (d: string) => {
    setDate(d);
    if (isSlotPast(d, time)) setTime(getDefaultTime(d));
  };

  const goBook = () => {
    if (!doctor) return;
    navigate(`/book/${doctor.id}?date=${date}&time=${encodeURIComponent(time)}`);
  };

  const slotValid = !isSlotPast(date, time);

  // Một chuỗi chuyển động duy nhất khi tải trang: chữ hiện lần lượt, logo 3D nổi lên
  const intro: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduceMotion ? 0 : 0.08 } }
  };
  const rise: Variants = {
    hidden: reduceMotion ? { opacity: 1 } : { opacity: 0, y: 18 },
    show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.2, 0.7, 0.2, 1] } }
  };

  return (
    <div className="bg-background font-sans text-foreground">
      {/* ---------- Hero ---------- */}
      <section className="relative isolate overflow-hidden pb-32 pt-14 lg:min-h-[620px] lg:pb-44 lg:pt-24">
        {/* Ảnh phòng khám làm nền, mờ dần sang trái để nối vào phần chữ.
            Có ảnh chụp phòng khám thật thì thay file public/images/clinic-hero.jpg (ảnh ngang, rộng ~2000px). */}
        <motion.img
          src="/images/clinic-hero.jpg"
          alt=""
          aria-hidden="true"
          initial={reduceMotion ? false : { opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: [0.2, 0.7, 0.2, 1] }}
          className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-[70%_center] lg:w-[68%]"
        />
        {/* Lớp phủ: điện thoại phủ đều cho dễ đọc; màn rộng chuyển màu từ trái sang phải */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-background/85 lg:bg-transparent lg:bg-[linear-gradient(90deg,var(--background)_0%,var(--background)_34%,rgb(242_246_249/0.75)_52%,rgb(242_246_249/0)_80%)]"
        />
        {/* Mờ dần xuống dưới để khung đặt lịch nổi lên liền mạch */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-[linear-gradient(to_top,var(--background),transparent)]"
        />

        <div className="container">
          <motion.div variants={intro} initial="hidden" animate="show" className="max-w-2xl">
            <motion.p variants={rise} className="mb-5 text-base font-medium text-care">
              {CLINIC.name}
            </motion.p>
            <motion.h1
              variants={rise}
              className="max-w-[14ch] text-[clamp(2.5rem,5.6vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-ink"
            >
              Chọn giờ khám ngay trên trang này.
            </motion.h1>
            <motion.p variants={rise} className="mt-6 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
              Chọn chuyên khoa, bác sĩ và một mốc giờ trên thước. Giữ chỗ bằng 50.000đ đặt cọc, nhận xác nhận ngay
              trên điện thoại.
            </motion.p>

            <motion.dl variants={rise} className="mt-9 grid max-w-xl gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
              {CLINIC.hours.map((h) => (
                <div key={h.days} className="flex gap-3">
                  <Clock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                  <div>
                    <dt className="text-muted-foreground">{h.days}</dt>
                    <dd className="font-medium text-ink">{h.time}</dd>
                  </div>
                </div>
              ))}
              <div className="flex gap-3 sm:col-span-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                <div>
                  <dt className="text-muted-foreground">Địa chỉ</dt>
                  <dd className="font-medium text-ink">{CLINIC.address}</dd>
                </div>
              </div>
            </motion.dl>
          </motion.div>
        </div>
      </section>

      {/* ---------- Đặt lịch nhanh: tấm duy nhất nổi lên trên hero ---------- */}
      <section aria-labelledby="quickbook-title" className="relative z-10 -mt-20 lg:-mt-28">
        <div className="container">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[0_30px_70px_-30px_rgba(14,42,71,0.35)] sm:p-8">
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="quickbook-title" className="text-2xl font-semibold tracking-tight text-ink">
                Đặt lịch nhanh
              </h2>
              <Link to="/doctors" className="text-sm font-medium text-brand hover:underline">
                Xem toàn bộ bác sĩ
              </Link>
            </div>

            {loading ? (
              <Loading message="Đang tải bác sĩ…" />
            ) : !doctor ? (
              <p className="text-muted-foreground">
                Chưa tải được danh sách bác sĩ.{' '}
                <Link to="/doctors" className="text-brand underline">
                  Mở trang bác sĩ
                </Link>{' '}
                để thử lại.
              </p>
            ) : (
              <>
                <div className="grid gap-8 lg:grid-cols-2">
                  {/* Chuyên khoa + bác sĩ */}
                  <div>
                    <span id="qb-specialty" className={fieldLabel}>
                      Chuyên khoa
                    </span>
                    <ToggleGroup
                      type="single"
                      aria-labelledby="qb-specialty"
                      value={specialty}
                      onValueChange={(v) => {
                        if (!v) return;
                        setSpecialty(v);
                        setDoctorId(null);
                      }}
                    >
                      {specialties.map((s) => (
                        <ToggleGroupItem key={s} value={s}>
                          {s}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>

                    <div className="mt-5 flex items-center gap-4 rounded-xl bg-muted p-3">
                      <Avatar
                        name={doctor.full_name}
                        photo={getDoctorImage(doctor.id)}
                        size={64}
                        className="!rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        {inSpecialty.length > 1 ? (
                          <Select value={String(doctor.id)} onValueChange={(v) => setDoctorId(Number(v))}>
                            <SelectTrigger aria-label="Chọn bác sĩ trong chuyên khoa" className="font-medium">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {inSpecialty.map((d) => (
                                <SelectItem key={d.id} value={String(d.id)}>
                                  {d.full_name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="truncate font-semibold text-ink">{doctor.full_name}</p>
                        )}
                        <p className="mt-1 text-sm text-muted-foreground">
                          {doctor.experience || 0} năm kinh nghiệm
                        </p>
                      </div>
                      <Button asChild variant="ghost" size="sm" className="shrink-0">
                        <Link to={`/doctors/${doctor.id}`}>
                          <UserRound aria-hidden="true" />
                          Hồ sơ
                        </Link>
                      </Button>
                    </div>
                  </div>

                  {/* Ngày khám */}
                  <div>
                    <span id="qb-day" className={fieldLabel}>
                      Ngày khám
                    </span>
                    <div role="group" aria-labelledby="qb-day" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {dayChoices.map((d) => (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={d === date}
                          onClick={() => pickDate(d)}
                          className={cn(
                            'flex cursor-pointer flex-col items-start rounded-lg border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40',
                            d === date
                              ? 'border-primary bg-accent text-accent-foreground'
                              : 'border-border bg-card hover:border-input'
                          )}
                        >
                          <span className="text-sm font-semibold">{relativeDay(d)}</span>
                          <span className="text-xs text-muted-foreground">{formatDateVN(d).slice(0, 5)}</span>
                        </button>
                      ))}
                      <label
                        className={cn(
                          'relative flex cursor-pointer flex-col items-start rounded-lg border px-3 py-2.5 transition-colors focus-within:ring-[3px] focus-within:ring-ring/40',
                          customDate ? 'border-primary bg-accent text-accent-foreground' : 'border-border hover:border-input'
                        )}
                      >
                        <span className="whitespace-nowrap text-sm font-semibold">Ngày khác</span>
                        <span className="text-xs text-muted-foreground">
                          {customDate ? (
                            formatDateVN(date).slice(0, 5)
                          ) : (
                            <CalendarDays className="mt-0.5 size-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <input
                          type="date"
                          min={today}
                          value={date}
                          aria-label="Chọn ngày khám khác"
                          onChange={(e) => e.target.value && pickDate(e.target.value)}
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="mt-8">
                  <DayRuler date={date} value={time} onSelect={setTime} />
                </div>

                <div className="mt-6 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-muted-foreground" aria-live="polite">
                    {slotValid ? (
                      <>
                        Lịch của bạn: <strong className="text-lg text-ink">{time}</strong>,{' '}
                        {relativeDay(date).toLowerCase()} {formatDateVN(date)} với {doctor.full_name}
                      </>
                    ) : (
                      'Ngày này đã hết giờ khám, hãy chọn ngày khác.'
                    )}
                  </p>
                  <Button size="lg" onClick={goBook} disabled={!slotValid}>
                    Tiếp tục đặt lịch
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Quy trình: một chuỗi thật nên đánh số ---------- */}
      <section className="py-20 lg:py-28">
        <div className="container">
          <h2 className="text-3xl font-semibold tracking-tight text-ink">Bốn bước để có một lịch khám</h2>
          <ol className="relative mt-12 grid gap-10 md:grid-cols-4 md:gap-6">
            {/* Đường nối các bước */}
            <span aria-hidden="true" className="absolute left-5 right-5 top-5 hidden h-px bg-input md:block" />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative">
                <span
                  className={cn(
                    'relative grid size-10 place-items-center rounded-full border-2 bg-background text-sm font-semibold',
                    i === STEPS.length - 1 ? 'border-care text-care' : 'border-brand text-brand'
                  )}
                >
                  {i + 1}
                </span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 max-w-[32ch] text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Bác sĩ ---------- */}
      {doctors.length > 0 && (
        <section className="border-y border-border bg-mist/40 py-20">
          <div className="container">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-3xl font-semibold tracking-tight text-ink">
                Bác sĩ phụ trách từng chuyên khoa
              </h2>
              <Button asChild variant="outline">
                <Link to="/doctors">Xem tất cả bác sĩ</Link>
              </Button>
            </div>
            <ul className="roster">
              {doctors.slice(0, 6).map((d) => (
                <DoctorRow key={d.id} doctor={d} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ---------- Mời đăng ký ---------- */}
      {!user && (
        <section className="py-20">
          <div className="container">
            <div className="flex flex-col gap-8 rounded-3xl bg-brand-deep px-8 py-12 text-white md:flex-row md:items-center md:justify-between md:px-14">
              <div>
                <h2 className="text-3xl font-semibold tracking-tight">Lần đầu đặt khám ở Tình Dũng?</h2>
                <p className="mt-3 text-lg text-white/75">Tạo tài khoản bệnh nhân bằng email, mất chưa tới một phút.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-white text-brand-deep hover:bg-mist">
                  <Link to="/register">Tạo tài khoản</Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
                >
                  <Link to="/login">Đăng nhập</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      <Footer />
    </div>
  );
};

export default Home;
