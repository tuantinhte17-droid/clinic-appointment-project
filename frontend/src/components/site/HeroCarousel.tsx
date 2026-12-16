import { ArrowRight, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CLINIC, telHref } from '@/data/clinic';
import { cn } from '@/lib/utils';

interface Slide {
  eyebrow: string;
  title: string;
  text: string;
  cta: { label: string; to: string };
  /** Vị trí khung ảnh nền để mỗi slide trông khác nhau dù dùng chung một ảnh */
  focus: string;
}

// Có ảnh banner riêng cho từng slide thì thêm trường `image` và thay src bên dưới.
const SLIDES: Slide[] = [
  {
    eyebrow: CLINIC.name,
    title: 'Đặt lịch khám trực tuyến, không phải xếp hàng',
    text: 'Chọn chuyên khoa, bác sĩ và giờ khám chỉ trong một phút. Lịch được xác nhận ngay khi bạn đặt cọc.',
    cta: { label: 'Đặt lịch ngay', to: '/#dat-lich' },
    focus: 'object-[70%_center]'
  },
  {
    eyebrow: 'Đội ngũ chuyên môn',
    title: 'Bác sĩ chuyên khoa giàu kinh nghiệm',
    text: 'Răng Hàm Mặt, Da liễu, Tai Mũi Họng, Mắt: mỗi chuyên khoa có bác sĩ phụ trách riêng, khám theo lịch hẹn.',
    cta: { label: 'Xem đội ngũ bác sĩ', to: '/doctors' },
    focus: 'object-[40%_center]'
  },
  {
    eyebrow: 'Dịch vụ nổi bật',
    title: 'Nha khoa, nội soi Tai Mũi Họng, khám mắt',
    text: 'Lấy cao răng, trám răng, nội soi xoang, đo khúc xạ. Khám theo lịch hẹn, tư vấn tận tình sau khám.',
    cta: { label: 'Xem dịch vụ', to: '/#dich-vu' },
    focus: 'object-[90%_center]'
  }
];

const INTERVAL = 6500;

const HeroCarousel = () => {
  const reduceMotion = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback((i: number) => setIndex((i + SLIDES.length) % SLIDES.length), []);

  useEffect(() => {
    if (paused || reduceMotion) return undefined;
    const t = window.setTimeout(() => go(index + 1), INTERVAL);
    return () => window.clearTimeout(t);
  }, [index, paused, reduceMotion, go]);

  const slide = SLIDES[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Thông tin nổi bật"
      className="relative isolate overflow-hidden bg-brand-deep"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Ảnh nền */}
      <AnimatePresence initial={false}>
        <motion.img
          key={index}
          src="/images/clinic-hero.jpg"
          alt=""
          aria-hidden="true"
          initial={reduceMotion ? false : { opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: [0.2, 0.7, 0.2, 1] }}
          className={cn('absolute inset-0 -z-20 h-full w-full object-cover', slide.focus)}
        />
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(9_45_80/0.94)_0%,rgb(11_61_107/0.82)_42%,rgb(20_93_160/0.25)_100%)]"
      />

      <div className="container flex min-h-[460px] items-center pb-28 pt-14 lg:min-h-[560px] lg:pb-36">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
            transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
            className="max-w-2xl text-white"
            aria-live={paused ? 'polite' : 'off'}
          >
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/12 px-4 py-1.5 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur">
              <span className="size-2 rounded-full bg-care" aria-hidden="true" />
              {slide.eyebrow}
            </p>
            <h1 className="text-[clamp(2rem,4.8vw,3.5rem)] font-bold uppercase leading-[1.1] tracking-tight text-white">
              {slide.title}
            </h1>
            <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-white/85">{slide.text}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={slide.cta.to}
                className="inline-flex items-center gap-2 rounded-full bg-care px-7 py-3.5 font-semibold text-white shadow-lg hover:bg-[#176d30] hover:text-white"
              >
                {slide.cta.label}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <a
                href={telHref}
                className="inline-flex items-center gap-2 rounded-full border border-white/50 px-7 py-3.5 font-semibold text-white hover:bg-white/10 hover:text-white"
              >
                <Phone className="size-4" aria-hidden="true" />
                {CLINIC.hotline}
              </a>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Điều khiển */}
      <div className="absolute inset-x-0 bottom-24 lg:bottom-32">
        <div className="container flex items-center gap-4">
          <div className="flex gap-2" role="group" aria-label="Chọn slide">
            {SLIDES.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => go(i)}
                aria-label={`Slide ${i + 1}: ${s.title}`}
                aria-current={i === index}
                className={cn(
                  'h-2.5 cursor-pointer rounded-full transition-all',
                  i === index ? 'w-9 bg-white' : 'w-2.5 bg-white/45 hover:bg-white/70'
                )}
              />
            ))}
          </div>
          <div className="ml-auto hidden gap-2 sm:flex">
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Slide trước"
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-white/40 text-white hover:bg-white/10"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Slide sau"
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-white/40 text-white hover:bg-white/10"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroCarousel;
