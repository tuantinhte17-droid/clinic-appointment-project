import { ArrowUp, CalendarCheck, MessageCircle, Phone, Stethoscope } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CLINIC, telHref } from '@/data/clinic';
import { cn } from '@/lib/utils';

/**
 * Cụm liên hệ nhanh: máy tính là cột nút nổi bên phải, điện thoại là thanh cố định dưới đáy.
 */
const FloatingActions = () => {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <>
      {/* Máy tính */}
      <div className="fixed bottom-6 right-5 z-30 hidden flex-col items-end gap-3 md:flex">
        <a
          href={telHref}
          className="group flex items-center gap-3 rounded-full bg-cross py-2 pl-2 pr-5 font-semibold text-white shadow-lg hover:text-white"
        >
          <span className="relative grid size-10 place-items-center rounded-full bg-white/20">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/30 motion-reduce:animate-none" />
            <Phone className="size-5" aria-hidden="true" />
          </span>
          {CLINIC.hotline}
        </a>
        <Link
          to="/#dat-lich"
          aria-label="Đặt lịch khám"
          title="Đặt lịch khám"
          className="grid size-12 place-items-center rounded-full bg-care text-white shadow-lg hover:text-white"
        >
          <CalendarCheck className="size-5" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={toTop}
          aria-label="Lên đầu trang"
          title="Lên đầu trang"
          className={cn(
            'grid size-12 cursor-pointer place-items-center rounded-full border border-border bg-white text-brand shadow-lg transition-opacity',
            showTop ? 'opacity-100' : 'pointer-events-none opacity-0'
          )}
        >
          <ArrowUp className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* Điện thoại */}
      <nav
        aria-label="Liên hệ nhanh"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_rgba(14,42,71,0.3)] md:hidden"
      >
        <a href={telHref} className="flex flex-col items-center gap-1 py-2 text-xs font-medium text-cross">
          <Phone className="size-5" aria-hidden="true" />
          Gọi ngay
        </a>
        <Link to="/#dat-lich" className="-mt-4 flex flex-col items-center gap-1 text-xs font-semibold text-care">
          <span className="grid size-12 place-items-center rounded-full bg-care text-white shadow-lg ring-4 ring-white">
            <CalendarCheck className="size-5" aria-hidden="true" />
          </span>
          Đặt lịch
        </Link>
        <Link to="/doctors" className="flex flex-col items-center gap-1 py-2 text-xs font-medium text-brand">
          <Stethoscope className="size-5" aria-hidden="true" />
          Bác sĩ
        </Link>
        <a href={`mailto:${CLINIC.email}`} className="flex flex-col items-center gap-1 py-2 text-xs font-medium text-brand">
          <MessageCircle className="size-5" aria-hidden="true" />
          Tư vấn
        </a>
      </nav>
    </>
  );
};

export default FloatingActions;
