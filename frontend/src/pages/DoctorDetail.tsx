import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { Alert, Avatar, Loading } from '../components/ui';
import { api, errorMessage, isApiError } from '../services/api';
import type { Doctor } from '../types';
import { getDoctorImage, isDoctorAvailable } from '../utils/doctorImages';

const DoctorDetail = () => {
  const { id = '' } = useParams();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setDoctor(await api.getDoctor(id));
    } catch (err) {
      setError(
        isApiError(err) && err.status === 404
          ? 'Không tìm thấy bác sĩ này. Có thể hồ sơ đã bị gỡ.'
          : errorMessage(err, 'Không tải được hồ sơ bác sĩ.')
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const available = doctor ? isDoctorAvailable(doctor.available) : false;

  return (
    <div className="container page">
      <Link to="/doctors" className="back-link">
        <Icon name="arrowLeft" size={16} /> Danh sách bác sĩ
      </Link>

      {loading && <Loading message="Đang tải hồ sơ…" />}

      {!loading && error && (
        <Alert>
          {error} <Link to="/doctors">Xem bác sĩ khác</Link>
        </Alert>
      )}

      {!loading && !error && doctor && (
        <article className="profile">
          <header className="profile-head">
            <Avatar name={doctor.full_name} photo={getDoctorImage(doctor.id)} size={168} className="profile-photo" />
            <div className="profile-intro">
              <p className="profile-specialty">{doctor.specialty_name}</p>
              <h1>{doctor.full_name}</h1>
              <p className={`availability ${available ? 'is-on' : 'is-off'}`}>
                {available ? 'Đang nhận lịch khám' : 'Tạm ngưng nhận lịch'}
              </p>
              <ul className="contact">
                <li>
                  <Icon name="mail" size={16} /> <a href={`mailto:${doctor.email}`}>{doctor.email}</a>
                </li>
                {doctor.phone && (
                  <li>
                    <Icon name="phone" size={16} /> <a href={`tel:${doctor.phone}`}>{doctor.phone}</a>
                  </li>
                )}
              </ul>
              {available && (
                <Link to={`/book/${doctor.id}`} className="btn btn-primary btn-lg">
                  Đặt lịch với bác sĩ
                </Link>
              )}
            </div>
          </header>

          <div className="profile-body">
            <section className="prose">
              <h2>Giới thiệu</h2>
              <p>{doctor.description || 'Bác sĩ chuyên khoa, nhận khám theo lịch hẹn trước.'}</p>
              {doctor.specialty_description && (
                <>
                  <h3>Về khoa {doctor.specialty_name}</h3>
                  <p>{doctor.specialty_description}</p>
                </>
              )}
            </section>

            <aside className="facts">
              <h2>Thông tin khám</h2>
              <dl>
                <div>
                  <dt>Kinh nghiệm</dt>
                  <dd>{doctor.experience || 0} năm</dd>
                </div>
                <div>
                  <dt>Giờ nhận khám</dt>
                  <dd>08:00–10:30 và 14:00–16:30</dd>
                </div>
                <div>
                  <dt>Đặt cọc giữ chỗ</dt>
                  <dd>50.000đ qua mã QR</dd>
                </div>
                <div>
                  <dt>Nơi khám</dt>
                  <dd>Phòng Khám Đa Khoa Tình Dũng</dd>
                </div>
              </dl>
            </aside>
          </div>
        </article>
      )}
    </div>
  );
};

export default DoctorDetail;
