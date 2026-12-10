// Kiểu dữ liệu khớp với backend Flask (app/models.py, app/routes.py, app/payment.py)

export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  created_at?: string;
}

export interface Specialty {
  id: number;
  name: string;
  description?: string | null;
}

export interface Doctor {
  id: number;
  user_id: number;
  specialty_id: number;
  phone: string | null;
  experience: number | null;
  description: string | null;
  /** Postgres lưu INTEGER 0/1 */
  available: number | boolean;
  full_name: string;
  email: string;
  specialty_name: string;
  specialty_description?: string | null;
}

export interface Appointment {
  id: number;
  patient_id: number;
  doctor_id: number;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  reason: string | null;
  status: AppointmentStatus;
  created_at?: string;
  diagnosis?: string | null;
  prescription?: string | null;
  patient_name?: string;
  patient_email?: string;
  doctor_name?: string;
  doctor_email?: string;
  doctor_phone?: string | null;
  specialty_name?: string;
}

export interface Patient {
  id: number;
  full_name: string;
  email: string;
  created_at: string | null;
}

/** POST /api/payment/vnpay/create/:id */
export interface VnpayPayment {
  success: boolean;
  appointment_id: number;
  amount: number;
  txn_ref: string;
  payment_url: string;
}

// --- Payload gửi lên ---
export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
}
export interface LoginPayload {
  email: string;
  password: string;
}
export interface BookPayload {
  doctor_id: number;
  date: string;
  time: string;
  reason: string;
}
export type UpdateAppointmentPayload = Partial<BookPayload>;
export interface CreateDoctorPayload {
  full_name: string;
  email: string;
  password: string;
  specialty_id: number;
  phone: string;
  experience: number;
  description: string;
}

// --- Phản hồi ---
export interface LoginResponse {
  token: string;
  user: User;
}
export type AppointmentResponse = { message: string; appointment: Appointment };
export type DoctorResponse = { message: string; doctor: Doctor };
export type RegisterResponse = { message: string; user: User };

// --- Sự kiện socket ---
export interface AppointmentUpdatedEvent {
  appointment_id: number;
  status: AppointmentStatus;
  diagnosis: string | null;
  prescription: string | null;
  patient_id: number;
}
export interface PaymentSuccessEvent {
  appointment_id: number;
  amount: number;
  status: AppointmentStatus;
  patient_id: number;
  doctor_id: number;
}
export interface NewAppointmentEvent {
  appointment: Appointment;
  doctor_id: number;
}
export interface AppointmentChangedEvent {
  appointment_id: number;
  action: 'cancelled' | 'updated' | 'reassigned' | 'paid';
  status: AppointmentStatus;
}
