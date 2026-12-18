import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Field } from '../components/ui';
import { homeFor, useAuth } from '../context/AuthContext';
import { errorMessage, isApiError } from '../services/api';
import type { User } from '../types';

/** Khung chung cho trang đăng nhập / đăng ký */
const AuthLayout = ({ title, lead, children, footer }: { title: string; lead: string; children: ReactNode; footer: ReactNode }) => (
  <div className="auth">
    <aside className="auth-side" aria-hidden="true">
      <img src="/images/logo.webp" alt="" width={64} height={64} />
      <p className="auth-side-title">Phòng Khám Đa Khoa Tình Dũng</p>
      <ul>
        <li>Sáu chuyên khoa, mỗi khoa có bác sĩ phụ trách riêng</li>
        <li>Giữ giờ khám bằng khoản đặt cọc qua VNPay</li>
        <li>Nhận xác nhận ngay khi thanh toán xong</li>
      </ul>
    </aside>
    <div className="auth-main">
      <div className="auth-card">
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
        {children}
        <p className="auth-foot">{footer}</p>
      </div>
    </div>
  </div>
);

const ButtonBusy = ({ children }: { children: ReactNode }) => (
  <>
    <span className="spinner spinner-sm" aria-hidden="true" /> {children}
  </>
);

const afterLogin = (user: User, from?: string) => (user.role === 'PATIENT' ? from || '/doctors' : homeFor(user.role));

export const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setErrorText] = useState('');
  // Lỗi mới thì form rung nhẹ một lần
  const [shake, setShake] = useState(false);
  const setError = (text: string) => {
    setErrorText(text);
    if (text) setShake(true);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    if (error) setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      navigate(afterLogin(user, from), { replace: true });
    } catch (err) {
      setError(
        isApiError(err) && err.code === 'invalid_credentials'
          ? 'Email hoặc mật khẩu chưa đúng.'
          : errorMessage(err, 'Chưa đăng nhập được. Thử lại sau.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Đăng nhập"
      lead="Dùng email đã đăng ký để đặt và theo dõi lịch khám."
      footer={
        <>
          Chưa có tài khoản? <Link to="/register">Tạo tài khoản bệnh nhân</Link>
        </>
      }
    >
      {error && <Alert key={error}>{error}</Alert>}
      <form className={`stack${shake ? ' is-shaking' : ''}`} onSubmit={submit} onAnimationEnd={(e) => e.target === e.currentTarget && setShake(false)}>
        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="email" className="input" required value={form.email} onChange={onChange} disabled={loading} />
        </Field>
        <Field label="Mật khẩu" htmlFor="password">
          <input id="password" name="password" type="password" autoComplete="current-password" className="input" required value={form.password} onChange={onChange} disabled={loading} />
        </Field>
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
          {loading ? <ButtonBusy>Đang đăng nhập…</ButtonBusy> : 'Đăng nhập'}
        </button>
      </form>
    </AuthLayout>
  );
};

export const Register = () => {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setErrorText] = useState('');
  // Lỗi mới thì form rung nhẹ một lần
  const [shake, setShake] = useState(false);
  const setError = (text: string) => {
    setErrorText(text);
    if (text) setShake(true);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    if (error) setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) return setError('Mật khẩu cần ít nhất 6 ký tự.');
    if (form.password !== form.confirm) return setError('Hai lần nhập mật khẩu chưa khớp.');

    setLoading(true);
    try {
      const email = form.email.trim();
      await register({ full_name: form.full_name.trim(), email, password: form.password });
      // Đăng ký xong thì đăng nhập luôn
      try {
        await login(email, form.password);
        navigate('/doctors', { replace: true });
      } catch {
        navigate('/login', { replace: true });
      }
    } catch (err) {
      setError(
        isApiError(err) && err.code === 'email_exists'
          ? 'Email này đã có tài khoản. Hãy đăng nhập.'
          : errorMessage(err, 'Chưa tạo được tài khoản.')
      );
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Tạo tài khoản bệnh nhân"
      lead="Chỉ cần họ tên, email và mật khẩu."
      footer={
        <>
          Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
        </>
      }
    >
      {error && <Alert key={error}>{error}</Alert>}
      <form className={`stack${shake ? ' is-shaking' : ''}`} onSubmit={submit} onAnimationEnd={(e) => e.target === e.currentTarget && setShake(false)}>
        <Field label="Họ và tên" htmlFor="full_name">
          <input id="full_name" name="full_name" autoComplete="name" className="input" required value={form.full_name} onChange={onChange} disabled={loading} />
        </Field>
        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="email" className="input" required value={form.email} onChange={onChange} disabled={loading} />
        </Field>
        <Field label="Mật khẩu" htmlFor="password" hint="Ít nhất 6 ký tự">
          <input id="password" name="password" type="password" autoComplete="new-password" className="input" required value={form.password} onChange={onChange} disabled={loading} />
        </Field>
        <Field label="Nhập lại mật khẩu" htmlFor="confirm">
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" className="input" required value={form.confirm} onChange={onChange} disabled={loading} />
        </Field>
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
          {loading ? <ButtonBusy>Đang tạo tài khoản…</ButtonBusy> : 'Tạo tài khoản'}
        </button>
      </form>
    </AuthLayout>
  );
};
