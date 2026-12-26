import { ArrowRight, Award, BadgeCheck, CalendarCheck, Clock, HeartPulse, Hospital, Phone, Stethoscope, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import DoctorCard from '@/components/site/DoctorCard';
import HeroCarousel from '@/components/site/HeroCarousel';
import QuickBooking from '@/components/site/QuickBooking';
import SectionHeading from '@/components/site/SectionHeading';
import { useAuth } from '@/context/AuthContext';
import { CLINIC, HEALTH_TIPS, SERVICES, STEPS, specialtyIcon, telHref } from '@/data/clinic';
import { useDoctors, useSpecialties } from '@/hooks/useClinicData';

/** Hiện dần khi cuộn tới (tắt nếu người dùng chọn giảm chuyển động). */
const Reveal = ({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) => {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
};

const Home = () => {
  const { user } = useAuth();
  const { doctors, loading } = useDoctors();
  const specialties = useSpecialties();

  const doctorCount = (specialtyId: number) => doctors.filter((d) => d.specialty_id === specialtyId).length;
  const specialtyIdFor = (keyword?: string) =>
    keyword ? specialties.find((s) => s.name.toLowerCase().includes(keyword))?.id : undefined;
  const years = new Date().getFullYear() - CLINIC.founded;

  const highlights = [
    { icon: CalendarCheck, title: 'Đặt lịch online', text: 'Chọn giờ khám ngay trên web', to: '/#dat-lich' },
    { icon: Stethoscope, title: 'Bác sĩ chuyên khoa', text: 'Hồ sơ rõ ràng, chọn bác sĩ bạn tin', to: '/doctors' },
    { icon: Clock, title: 'Giờ làm việc', text: `${CLINIC.hours[0].time} (T2–T6)`, to: '/#lien-he' },
    { icon: Phone, title: 'Hotline tư vấn', text: CLINIC.hotline, href: telHref }
  ];

  return (
    <div className="bg-white font-sans text-foreground">
      <HeroCarousel />

      {/* ---------- Dải tiện ích nổi trên hero ---------- */}
      <section aria-label="Tiện ích nhanh" className="relative z-10 -mt-16 lg:-mt-20">
        <div className="container">
          <ul className="grid overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_-28px_rgba(14,42,71,0.45)] sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((h, i) => {
              const inner = (
                <>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-brand transition-colors group-hover:bg-white/15 group-hover:text-white">
                    <h.icon className="size-6" aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="block font-semibold text-ink group-hover:text-white">{h.title}</strong>
                    <span className="text-sm text-muted-foreground group-hover:text-white/80">{h.text}</span>
                  </span>
                </>
              );
              const cls = 'group flex h-full items-center gap-4 p-5 no-underline transition-colors hover:bg-brand lg:p-6';
              return (
                <li key={h.title} className={i > 0 ? 'border-t border-border sm:border-l sm:border-t-0' : ''}>
                  {h.href ? (
                    <a href={h.href} className={cls}>
                      {inner}
                    </a>
                  ) : (
                    <Link to={h.to ?? "/"} className={cls}>
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ---------- Dịch vụ nổi bật ---------- */}
      <section id="dich-vu" className="scroll-mt-24 py-20 lg:py-24">
        <div className="container">
          <SectionHeading
            eyebrow="Chúng tôi cung cấp"
            title="Dịch vụ nổi bật"
            lead="Các gói khám và dịch vụ được nhiều khách hàng lựa chọn tại phòng khám."
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((s, i) => {
              const sid = specialtyIdFor(s.specialty);
              return (
                <Reveal key={s.title} delay={(i % 4) * 0.08} className="h-full">
                  <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-white p-7 transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-[0_20px_40px_-24px_rgba(14,42,71,0.4)]">
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-[linear-gradient(90deg,var(--color-brand),var(--color-care))] transition-transform duration-300 group-hover:scale-x-100"
                    />
                    <span className="grid size-16 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--color-brand),var(--color-brand-deep))] text-white shadow-[0_12px_24px_-12px_rgba(20,93,160,0.8)]">
                      <s.icon className="size-8" aria-hidden="true" />
                    </span>
                    <h3 className="mt-6 text-lg font-bold text-ink">{s.title}</h3>
                    <p className="mt-2 flex-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{s.text}</p>
                    <Link
                      to={sid ? `/doctors?specialty=${sid}` : '/#dat-lich'}
                      className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-brand no-underline hover:text-brand-deep"
                    >
                      {sid ? 'Chọn bác sĩ' : 'Đặt lịch'}
                      <span className="sr-only"> – {s.title}</span>
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Chuyên khoa ---------- */}
      <section id="chuyen-khoa" className="scroll-mt-24 bg-[#f2f7fb] py-20 lg:py-24">
        <div className="container">
          <SectionHeading
            eyebrow="Khám chữa bệnh"
            title="Chuyên khoa khám bệnh"
            lead="Mỗi chuyên khoa có bác sĩ phụ trách riêng. Chọn chuyên khoa để xem bác sĩ và đặt lịch."
          />
          {specialties.length === 0 ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="h-56 animate-pulse rounded-xl bg-white" />
              ))}
            </ul>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {specialties.map((s, i) => {
                const Icon = specialtyIcon(s.name);
                const count = doctorCount(s.id);
                return (
                  <li key={s.id}>
                    <Reveal delay={i * 0.06} className="h-full">
                      <Link
                        to={`/doctors?specialty=${s.id}`}
                        className="group flex h-full flex-col items-center rounded-xl bg-white p-7 text-center text-ink no-underline shadow-[0_10px_30px_-22px_rgba(14,42,71,0.5)] transition-[transform,background-color] hover:-translate-y-1 hover:bg-brand hover:text-white"
                      >
                        <span className="grid size-20 place-items-center rounded-full border-2 border-dashed border-brand/30 bg-accent text-brand transition-colors group-hover:border-white/40 group-hover:bg-white/15 group-hover:text-white">
                          <Icon className="size-9" aria-hidden="true" />
                        </span>
                        <h3 className="mt-5 text-lg font-bold">Khoa {s.name}</h3>
                        {s.description && (
                          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground group-hover:text-white/80">
                            {s.description}
                          </p>
                        )}
                        <span className="mt-auto pt-5 text-sm font-semibold text-care group-hover:text-white">
                          {count > 0 ? `${count} bác sĩ` : 'Xem bác sĩ'} →
                        </span>
                      </Link>
                    </Reveal>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ---------- Giới thiệu ---------- */}
      <section id="gioi-thieu" className="scroll-mt-24 py-20 lg:py-28">
        <div className="container grid items-center gap-14 lg:grid-cols-2 lg:gap-16">
          <Reveal className="relative">
            <img
              src="/images/clinic-hero.jpg"
              alt={`Không gian khám bệnh tại ${CLINIC.name}`}
              loading="lazy"
              className="aspect-[4/3.2] w-full rounded-2xl object-cover shadow-[0_30px_60px_-30px_rgba(14,42,71,0.5)]"
            />
            <div className="absolute -bottom-6 left-6 flex items-center gap-4 rounded-xl bg-care px-6 py-4 text-white shadow-xl sm:-right-6 sm:left-auto">
              <span className="text-5xl font-bold leading-none">{years}+</span>
              <span className="text-sm font-medium leading-snug">
                năm đồng hành
                <br />
                cùng sức khoẻ cộng đồng
              </span>
            </div>
            <span aria-hidden="true" className="absolute -left-4 -top-4 -z-10 size-32 rounded-2xl bg-accent" />
          </Reveal>

          <Reveal delay={0.1}>
            <SectionHeading eyebrow="Về chúng tôi" title="Giới thiệu" align="left" />
            <p className="-mt-4 text-xl font-semibold text-ink">Địa chỉ chăm sóc sức khoẻ ban đầu đáng tin cậy.</p>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              {CLINIC.name} hoạt động từ năm {CLINIC.founded} tại {CLINIC.address}. Phòng khám tập trung vào các chuyên khoa
              người dân cần khám thường xuyên, với đội ngũ bác sĩ nhiều năm kinh nghiệm và quy trình đặt lịch trực tuyến giúp
              giảm thời gian chờ đợi.
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                'Khám theo lịch hẹn, không chờ lâu',
                'Bác sĩ chuyên khoa trực tiếp khám',
                'Chi phí công khai, minh bạch',
                'Theo dõi kết quả khám trực tuyến'
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5 text-ink">
                  <BadgeCheck className="mt-0.5 size-5 shrink-0 text-care" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>

            <dl className="mt-8 grid grid-cols-3 divide-x divide-border rounded-xl border border-border">
              {[
                { icon: Users, value: doctors.length || '—', label: 'Bác sĩ' },
                { icon: Hospital, value: specialties.length || '—', label: 'Chuyên khoa' },
                { icon: Award, value: `${years}+`, label: 'Năm hoạt động' }
              ].map((s) => (
                <div key={s.label} className="flex flex-col-reverse items-center px-2 py-5 text-center">
                  <dt className="text-xs text-muted-foreground sm:text-sm">{s.label}</dt>
                  <dd className="text-3xl font-bold text-brand">{s.value}</dd>
                  <s.icon className="mb-2 size-5 text-brand" aria-hidden="true" />
                </div>
              ))}
            </dl>

            <Link
              to="/doctors"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-brand px-7 py-3.5 font-semibold text-white no-underline hover:bg-brand-deep hover:text-white"
            >
              Xem đội ngũ bác sĩ
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ---------- Đặt lịch ---------- */}
      <QuickBooking doctors={doctors} loading={loading} />

      {/* ---------- Bác sĩ ---------- */}
      {doctors.length > 0 && (
        <section className="py-20 lg:py-24">
          <div className="container">
            <SectionHeading
              eyebrow="Chuyên gia của chúng tôi"
              title="Đội ngũ bác sĩ"
              lead="Bác sĩ chuyên khoa nhiều năm kinh nghiệm, trực tiếp thăm khám và tư vấn cho bạn."
            />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {doctors.slice(0, 4).map((d, i) => (
                <Reveal key={d.id} delay={i * 0.06} className="h-full">
                  <DoctorCard doctor={d} />
                </Reveal>
              ))}
            </div>
            {doctors.length > 4 && (
              <div className="mt-10 text-center">
                <Link
                  to="/doctors"
                  className="inline-flex items-center gap-2 rounded-full border-2 border-brand px-7 py-3 font-semibold uppercase tracking-wide text-brand no-underline hover:bg-brand hover:text-white"
                >
                  Xem tất cả {doctors.length} bác sĩ
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ---------- Quy trình ---------- */}
      <section id="quy-trinh" className="scroll-mt-24 bg-[#f2f7fb] py-20 lg:py-24">
        <div className="container">
          <SectionHeading eyebrow="Hướng dẫn khách hàng" title="Quy trình khám bệnh" />
          <ol className="grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Reveal
                  delay={i * 0.08}
                  className="relative h-full rounded-xl bg-white p-7 pt-10 shadow-[0_10px_30px_-22px_rgba(14,42,71,0.5)]"
                >
                  <span className="absolute -top-5 left-7 grid size-10 place-items-center rounded-full bg-care text-sm font-bold text-white ring-4 ring-[#f2f7fb]">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <s.icon className="size-9 text-brand" aria-hidden="true" />
                  <h3 className="mt-4 text-lg font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Cẩm nang sức khoẻ ---------- */}
      <section className="py-20 lg:py-24">
        <div className="container">
          <SectionHeading eyebrow="Sống khoẻ mỗi ngày" title="Cẩm nang sức khoẻ" />
          <div className="grid gap-6 md:grid-cols-3">
            {HEALTH_TIPS.map((t, i) => (
              <Reveal key={t.title} delay={i * 0.08} className="h-full">
                <article className="flex h-full flex-col rounded-xl border border-border p-7">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-brand">
                    <HeartPulse className="size-3.5" aria-hidden="true" />
                    {t.tag}
                  </span>
                  <h3 className="mt-4 text-lg font-bold leading-snug text-ink">{t.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Kêu gọi ---------- */}
      <section className="pb-20 lg:pb-24">
        <div className="container">
          <div className="relative isolate flex flex-col gap-6 overflow-hidden rounded-2xl bg-[linear-gradient(110deg,var(--color-care),#146b2e)] px-8 py-10 text-white md:flex-row md:items-center md:justify-between md:px-12">
            <span aria-hidden="true" className="absolute -right-10 -top-16 -z-10 size-64 rounded-full bg-white/10" />
            <div>
              <h2 className="text-2xl font-bold uppercase text-white lg:text-3xl">Bạn cần tư vấn trước khi khám?</h2>
              <p className="mt-2 text-white/85">
                Gọi hotline để được hướng dẫn chọn chuyên khoa và bác sĩ phù hợp.
                {!user && ' Hoặc tạo tài khoản để tự đặt lịch.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={telHref}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 font-bold text-care no-underline hover:bg-white/90 hover:text-care"
              >
                <Phone className="size-4" aria-hidden="true" />
                {CLINIC.hotline}
              </a>
              {!user && (
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-full border border-white/60 px-6 py-3.5 font-semibold text-white no-underline hover:bg-white/10 hover:text-white"
                >
                  Tạo tài khoản
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
