import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import FloatingActions from './components/site/FloatingActions';
import SiteFooter from './components/site/SiteFooter';
import SiteHeader from './components/site/SiteHeader';
import { AuthProvider, homeFor, useAuth } from './context/AuthContext';
import AdminDashboard from './pages/AdminDashboard';
import { Login, Register } from './pages/AuthPages';
import BookAppointment from './pages/BookAppointment';
import DoctorDashboard from './pages/DoctorDashboard';
import DoctorDetail from './pages/DoctorDetail';
import Doctors from './pages/Doctors';
import Home from './pages/Home';
import MyAppointments from './pages/MyAppointments';

/** Bác sĩ / quản trị vào "/" thì chuyển về trang làm việc của mình */
const RootRoute = () => {
  const { role } = useAuth();
  return role === 'DOCTOR' || role === 'ADMIN' ? <Navigate to={homeFor(role)} replace /> : <Home />;
};

/** Đổi trang thì lên đầu; link dạng "/#dat-lich" thì cuộn tới đúng khối. */
const ScrollManager = () => {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    // Đợi trang mới vẽ xong rồi mới cuộn
    const t = window.setTimeout(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return () => window.clearTimeout(t);
    // key đổi ở mỗi lần bấm link, kể cả bấm lại đúng link đang mở
  }, [pathname, hash, key]);
  return null;
};

/** Mỗi lần đổi đường dẫn, trang mới hiện dần (chỉ opacity, xem .page-transition trong feel.css). */
const PageTransition = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="page-transition">
      {children}
    </div>
  );
};

/** Trang làm việc của bác sĩ / quản trị không cần footer và nút liên hệ nổi. */
const PublicChrome = () => {
  const { pathname } = useLocation();
  const { role } = useAuth();
  if (pathname.startsWith('/doctor/') || pathname.startsWith('/admin/') || role === 'DOCTOR' || role === 'ADMIN') return null;
  return (
    <>
      <SiteFooter />
      <FloatingActions />
      {/* Chừa chỗ cho thanh liên hệ cố định dưới đáy trên điện thoại */}
      <div aria-hidden="true" className="h-16 md:hidden" />
    </>
  );
};

const App = () => (
  <AuthProvider>
    <BrowserRouter>
      <ScrollManager />
      <a href="#main" className="skip-link">
        Bỏ qua thanh điều hướng
      </a>
      <SiteHeader />
      <main id="main" className="min-h-[70vh]">
        <PageTransition>
          <Routes>
            <Route path="/" element={<RootRoute />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/doctors" element={<Doctors />} />
            <Route path="/doctors/:id" element={<DoctorDetail />} />

            <Route
              path="/book/:doctorId"
              element={
                <ProtectedRoute allowedRoles={['PATIENT']}>
                  <BookAppointment />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-appointments"
              element={
                <ProtectedRoute allowedRoles={['PATIENT']}>
                  <MyAppointments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/doctor/dashboard"
              element={
                <ProtectedRoute allowedRoles={['DOCTOR']}>
                  <DoctorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PageTransition>
      </main>
      <PublicChrome />
    </BrowserRouter>
  </AuthProvider>
);

export default App;
