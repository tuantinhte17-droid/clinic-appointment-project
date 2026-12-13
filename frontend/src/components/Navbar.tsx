import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../context/AuthContext';
import type { Role } from '../types';
import Icon from './Icon';
import { Avatar } from './ui';

const ROLE_LABEL: Record<Role, string> = { PATIENT: 'Bệnh nhân', DOCTOR: 'Bác sĩ', ADMIN: 'Quản trị viên' };

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const Navbar = () => {
  const { user, role, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  const links: NavItem[] = [];
  if (role !== 'DOCTOR' && role !== 'ADMIN') {
    links.push({ to: '/', label: 'Trang chủ', end: true }, { to: '/doctors', label: 'Bác sĩ' });
  }
  if (role === 'PATIENT') links.push({ to: '/my-appointments', label: 'Lịch hẹn của tôi' });
  if (role === 'DOCTOR') links.push({ to: '/doctor/dashboard', label: 'Lịch khám' });
  if (role === 'ADMIN') links.push({ to: '/admin/dashboard', label: 'Quản trị' });

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <Link to={homeFor(role)} className="brand">
          <img src="/images/logo.webp" alt="" width={36} height={36} />
          <span className="brand-name">
            Tình Dũng
            <small>Phòng Khám Đa Khoa</small>
          </span>
        </Link>

        <button
          type="button"
          className="icon-btn topbar-toggle"
          aria-expanded={open}
          aria-controls="topbar-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name={open ? 'x' : 'menu'} size={22} />
          <span className="sr-only">{open ? 'Đóng menu' : 'Mở menu'}</span>
        </button>

        <div id="topbar-menu" className={`topbar-menu ${open ? 'is-open' : ''}`}>
          <nav className="topbar-links" aria-label="Điều hướng chính">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className="topbar-link">
                {l.label}
              </NavLink>
            ))}
          </nav>

          {isAuthenticated && user ? (
            <div className="topbar-user">
              <Avatar name={user.full_name} size={34} />
              <span className="topbar-user-meta">
                <strong>{user.full_name}</strong>
                <small>{role ? ROLE_LABEL[role] : ''}</small>
              </span>
              <button type="button" className="btn btn-quiet btn-sm" onClick={handleLogout}>
                <Icon name="logout" size={16} /> Đăng xuất
              </button>
            </div>
          ) : (
            <div className="topbar-auth">
              <Link to="/login" className="btn btn-quiet btn-sm">
                Đăng nhập
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Tạo tài khoản
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
