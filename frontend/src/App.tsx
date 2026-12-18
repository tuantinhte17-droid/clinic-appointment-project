import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import FloatingActions from './components/site/FloatingActions';
import SiteFooter from './components/site/SiteFooter';
import SiteHeader from './components/site/SiteHeader';
import { SkeletonList } from './components/ui';
import { AuthProvider, homeFor, useAuth } from './context/AuthContext';
import Home from './pages/Home';

/*
 * Tách code theo trang: trang chủ nằm trong file chính, các trang còn lại tải khi cần.
 * Mỗi trang có hàm load riêng để tải sẵn lúc trình duyệt rảnh (xem usePrefetchPages).
 */
const loadDoctors = () => import('./pages/Doctors');
const loadDoctorDetail = () => import('./pages/DoctorDetail');
const loadAuth = () => import('./pages/AuthPages');
const loadBook = () => import('./pages/BookAppointment');
const loadMyAppointments = () => import('./pages/MyAppointments');
const loadDoctorDashboard = () => import('./pages/DoctorDashboard');
const loadAdminDashboard = () => import('./pages/AdminDashboard');

const Doctors = lazy(loadDoctors);
const DoctorDetail = lazy(loadDoctorDetail);
const Login = lazy(() => loadAuth().then((m) => ({ default: m.Login })));
const Register = lazy(() => loadAuth().then((m) => ({ default: m.Register })));
const BookAppointment = lazy(loadBook);
const MyAppointments = lazy(loadMyAppointments);
const DoctorDashboard = lazy(loadDoctorDashboard);
const AdminDashboard = lazy(loadAdminDashboard);

/** Tải sẵn các trang người dùng hay mở tiếp theo khi trình duyệt rảnh, để lúc bấm không phải chờ. */
const usePrefetchPages = () => {
  const { role } = useAuth();
  useEffect(() => {
    const loaders =
      role === 'DOCTOR'
        ? [loadDoctorDashboard]
        : role === 'ADMIN'
          ? [loadAdminDashboard]
          : role === 'PATIENT'
            ? [loadDoctors, loadDoctorDetail, loadBook, loadMyAppointments]
            : [loadDoctors, loadDoctorDetail, loadAuth];
    const run = () => loaders.forEach((load) => void load().catch(() => undefined));
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(run, 1500);
    return () => window.clearTimeout(t);
  }, [role]);
};

const PagePrefetcher = () => {
  usePrefetchPages();
  return null;
};

/** Hiện trong lúc tải file của trang (thường rất ngắn nhờ tải sẵn) */
const PageFallback = () => (
  <div className="container page" role="status" aria-live="polite" aria-label="Đang tải trang…">
    <SkeletonList count={3} />
  </div>
);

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
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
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
      <PagePrefetcher />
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
