import {
  BriefcaseMedical,
  ClipboardCheck,
  Droplet,
  Ear,
  Eye,
  Microscope,
  ScanFace,
  Stethoscope,
  type LucideIcon
} from 'lucide-react';

/**
 * Thông tin phòng khám dùng chung cho header, footer, trang chủ.
 * Hotline và email đang là số/địa chỉ mẫu: thay bằng thông tin thật trước khi đưa lên mạng.
 */
export const CLINIC = {
  name: 'Phòng Khám Đa Khoa Tình Dũng',
  shortName: 'Tình Dũng',
  tagline: 'Tận tâm chăm sóc sức khoẻ gia đình bạn',
  address: '868 Quỳnh Ngọc, Quỳnh Hải, Nghệ An',
  hotline: '0238 3866 868',
  email: 'lienhe@phongkhamtinhdung.vn',
  founded: 2015,
  hours: [
    { days: 'Thứ Hai – Thứ Sáu', time: '07:30 – 20:00' },
    { days: 'Thứ Bảy, Chủ Nhật', time: '08:00 – 17:30' }
  ]
};

export const telHref = `tel:${CLINIC.hotline.replace(/\s/g, '')}`;

/** Icon theo tên chuyên khoa trong dữ liệu (bảng specialties). */
export const specialtyIcon = (name?: string | null): LucideIcon => {
  const n = (name ?? '').toLowerCase();
  if (n.includes('răng')) return ScanFace;
  if (n.includes('da')) return Droplet;
  if (n.includes('tai') || n.includes('mũi') || n.includes('họng')) return Ear;
  if (n.includes('mắt')) return Eye;
  return Stethoscope;
};

export interface Service {
  title: string;
  text: string;
  icon: LucideIcon;
  /** Từ khoá tên chuyên khoa để dẫn tới danh sách bác sĩ tương ứng */
  specialty?: string;
}

export const SERVICES: Service[] = [
  {
    title: 'Nha khoa tổng quát',
    text: 'Lấy cao răng, trám răng, điều trị tuỷ, nhổ răng khôn và chỉnh nha.',
    icon: ScanFace,
    specialty: 'răng'
  },
  {
    title: 'Da liễu, chăm sóc da',
    text: 'Điều trị mụn trứng cá, viêm da, nấm da; tư vấn trị nám và chăm sóc da chuyên sâu.',
    icon: Droplet,
    specialty: 'da liễu'
  },
  {
    title: 'Nội soi Tai Mũi Họng',
    text: 'Nội soi chẩn đoán viêm xoang, viêm họng, viêm tai giữa cho người lớn và trẻ nhỏ.',
    icon: Ear,
    specialty: 'tai'
  },
  {
    title: 'Đo khúc xạ, khám mắt',
    text: 'Đo thị lực, cận thị, loạn thị; khám khô mắt và viêm kết mạc.',
    icon: Eye,
    specialty: 'mắt'
  }
];

export const STEPS = [
  { title: 'Đặt lịch trực tuyến', text: 'Chọn chuyên khoa, bác sĩ và giờ khám ngay trên website.', icon: ClipboardCheck },
  { title: 'Đặt cọc giữ chỗ', text: 'Đặt cọc qua VNPay, lịch được xác nhận ngay khi thanh toán xong.', icon: BriefcaseMedical },
  { title: 'Đến khám đúng giờ', text: 'Có mặt trước 10–15 phút, báo mã lịch hẹn tại quầy tiếp đón.', icon: Stethoscope },
  { title: 'Nhận kết quả', text: 'Bác sĩ ghi chẩn đoán và đơn thuốc, xem lại trong mục Lịch hẹn của tôi.', icon: Microscope }
];

export const HEALTH_TIPS = [
  {
    tag: 'Răng miệng',
    title: 'Lấy cao răng bao lâu một lần là hợp lý?',
    text: 'Nên lấy cao răng 6 tháng một lần để ngừa viêm nướu và hôi miệng, người hút thuốc có thể cần dày hơn.'
  },
  {
    tag: 'Tai Mũi Họng',
    title: 'Viêm xoang khi giao mùa: dấu hiệu cần đi khám',
    text: 'Nghẹt mũi kéo dài trên 10 ngày, đau nhức vùng mặt hoặc sốt cao là lúc nên nội soi kiểm tra.'
  },
  {
    tag: 'Mắt',
    title: 'Trẻ học online nhiều: khi nào cần đo lại thị lực?',
    text: 'Trẻ nheo mắt, dụi mắt, ngồi sát màn hình là dấu hiệu nên đo khúc xạ, tốt nhất 6 tháng một lần.'
  }
];
