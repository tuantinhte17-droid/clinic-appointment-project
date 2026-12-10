// Ảnh chân dung bác sĩ theo doctors.id trong dữ liệu seed
const DOCTOR_IMAGES: Record<number, string> = {
  1: '/images/doctors/nguyen-van-an.png',
  2: '/images/doctors/dang-thi-mai.jpg',
  3: '/images/doctors/le-minh-cuong.jpg',
  4: '/images/doctors/pham-thu-ha.jpg',
  5: '/images/doctors/hoang-van-duc.jpg',
  6: '/images/doctors/vu-thi-lan.png'
};

export const getDoctorImage = (doctorId?: number | null): string | null =>
  (doctorId != null && DOCTOR_IMAGES[doctorId]) || null;

export const isDoctorAvailable = (available: number | boolean | null | undefined): boolean =>
  available === true || available === 1;
