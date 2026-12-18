import { CalendarDays, Clock, Phone, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DayRuler from '@/components/DayRuler';
import { Avatar, Loading } from '@/components/ui';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CLINIC, telHref } from '@/data/clinic';
import { cn } from '@/lib/utils';
import type { Doctor } from '@/types';
import { addDays, firstBookableDate, formatDateVN, getDefaultTime, isSlotPast, localToday, relativeDay } from '@/utils/datetime';
import { getDoctorImage, isDoctorAvailable } from '@/utils/doctorImages';

const fieldLabel = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground';

/** Khối "Đặt lịch khám" trên trang chủ: chọn chuyên khoa, bác sĩ, ngày, giờ rồi chuyển sang trang xác nhận. */
const QuickBooking = ({ doctors, loading }: { doctors: Doctor[]; loading: boolean }) => {
  const navigate = useNavigate();

  const bookable = useMemo(() => doctors.filter((d) => isDoctorAvailable(d.available)), [doctors]);
  const specialties = useMemo(() => Array.from(new Set(bookable.map((d) => d.specialty_name))), [bookable]);

  const [specialty, setSpecialty] = useState('');
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState(firstBookableDate);
  const [time, setTime] = useState(() => getDefaultTime(firstBookableDate()));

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

  const slotValid = !isSlotPast(date, time);

  const goBook = () => {
    if (!doctor || !slotValid) return;
    navigate(`/book/${doctor.id}?date=${date}&time=${encodeURIComponent(time)}`);
  };

  return (
    <section id="dat-lich" aria-labelledby="dat-lich-title" className="relative isolate scroll-mt-20 overflow-hidden bg-brand py-14 lg:py-20">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(white_2px,transparent_2px),linear-gradient(90deg,white_2px,transparent_2px)] [background-size:48px_48px]"
      />

      <div className="container max-w-[1000px]">
        {/* Tiêu đề + thông tin ngắn trên một dòng */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 text-white">
          <div>
            <p className="mb-1 text-sm font-semibold uppercase tracking-[0.16em] text-white/75">Đặt lịch trực tuyến</p>
            <h2 id="dat-lich-title" className="text-[clamp(1.6rem,3vw,2.25rem)] font-bold uppercase leading-tight text-white">
              Đặt lịch khám
            </h2>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/85">
            <li className="flex items-center gap-2">
              <Clock className="size-4" aria-hidden="true" /> 08:00–10:30, 14:00–16:30
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4" aria-hidden="true" /> Xác nhận khi đặt cọc VNPay
            </li>
            <li>
              <a href={telHref} className="flex items-center gap-2 font-semibold text-white hover:text-white hover:underline">
                <Phone className="size-4" aria-hidden="true" /> {CLINIC.hotline}
              </a>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.5)] sm:p-6">
          {loading ? (
            <Loading message="Đang tải danh sách bác sĩ…" />
          ) : !doctor ? (
            <p className="text-muted-foreground">
              Chưa tải được danh sách bác sĩ. Gọi <a href={telHref}>{CLINIC.hotline}</a> để đặt lịch, hoặc{' '}
              <Link to="/doctors">mở trang bác sĩ</Link> để thử lại.
            </p>
          ) : (
            <>
              {/* Hàng chọn: chuyên khoa | bác sĩ | ngày */}
              <div className="grid gap-4 md:grid-cols-[1fr_1fr_1.4fr]">
                <div>
                  <span id="qb-specialty" className={fieldLabel}>
                    Chuyên khoa
                  </span>
                  <Select
                    value={specialty}
                    onValueChange={(v) => {
                      setSpecialty(v);
                      setDoctorId(null);
                    }}
                  >
                    <SelectTrigger aria-labelledby="qb-specialty" className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {specialties.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <span id="qb-doctor" className={fieldLabel}>
                    Bác sĩ
                  </span>
                  <Select value={String(doctor.id)} onValueChange={(v) => setDoctorId(Number(v))}>
                    <SelectTrigger aria-labelledby="qb-doctor" className="h-10 w-full">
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
                </div>
                <div>
                  <span id="qb-day" className={fieldLabel}>
                    Ngày khám
                  </span>
                  <div role="group" aria-labelledby="qb-day" className="grid h-10 grid-cols-4 gap-1 rounded-md bg-muted p-1">
                    {dayChoices.map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={d === date}
                        title={formatDateVN(d)}
                        onClick={() => pickDate(d)}
                        className={cn(
                          'cursor-pointer truncate rounded px-1 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50',
                          d === date ? 'bg-white text-brand shadow-sm' : 'text-muted-foreground hover:text-ink'
                        )}
                      >
                        {relativeDay(d)}
                      </button>
                    ))}
                    <label
                      className={cn(
                        'relative flex cursor-pointer items-center justify-center gap-1 rounded px-1 text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-ring/50',
                        customDate ? 'bg-white text-brand shadow-sm' : 'text-muted-foreground hover:text-ink'
                      )}
                    >
                      <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                      {customDate ? formatDateVN(date).slice(0, 5) : 'Khác'}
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

              <div className="mt-5">
                <DayRuler date={date} value={time} onSelect={setTime} />
              </div>

              {/* Tóm tắt + nút */}
              <div className="mt-5 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3" aria-live="polite">
                  <Avatar name={doctor.full_name} photo={getDoctorImage(doctor.id)} size={44} className="!rounded-full object-cover" />
                  <p className="min-w-0 text-sm text-muted-foreground">
                    {slotValid ? (
                      <>
                        <strong className="text-base text-ink">{time}</strong> · {relativeDay(date).toLowerCase()} {formatDateVN(date)}
                        <br />
                        <Link to={`/doctors/${doctor.id}`} className="font-medium text-ink hover:text-brand">
                          {doctor.full_name}
                        </Link>{' '}
                        · {doctor.experience || 0} năm kinh nghiệm
                      </>
                    ) : (
                      'Ngày này đã hết giờ khám, hãy chọn ngày khác.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={goBook}
                  disabled={!slotValid}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-care px-7 py-3 text-sm font-semibold uppercase tracking-wide text-white shadow-[0_10px_24px_-10px_rgba(30,138,60,0.8)] hover:bg-[#176d30] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Đặt lịch khám
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default QuickBooking;
