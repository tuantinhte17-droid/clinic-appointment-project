// HTTP client tập trung – khớp REST API của backend Flask (/api/*)
import type {
  Appointment,
  AppointmentResponse,
  BookPayload,
  CreateDoctorPayload,
  Doctor,
  DoctorResponse,
  LoginPayload,
  LoginResponse,
  Patient,
  RegisterPayload,
  RegisterResponse,
  Specialty,
  UpdateAppointmentPayload,
  VnpayPayment
} from '../types';

const BASE_URL: string = import.meta.env.VITE_API_URL || '/api';
export const TOKEN_KEY = 'token';
export const USER_KEY = 'user';

/** Lỗi chuẩn hoá từ body `{ error: { code, message, details } }` của backend. */
export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, string>;

  constructor(message: string, status = 0, code = 'error', details: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isApiError = (err: unknown): err is ApiError => err instanceof ApiError;

/** Lấy thông điệp lỗi an toàn từ một giá trị bị throw. */
export const errorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface ErrorBody {
  error?: { code?: string; message?: string; details?: Record<string, string> };
  message?: string;
}

async function request<T>(path: string, method: Method = 'GET', body?: unknown, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 0, 'network_error');
  }

  // 204 No Content (huỷ lịch, xoá bác sĩ)
  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  if (res.headers.get('content-type')?.includes('application/json')) {
    data = await res.json().catch(() => null);
  }

  if (!res.ok) {
    const e = (data as ErrorBody | null) ?? {};
    throw new ApiError(
      e.error?.message || e.message || 'Máy chủ gặp lỗi. Thử lại sau ít phút.',
      res.status,
      e.error?.code || 'error',
      e.error?.details || {}
    );
  }
  return data as T;
}

export const api = {
  // Tài khoản
  register: (p: RegisterPayload) => request<RegisterResponse>('/register', 'POST', p, false),
  login: (p: LoginPayload) => request<LoginResponse>('/login', 'POST', p, false),

  // Bác sĩ & chuyên khoa (public)
  getDoctors: () => request<Doctor[]>('/doctors', 'GET', undefined, false),
  getDoctor: (id: number | string) => request<Doctor>(`/doctors/${id}`, 'GET', undefined, false),
  getSpecialties: () => request<Specialty[]>('/specialties', 'GET', undefined, false),

  // Bệnh nhân
  bookAppointment: (p: BookPayload) => request<AppointmentResponse>('/appointments', 'POST', p),
  getMyAppointments: () => request<Appointment[]>('/my-appointments'),
  cancelAppointment: (id: number) => request<void>(`/appointments/${id}`, 'DELETE'),
  updateAppointment: (id: number, p: UpdateAppointmentPayload) =>
    request<AppointmentResponse>(`/appointments/${id}`, 'PATCH', p),
  createVnpayPayment: (appointmentId: number) =>
    request<VnpayPayment>(`/payment/vnpay/create/${appointmentId}`, 'POST'),

  // Bác sĩ
  getDoctorAppointments: () => request<Appointment[]>('/doctor/appointments'),
  updateAppointmentStatus: (
    id: number,
    status: Appointment['status'],
    extra: { diagnosis?: string; prescription?: string } = {}
  ) => request<AppointmentResponse>(`/doctor/appointments/${id}`, 'PUT', { status, ...extra }),

  // Quản trị
  createDoctor: (p: CreateDoctorPayload) => request<DoctorResponse>('/admin/doctors', 'POST', p),
  deleteDoctor: (id: number) => request<void>(`/admin/doctors/${id}`, 'DELETE'),
  getAdminPatients: () => request<Patient[]>('/admin/patients'),
  getAdminAppointments: () => request<Appointment[]>('/admin/appointments')
};
