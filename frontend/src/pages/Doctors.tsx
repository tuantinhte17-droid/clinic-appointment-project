import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import DoctorCard from '../components/site/DoctorCard';
import PageBanner from '../components/site/PageBanner';
import { Alert, SkeletonList } from '../components/ui';
import { api, errorMessage } from '../services/api';
import type { Doctor, Specialty } from '../types';

const ALL = 'ALL';

const Doctors = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [searchParams] = useSearchParams();
  const fromUrl = searchParams.get('specialty') ?? ALL;
  const [specialty, setSpecialty] = useState<string>(fromUrl);

  // Chọn chuyên khoa từ menu header khi đang ở sẵn trang này
  useEffect(() => setSpecialty(fromUrl), [fromUrl]);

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
    <>
      <PageBanner
        title="Đội ngũ bác sĩ"
        lead="Bác sĩ chuyên khoa giàu kinh nghiệm. Chọn bác sĩ theo chuyên khoa rồi đặt lịch khám trực tuyến."
        crumbs={[{ label: 'Đội ngũ bác sĩ' }]}
      />
    <div className="container page">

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

      {loading && <SkeletonList variant="cards" count={8} label="Đang tải danh sách bác sĩ…" />}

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
          <section key={name} className="mt-10 first-of-type:mt-6">
            <h2 className="mb-6 flex items-baseline gap-3 border-b-2 border-border pb-3 text-xl font-bold uppercase text-brand">
              <span className="relative after:absolute after:-bottom-[14px] after:left-0 after:h-0.5 after:w-full after:bg-care after:content-['']">
                Khoa {name}
              </span>
              <span className="text-sm font-medium normal-case text-muted-foreground">{list.length} bác sĩ</span>
            </h2>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {list.map((d) => (
                <li key={d.id}>
                  <DoctorCard doctor={d} />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
    </>
  );
};

export default Doctors;
