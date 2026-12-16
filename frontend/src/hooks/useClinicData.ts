import { useEffect, useState } from 'react';
import { api } from '@/services/api';
import type { Doctor, Specialty } from '@/types';

// Header, footer và trang chủ cùng cần danh sách chuyên khoa (ít khi đổi): tải một lần, dùng chung.
let specialtiesReq: Promise<Specialty[]> | null = null;

const loadSpecialties = () => {
  specialtiesReq ??= api.getSpecialties().catch((err) => {
    specialtiesReq = null; // cho phép thử lại ở lần gọi sau
    throw err;
  });
  return specialtiesReq;
};

export const useSpecialties = () => {
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  useEffect(() => {
    let alive = true;
    loadSpecialties()
      .then((list) => alive && setSpecialties(list || []))
      .catch(() => alive && setSpecialties([]));
    return () => {
      alive = false;
    };
  }, []);
  return specialties;
};

export const useDoctors = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api
      .getDoctors()
      .then((list) => alive && setDoctors(list || []))
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);
  return { doctors, loading, failed };
};
