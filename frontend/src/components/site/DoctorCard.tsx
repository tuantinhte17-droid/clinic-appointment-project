import { Award, CalendarCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { initialOf } from '@/utils/datetime';
import type { Doctor } from '@/types';
import { getDoctorImage, isDoctorAvailable } from '@/utils/doctorImages';

/** Thẻ bác sĩ: ảnh chân dung lớn, tên, chuyên khoa, nút đặt lịch. */
const DoctorCard = ({ doctor }: { doctor: Doctor }) => {
  const available = isDoctorAvailable(doctor.available);
  const photo = getDoctorImage(doctor.id);

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_12px_30px_-24px_rgba(14,42,71,0.5)] transition-[box-shadow,transform] hover:-translate-y-1 hover:shadow-[0_24px_40px_-24px_rgba(14,42,71,0.45)]">
      <Link to={`/doctors/${doctor.id}`} className="relative block aspect-[4/4.2] overflow-hidden bg-mist" tabIndex={-1} aria-hidden="true">
        {photo ? (
          <img
            src={photo}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-6xl font-bold text-brand/40">{initialOf(doctor.full_name)}</span>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-brand shadow-sm">
          {doctor.specialty_name}
        </span>
        {!available && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/75 py-1.5 text-center text-xs font-medium text-white">
            Tạm ngưng nhận lịch
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Bác sĩ</p>
        <h3 className="mt-1 text-lg font-bold text-ink">
          <Link to={`/doctors/${doctor.id}`} className="text-ink no-underline hover:text-brand">
            {doctor.full_name}
          </Link>
        </h3>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <Award className="size-4 text-care" aria-hidden="true" />
          {doctor.experience || 0} năm kinh nghiệm
        </p>

        <div className="mt-auto flex gap-2 pt-5">
          {available ? (
            <Link
              to={`/book/${doctor.id}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-brand px-3 py-2.5 text-sm font-semibold text-white hover:bg-brand-deep hover:text-white"
            >
              <CalendarCheck className="size-4" aria-hidden="true" />
              Đặt lịch
            </Link>
          ) : null}
          <Link
            to={`/doctors/${doctor.id}`}
            className="inline-flex flex-1 items-center justify-center rounded-md border border-brand/30 px-3 py-2.5 text-sm font-semibold text-brand hover:bg-accent"
          >
            Xem hồ sơ
          </Link>
        </div>
      </div>
    </article>
  );
};

export default DoctorCard;
