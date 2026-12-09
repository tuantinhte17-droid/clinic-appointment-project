// Tiện ích ngày giờ (theo giờ địa phương của trình duyệt)

export const MORNING_SLOTS = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'] as const;
export const AFTERNOON_SLOTS = ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30'] as const;
export const ALL_SLOTS: readonly string[] = [...MORNING_SLOTS, ...AFTERNOON_SLOTS];

export const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const pad = (n: number) => String(n).padStart(2, '0');
const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Hôm nay dạng YYYY-MM-DD (toISOString() là UTC nên sai trước 7h sáng ở VN). */
export const localToday = (): string => toYMD(new Date());

export const addDays = (ymd: string, days: number): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return toYMD(new Date(y, m - 1, d + days));
};

/** Ghép "YYYY-MM-DD" + "HH:MM" thành Date theo giờ địa phương. */
export const toLocalDateTime = (dateStr?: string, timeStr?: string): Date | null => {
  if (!dateStr || !timeStr) return null;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = timeStr.split(':').map(Number);
  if ([y, mo, d, h, mi].some(Number.isNaN)) return null;
  return new Date(y, mo - 1, d, h, mi, 0, 0);
};

/** true nếu khung giờ đã qua so với hiện tại. */
export const isSlotPast = (dateStr: string, timeStr: string): boolean => {
  const dt = toLocalDateTime(dateStr, timeStr);
  return !dt || dt <= new Date();
};

/** Khung giờ tương lai đầu tiên trong ngày, không có thì trả về khung đầu tiên. */
export const getDefaultTime = (dateStr: string): string =>
  ALL_SLOTS.find((s) => !isSlotPast(dateStr, s)) ?? ALL_SLOTS[0];

/** Hôm nay hoặc ngày mai – ngày đầu tiên còn khung giờ trong tương lai. */
export const firstBookableDate = (): string => {
  const today = localToday();
  return ALL_SLOTS.some((s) => !isSlotPast(today, s)) ? today : addDays(today, 1);
};

export const formatDateVN = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(dateStr);
};

export const weekdayOf = (dateStr: string): string => {
  const dt = toLocalDateTime(dateStr, '00:00');
  return dt ? WEEKDAYS[dt.getDay()] : '';
};

/** "Hôm nay", "Ngày mai" hoặc "Thứ Năm" */
export const relativeDay = (dateStr: string): string => {
  const today = localToday();
  if (dateStr === today) return 'Hôm nay';
  if (dateStr === addDays(today, 1)) return 'Ngày mai';
  if (dateStr === addDays(today, -1)) return 'Hôm qua';
  return weekdayOf(dateStr);
};

export const formatVND = (amount: number | string | null | undefined): string =>
  `${Number(amount || 0).toLocaleString('vi-VN')}đ`;

/** Chữ cái đầu của tên (tên Việt: lấy từ cuối). */
export const initialOf = (fullName?: string | null): string =>
  fullName?.trim().split(/\s+/).pop()?.charAt(0).toUpperCase() || '?';
