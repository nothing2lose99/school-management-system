import {
  STUDENT_STATUS_LABELS,
  type StudentDetail,
  type StudentInput,
  type StudentStatus,
} from '@sm/shared';
import type { BadgeTone } from '../../../components/StatusBadge';

export const STATUS_TONE: Record<StudentStatus, BadgeTone> = {
  studying: 'success',
  reserved: 'warning',
  dropped: 'error',
  graduated: 'info',
};

export const statusBadge = (s: StudentStatus) => ({ label: STUDENT_STATUS_LABELS[s], tone: STATUS_TONE[s] });

export const formatDate = (iso?: string | null) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

/** Chuyển dữ liệu chi tiết sang giá trị form chỉnh sửa */
export function detailToInput(d: StudentDetail): StudentInput {
  return {
    code: d.code,
    fullName: d.fullName,
    avatar: d.avatar,
    gender: d.gender,
    dateOfBirth: d.dateOfBirth,
    email: d.email,
    phone: d.phone,
    address: d.address,
    academicYearId: d.academicYearId ?? '',
    classId: d.classId ?? '',
    enrollmentDate: d.enrollmentDate,
    status: d.status,
    guardian: { ...d.guardian },
    account: { username: d.account?.username ?? d.code.toLowerCase(), password: '', active: d.account?.active ?? true },
  };
}

/** Cột mặc định bị ẩn trên danh sách (có thể bật lại qua nút "Cột") */
export const DEFAULT_HIDDEN_COLUMNS = ['phone', 'academicYear'];
