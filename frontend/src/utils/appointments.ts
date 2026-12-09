import type { Appointment, AppointmentStatus } from '../types';
import { toLocalDateTime } from './datetime';

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã khám',
  CANCELLED: 'Đã huỷ'
};

export const STATUS_ORDER: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

const timeOf = (a: Appointment) => toLocalDateTime(a.date, a.time)?.getTime() ?? 0;

/** Lịch còn hiệu lực và chưa tới giờ. */
export const isUpcoming = (a: Appointment, now = Date.now()): boolean =>
  (a.status === 'PENDING' || a.status === 'CONFIRMED') && timeOf(a) > now;

/**
 * Chia danh sách thành:
 * - upcoming: lịch sắp tới, gần nhất lên đầu
 * - past: lịch đã qua / đã khám / đã huỷ, mới nhất lên đầu
 */
export const splitByTime = (list: Appointment[]) => {
  const now = Date.now();
  const upcoming = list.filter((a) => isUpcoming(a, now)).sort((a, b) => timeOf(a) - timeOf(b));
  const past = list.filter((a) => !isUpcoming(a, now)).sort((a, b) => timeOf(b) - timeOf(a));
  return { upcoming, past };
};

export const countByStatus = (list: Appointment[]): Record<AppointmentStatus | 'ALL', number> => {
  const counts = { ALL: list.length, PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
  list.forEach((a) => {
    counts[a.status] += 1;
  });
  return counts;
};

/** Đã tới (hoặc qua) giờ hẹn – bác sĩ mới được ghi kết quả khám. */
export const isTimeReached = (a: Appointment): boolean => {
  const dt = toLocalDateTime(a.date, a.time);
  return !!dt && Date.now() >= dt.getTime();
};
