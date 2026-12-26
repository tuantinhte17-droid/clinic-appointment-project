/**
 * Ảnh đại diện bác sĩ theo doctors.id trong dữ liệu seed.
 * Dữ liệu bác sĩ là dữ liệu mẫu nên dùng ảnh minh hoạ, không dùng ảnh người thật:
 * avatar "Avataaars" của Pablo Stanley, tạo qua DiceBear, giấy phép "Free for personal and commercial use"
 * (https://avataaars.com/, ghi trong <metadata> của từng file SVG).
 * Bác sĩ không có trong danh sách sẽ hiện chữ cái đầu của tên.
 */
const DOCTOR_IMAGES: Record<number, string> = {
  1: '/images/doctors/doctor-1.svg',
  2: '/images/doctors/doctor-2.svg',
  3: '/images/doctors/doctor-3.svg',
  4: '/images/doctors/doctor-4.svg',
  5: '/images/doctors/doctor-5.svg',
  6: '/images/doctors/doctor-6.svg',
  7: '/images/doctors/doctor-7.svg',
  8: '/images/doctors/doctor-8.svg'
};

export const getDoctorImage = (doctorId?: number | null): string | null =>
  (doctorId != null && DOCTOR_IMAGES[doctorId]) || null;

export const isDoctorAvailable = (available: number | boolean | null | undefined): boolean =>
  available === true || available === 1;
