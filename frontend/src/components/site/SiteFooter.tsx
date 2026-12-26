import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CLINIC, telHref } from '@/data/clinic';
import { useSpecialties } from '@/hooks/useClinicData';

const heading = 'mb-5 text-sm font-semibold uppercase tracking-[0.12em] text-white';
const linkCls = 'text-white/75 transition-colors hover:text-white';

const SiteFooter = () => {
  const specialties = useSpecialties();

  return (
    <footer id="lien-he" className="scroll-mt-24 bg-[#0a2f52] text-sm text-white/75">
      <div className="h-1 bg-[linear-gradient(90deg,var(--color-brand)_0_60%,var(--color-care)_60%_85%,var(--color-cross)_85%)]" />

      <div className="container grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        {/* Thông tin phòng khám */}
        <div>
          <Link to="/" className="mb-5 flex items-center gap-3 text-white hover:text-white">
            <span className="grid size-14 place-items-center rounded-full bg-white">
              <img src="/images/logo.webp" alt="" width={44} height={44} className="size-11" />
            </span>
            <span className="leading-tight">
              <span className="block text-xs uppercase tracking-[0.14em] text-white/70">Phòng khám đa khoa</span>
              <span className="text-xl font-bold">{CLINIC.shortName}</span>
            </span>
          </Link>
          <p className="mb-5 max-w-[34ch] italic text-white/70">“{CLINIC.tagline}”</p>
          <ul className="space-y-3">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-care" aria-hidden="true" />
              {CLINIC.address}
            </li>
            <li className="flex gap-3">
              <Phone className="mt-0.5 size-4 shrink-0 text-care" aria-hidden="true" />
              <a href={telHref} className="font-semibold text-white hover:text-white hover:underline">
                {CLINIC.hotline}
              </a>
            </li>
            <li className="flex gap-3">
              <Mail className="mt-0.5 size-4 shrink-0 text-care" aria-hidden="true" />
              <a href={`mailto:${CLINIC.email}`} className={linkCls}>
                {CLINIC.email}
              </a>
            </li>
          </ul>
        </div>

        {/* Liên kết */}
        <nav aria-label="Liên kết nhanh">
          <h2 className={heading}>Về chúng tôi</h2>
          <ul className="space-y-2.5">
            <li>
              <Link to="/#gioi-thieu" className={linkCls}>
                Giới thiệu phòng khám
              </Link>
            </li>
            <li>
              <Link to="/doctors" className={linkCls}>
                Đội ngũ bác sĩ
              </Link>
            </li>
            <li>
              <Link to="/#dich-vu" className={linkCls}>
                Dịch vụ nổi bật
              </Link>
            </li>
            <li>
              <Link to="/#quy-trinh" className={linkCls}>
                Hướng dẫn đặt lịch
              </Link>
            </li>
            <li>
              <Link to="/#dat-lich" className={linkCls}>
                Đặt lịch khám
              </Link>
            </li>
          </ul>
        </nav>

        {/* Chuyên khoa */}
        <nav aria-label="Chuyên khoa">
          <h2 className={heading}>Chuyên khoa</h2>
          <ul className="space-y-2.5">
            {specialties.map((s) => (
              <li key={s.id}>
                <Link to={`/doctors?specialty=${s.id}`} className={linkCls}>
                  Khoa {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Giờ làm việc */}
        <div>
          <h2 className={heading}>Giờ làm việc</h2>
          <dl className="space-y-2">
            {CLINIC.hours.map((h) => (
              <div key={h.days} className="flex items-center gap-3">
                <Clock className="size-4 shrink-0 text-care" aria-hidden="true" />
                <dt>{h.days}:</dt>
                <dd className="font-semibold text-white">{h.time}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="border-t border-white/10">
        <p className="container py-5 text-xs text-white/60">
          © {new Date().getFullYear()} {CLINIC.name}. Thông tin trên website chỉ mang tính tham khảo, không thay thế chẩn
          đoán của bác sĩ.
        </p>
      </div>
    </footer>
  );
};

export default SiteFooter;
