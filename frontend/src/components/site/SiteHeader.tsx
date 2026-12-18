import {
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Clock,
  House,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Phone,
  Sparkles,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { CLINIC, specialtyIcon, telHref } from '@/data/clinic';
import { useSpecialties } from '@/hooks/useClinicData';
import { cn } from '@/lib/utils';
import type { Role } from '@/types';

const ROLE_LABEL: Record<Role, string> = { PATIENT: 'Bệnh nhân', DOCTOR: 'Bác sĩ', ADMIN: 'Quản trị viên' };

const navLink =
  'relative flex h-full items-center whitespace-nowrap px-3 text-[0.9375rem] font-medium text-ink transition-colors hover:text-brand lg:px-2.5 lg:text-sm 2xl:px-3.5 2xl:text-[0.9375rem]';
const activeBar =
  "after:absolute after:inset-x-3 lg:after:inset-x-2.5 2xl:after:inset-x-3.5 after:bottom-0 after:h-[3px] after:rounded-t after:bg-brand after:content-['']";

/** Mục phụ, gom vào menu "Thêm" ở màn 1024–1279px */
const MORE_LINKS = [
  { to: '/#gioi-thieu', label: 'Giới thiệu', icon: Info },
  { to: '/#dich-vu', label: 'Dịch vụ', icon: Sparkles },
  { to: '/#quy-trinh', label: 'Hướng dẫn', icon: ClipboardList }
];

const SiteHeader = () => {
  const { user, role, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const specialties = useSpecialties();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isStaff = role === 'DOCTOR' || role === 'ADMIN';

  useEffect(() => setOpen(false), [pathname, hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Khoá cuộn trang và cho phép bấm Esc để đóng khi mở menu trên điện thoại
  useEffect(() => {
    document.body.classList.toggle('no-scroll', open);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    if (open) window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const userBlock =
    isAuthenticated && user ? (
      <div className="flex items-center gap-3">
        <Avatar name={user.full_name} size={30} />
        <span className="flex flex-col leading-tight">
          <strong className="text-sm font-semibold">{user.full_name}</strong>
          <small className="text-xs opacity-75">{role ? ROLE_LABEL[role] : ''}</small>
        </span>
        <button
          type="button"
          onClick={handleLogout}
          className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm hover:bg-white/10"
        >
          <LogOut className="size-4" aria-hidden="true" /> Đăng xuất
        </button>
      </div>
    ) : (
      <div className="flex items-center gap-4 text-sm">
        <Link to="/login" className="font-medium text-inherit hover:underline">
          Đăng nhập
        </Link>
        <span aria-hidden="true" className="h-4 w-px bg-current opacity-40" />
        <Link to="/register" className="font-medium text-inherit hover:underline">
          Đăng ký
        </Link>
      </div>
    );

  return (
    <>
      {/* ---------- Thanh tiện ích (cuộn đi cùng trang) ---------- */}
      <div className="hidden bg-brand-deep text-white lg:block">
        <div className="container flex h-10 items-center justify-between text-sm">
          <ul className="flex items-center gap-6">
            <li>
              <a href={telHref} className="flex items-center gap-2 text-white hover:text-white hover:underline">
                <Phone className="size-4" aria-hidden="true" />
                Hotline: <strong className="font-semibold">{CLINIC.hotline}</strong>
              </a>
            </li>
            <li>
              <a href={`mailto:${CLINIC.email}`} className="flex items-center gap-2 text-white hover:text-white hover:underline">
                <Mail className="size-4" aria-hidden="true" />
                {CLINIC.email}
              </a>
            </li>
            <li className="flex items-center gap-2 text-white/85">
              <Clock className="size-4" aria-hidden="true" />
              {CLINIC.hours[0].days}: {CLINIC.hours[0].time}
            </li>
          </ul>
          <div className="[&_a]:text-white [&_a:hover]:text-white">{userBlock}</div>
        </div>
      </div>

      {/* ---------- Thanh chính (dính trên cùng) ---------- */}
      <header className="sticky top-0 z-40">
      <div className={cn('border-b border-border bg-white transition-shadow', scrolled && 'shadow-[0_6px_24px_-12px_rgba(14,42,71,0.25)]')}>
        <div className="container flex h-[72px] items-center gap-4 xl:max-w-[1280px] 2xl:max-w-[1400px]">
          <Link to={homeFor(role)} className="flex shrink-0 items-center gap-3 text-ink no-underline hover:text-ink">
            <img src="/images/logo.webp" alt="" width={48} height={48} className="size-12" />
            <span className="flex flex-col leading-tight">
              <span className="text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-care">Phòng khám đa khoa</span>
              <span className="text-xl font-bold tracking-tight text-brand">{CLINIC.shortName}</span>
            </span>
          </Link>

          {/* Điều hướng máy tính */}
          <nav aria-label="Điều hướng chính" className="ml-auto hidden h-full lg:block">
            <ul className="flex h-full items-stretch">
              {isStaff ? (
                <li>
                  <NavLink to={homeFor(role)} className={({ isActive }) => cn(navLink, isActive && `text-brand ${activeBar}`)}>
                    {role === 'DOCTOR' ? 'Lịch khám' : 'Quản trị'}
                  </NavLink>
                </li>
              ) : (
                <>
                  <li>
                    <NavLink to="/" end className={({ isActive }) => cn(navLink, isActive && !hash && `text-brand ${activeBar}`)}>
                      Trang chủ
                    </NavLink>
                  </li>
                  <li className="lg:max-xl:hidden">
                    <Link to="/#gioi-thieu" className={navLink}>
                      Giới thiệu
                    </Link>
                  </li>
                  <li className="group relative">
                    <Link to="/#chuyen-khoa" className={cn(navLink, 'gap-1')} aria-haspopup="true">
                      Chuyên khoa
                      <ChevronDown className="size-4 transition-transform group-hover:rotate-180" aria-hidden="true" />
                    </Link>
                    {specialties.length > 0 && (
                      <div className="invisible absolute left-0 top-full w-72 translate-y-2 pt-0 opacity-0 transition-all group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                        <ul className="overflow-hidden rounded-b-lg border border-t-[3px] border-border border-t-brand bg-white py-2 shadow-[0_20px_40px_-20px_rgba(14,42,71,0.35)]">
                          {specialties.map((s) => {
                            const Icon = specialtyIcon(s.name);
                            return (
                              <li key={s.id}>
                                <Link
                                  to={`/doctors?specialty=${s.id}`}
                                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-accent hover:text-brand"
                                >
                                  <Icon className="size-4 text-brand" aria-hidden="true" />
                                  Khoa {s.name}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </li>
                  <li className="lg:max-xl:hidden">
                    <Link to="/#dich-vu" className={navLink}>
                      Dịch vụ
                    </Link>
                  </li>
                  <li>
                    <NavLink to="/doctors" className={({ isActive }) => cn(navLink, isActive && `text-brand ${activeBar}`)}>
                      Đội ngũ bác sĩ
                    </NavLink>
                  </li>
                  <li className="lg:max-xl:hidden">
                    <Link to="/#quy-trinh" className={navLink}>
                      Hướng dẫn
                    </Link>
                  </li>
                  {/* 1024–1279px: không đủ chỗ cho mọi mục, gom mục phụ vào "Thêm" */}
                  <li className="group relative xl:hidden">
                    <button type="button" className={cn(navLink, 'cursor-pointer gap-1')} aria-haspopup="true">
                      Thêm
                      <ChevronDown className="size-4 transition-transform group-hover:rotate-180" aria-hidden="true" />
                    </button>
                    <div className="invisible absolute right-0 top-full w-56 translate-y-2 opacity-0 transition-all group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                      <ul className="overflow-hidden rounded-b-lg border border-t-[3px] border-border border-t-brand bg-white py-2 shadow-[0_20px_40px_-20px_rgba(14,42,71,0.35)]">
                        {MORE_LINKS.map((l) => (
                          <li key={l.to}>
                            <Link
                              to={l.to}
                              // bỏ focus để menu thả xuống đóng lại sau khi bấm
                              onClick={(e) => e.currentTarget.blur()}
                              className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-accent hover:text-brand"
                            >
                              <l.icon className="size-4 text-brand" aria-hidden="true" />
                              {l.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                  {role === 'PATIENT' && (
                    <li>
                      <NavLink
                        to="/my-appointments"
                        className={({ isActive }) => cn(navLink, isActive && `text-brand ${activeBar}`)}
                      >
                        Lịch hẹn của tôi
                      </NavLink>
                    </li>
                  )}
                </>
              )}
            </ul>
          </nav>

          {!isStaff && (
            <Link
              to="/#dat-lich"
              className="ml-auto hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-care px-5 py-2.5 text-sm lg:px-4 2xl:px-5 font-semibold uppercase tracking-wide text-white shadow-[0_8px_20px_-8px_rgba(30,138,60,0.7)] transition-colors hover:bg-[#176d30] hover:text-white sm:inline-flex lg:ml-2"
            >
              <CalendarCheck className="size-4" aria-hidden="true" />
              {/* Đã đăng nhập thì menu thêm "Lịch hẹn của tôi": rút gọn chữ ở 1280–1535px cho vừa */}
              <span>
                Đặt lịch<span className={cn(role === 'PATIENT' && 'lg:hidden 2xl:inline')}> khám</span>
              </span>
            </Link>
          )}

          <button
            type="button"
            className={cn(
              'ml-auto inline-grid size-11 cursor-pointer place-items-center rounded-md text-ink hover:bg-accent sm:ml-0 lg:hidden',
              isStaff && 'sm:ml-auto'
            )}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
            <span className="sr-only">{open ? 'Đóng menu' : 'Mở menu'}</span>
          </button>
        </div>
      </div>

      {/* ---------- Menu điện thoại: ngăn kéo bên phải ---------- */}
      <div className={cn('fixed inset-0 z-50 lg:hidden', !open && 'pointer-events-none')} aria-hidden={!open}>
        <div
          className={cn('absolute inset-0 bg-ink/45 transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')}
          onClick={() => setOpen(false)}
        />
        <aside
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={cn(
            'absolute inset-y-0 right-0 flex w-[min(320px,86vw)] flex-col bg-white shadow-2xl transition-[transform,visibility] duration-300 ease-out',
            open ? 'visible translate-x-0' : 'invisible translate-x-full'
          )}
        >
          {/* Đầu ngăn kéo */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
            <span className="flex items-center gap-2">
              <img src="/images/logo.webp" alt="" width={32} height={32} className="size-8" />
              <span className="text-base font-bold text-brand">{CLINIC.shortName}</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid size-9 cursor-pointer place-items-center rounded-full bg-muted text-ink hover:bg-accent"
            >
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">Đóng menu</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {/* Tài khoản */}
            {isAuthenticated && user ? (
              <div className="mb-3 flex items-center gap-3 rounded-xl bg-accent px-3 py-2.5">
                <Avatar name={user.full_name} size={36} />
                <span className="min-w-0 flex-1 leading-tight">
                  <strong className="block truncate text-sm font-semibold text-ink">{user.full_name}</strong>
                  <small className="text-xs text-muted-foreground">{role ? ROLE_LABEL[role] : ''}</small>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-white hover:text-cross"
                  title="Đăng xuất"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span className="sr-only">Đăng xuất</span>
                </button>
              </div>
            ) : (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-border py-2 text-sm font-semibold text-ink hover:bg-muted"
                >
                  <LogIn className="size-4" aria-hidden="true" /> Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-brand py-2 text-sm font-semibold text-white hover:bg-brand-deep hover:text-white"
                >
                  <UserPlus className="size-4" aria-hidden="true" /> Đăng ký
                </Link>
              </div>
            )}

            <nav aria-label="Điều hướng chính">
              <ul className="space-y-0.5">
                {(isStaff
                  ? [{ to: homeFor(role), label: role === 'DOCTOR' ? 'Lịch khám' : 'Quản trị', icon: LayoutDashboard }]
                  : [
                      { to: '/', label: 'Trang chủ', icon: House },
                      { to: '/#gioi-thieu', label: 'Giới thiệu', icon: Info },
                      { to: '/#dich-vu', label: 'Dịch vụ', icon: Sparkles },
                      { to: '/doctors', label: 'Đội ngũ bác sĩ', icon: Users },
                      { to: '/#quy-trinh', label: 'Hướng dẫn khách hàng', icon: ClipboardList },
                      ...(role === 'PATIENT' ? [{ to: '/my-appointments', label: 'Lịch hẹn của tôi', icon: CalendarDays }] : [])
                    ]
                ).map((item) => {
                  const active = item.to === pathname + hash || (item.to === '/doctors' && pathname === '/doctors');
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.9375rem] font-medium text-ink hover:bg-muted',
                          active && 'bg-accent text-brand'
                        )}
                      >
                        <item.icon className={cn('size-[18px] text-muted-foreground', active && 'text-brand')} aria-hidden="true" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {/* Chuyên khoa dạng thẻ nhỏ */}
              {!isStaff && specialties.length > 0 && (
                <div className="mt-3 border-t border-border px-3 pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Chuyên khoa</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {specialties.map((s) => (
                      <li key={s.id}>
                        <Link
                          to={`/doctors?specialty=${s.id}`}
                          className="inline-block rounded-full border border-border px-3 py-1 text-[0.8125rem] text-ink hover:border-brand hover:text-brand"
                        >
                          {s.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </nav>
          </div>

          {/* Chân ngăn kéo */}
          {!isStaff && (
            <div className="shrink-0 space-y-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Link
                to="/#dat-lich"
                className="flex items-center justify-center gap-2 rounded-lg bg-care py-2.5 text-sm font-semibold uppercase tracking-wide text-white hover:bg-[#176d30] hover:text-white"
              >
                <CalendarCheck className="size-4" aria-hidden="true" /> Đặt lịch khám
              </Link>
              <a
                href={telHref}
                className="flex items-center justify-center gap-2 py-1 text-sm font-semibold text-cross hover:text-cross"
              >
                <Phone className="size-4" aria-hidden="true" /> {CLINIC.hotline}
              </a>
            </div>
          )}
        </aside>
      </div>
      </header>
    </>
  );
};

export default SiteHeader;
