import { Link } from 'react-router-dom';

export const CLINIC = {
  name: 'Phòng Khám Đa Khoa Tình Dũng',
  address: '868 Quỳnh Ngọc, Quỳnh Hải, Nghệ An',
  hours: [
    { days: 'Thứ Hai – Thứ Sáu', time: '07:30 – 20:00' },
    { days: 'Thứ Bảy, Chủ Nhật', time: '08:00 – 17:30' }
  ]
};

const Footer = () => (
  <footer className="footer">
    <div className="container footer-inner">
      <div className="footer-brand">
        <img src="/images/logo.webp" alt="" width={40} height={40} />
        <p>
          <strong>{CLINIC.name}</strong>
          <br />
          {CLINIC.address}
        </p>
      </div>
      <dl className="footer-hours">
        {CLINIC.hours.map((h) => (
          <div key={h.days}>
            <dt>{h.days}</dt>
            <dd>{h.time}</dd>
          </div>
        ))}
      </dl>
      <nav className="footer-links" aria-label="Liên kết cuối trang">
        <Link to="/doctors">Đội ngũ bác sĩ</Link>
        <Link to="/login">Đăng nhập</Link>
        <Link to="/register">Tạo tài khoản bệnh nhân</Link>
      </nav>
    </div>
    <p className="container footer-copy">© 2026 {CLINIC.name}</p>
  </footer>
);

export default Footer;
