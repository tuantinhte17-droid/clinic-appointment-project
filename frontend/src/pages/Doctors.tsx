import { useCallback, useEffect, useMemo, useState } from 'react';
import DoctorRow from '../components/DoctorRow';
import Icon from '../components/Icon';
import { Alert, Loading } from '../components/ui';
import { api, errorMessage } from '../services/api';
import type { Doctor, Specialty } from '../types';

const ALL = 'ALL';

const Doctors = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState<string>(ALL);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docs, specs] = await Promise.all([api.getDoctors(), api.getSpecialties().catch(() => [] as Specialty[])]);
      setDoctors(docs || []);
      setSpecialties(specs || []);
    } catch (err) {
      setError(errorMessage(err, 'Không tải được danh sách bác sĩ.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return doctors.filter((d) => {
      const matchQ = !q || d.full_name.toLowerCase().includes(q) || d.specialty_name?.toLowerCase().includes(q);
      const matchS = specialty === ALL || String(d.specialty_id) === specialty;
      return matchQ && matchS;
    });
  }, [doctors, query, specialty]);

  // Khi xem tất cả: nhóm theo chuyên khoa như danh bạ phòng khám
  const groups = useMemo(() => {
    const map = new Map<string, Doctor[]>();
    filtered.forEach((d) => {
      const key = d.specialty_name || 'Khác';
      map.set(key, [...(map.get(key) ?? []), d]);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const reset = () => {
    setQuery('');
    setSpecialty(ALL);
  };

  return (
    <div className="container page">
      <header className="page-head">
        <h1>Đội ngũ bác sĩ</h1>
        <p className="lead">Chọn bác sĩ theo chuyên khoa rồi đặt lịch khám trực tuyến.</p>
      </header>

      <div className="filters">
        <label className="search" htmlFor="doctor-search">
          <Icon name="search" size={18} />
          <span className="sr-only">Tìm bác sĩ</span>
          <input
            id="doctor-search"
            type="search"
            placeholder="Tên bác sĩ hoặc chuyên khoa"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="segmented" role="group" aria-label="Lọc theo chuyên khoa">
          <button type="button" aria-pressed={specialty === ALL} onClick={() => setSpecialty(ALL)}>
            Tất cả
          </button>
          {specialties.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={specialty === String(s.id)}
              onClick={() => setSpecialty(String(s.id))}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {loading && <Loading message="Đang tải danh sách bác sĩ…" />}

      {!loading && error && (
        <Alert>
          {error}{' '}
          <button type="button" className="link-btn" onClick={load}>
            Tải lại
          </button>
        </Alert>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="empty">
          <h2>Không có bác sĩ nào khớp</h2>
          <p>Thử từ khoá khác hoặc xem tất cả chuyên khoa.</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={reset}>
            Xoá bộ lọc
          </button>
        </div>
      )}

      {!loading &&
        !error &&
        groups.map(([name, list]) => (
          <section key={name} className="roster-group">
            <h2 className="roster-group-title">
              {name} <span>{list.length} bác sĩ</span>
            </h2>
            <ul className="roster">
              {list.map((d) => (
                <DoctorRow key={d.id} doctor={d} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
};

export default Doctors;
