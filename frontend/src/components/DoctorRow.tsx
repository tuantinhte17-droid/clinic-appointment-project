import { Link } from 'react-router-dom';
import type { Doctor } from '../types';
import { getDoctorImage, isDoctorAvailable } from '../utils/doctorImages';
import { Avatar } from './ui';

/** Một dòng trong danh bạ bác sĩ */
const DoctorRow = ({ doctor }: { doctor: Doctor }) => {
  const available = isDoctorAvailable(doctor.available);

  return (
    <li className={`doctor-row ${available ? '' : 'is-off'}`}>
      <Avatar name={doctor.full_name} photo={getDoctorImage(doctor.id)} size={88} className="doctor-row-photo" />
      <div className="doctor-row-body">
        <h3 className="doctor-row-name">
          <Link to={`/doctors/${doctor.id}`}>{doctor.full_name}</Link>
        </h3>
        <p className="doctor-row-meta">
          {doctor.specialty_name}, {doctor.experience || 0} năm kinh nghiệm
        </p>
        <p className="doctor-row-desc">{doctor.description || 'Bác sĩ chuyên khoa, nhận khám theo lịch hẹn trước.'}</p>
      </div>
      <div className="doctor-row-actions">
        {available ? (
          <Link to={`/book/${doctor.id}`} className="btn btn-primary btn-sm">
            Đặt lịch
          </Link>
        ) : (
          <span className="doctor-row-off">Tạm ngưng nhận lịch</span>
        )}
        <Link to={`/doctors/${doctor.id}`} className="btn btn-quiet btn-sm">
          Xem hồ sơ
        </Link>
      </div>
    </li>
  );
};

export default DoctorRow;
