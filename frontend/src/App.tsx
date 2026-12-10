import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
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

const App = () => (
  <AuthProvider>
    <BrowserRouter>
      <a href="#main" className="skip-link">
        Bỏ qua thanh điều hướng
      </a>
      <Navbar />
      <main id="main">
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
      </main>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
