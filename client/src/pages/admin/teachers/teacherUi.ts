import { TEACHER_STATUS_LABELS, type TeacherDetail, type TeacherInput, type TeacherStatus } from '@sm/shared';
import type { BadgeTone } from '../../../components/StatusBadge';

export const TEACHER_STATUS_TONE: Record<TeacherStatus, BadgeTone> = {
  working: 'success',
  on_leave: 'warning',
  resigned: 'error',
  retired: 'neutral',
};

export const teacherStatusBadge = (s: TeacherStatus) => ({ label: TEACHER_STATUS_LABELS[s], tone: TEACHER_STATUS_TONE[s] });

export function detailToInput(d: TeacherDetail): TeacherInput {
  return {
    code: d.code,
    fullName: d.fullName,
    avatar: d.avatar,
    gender: d.gender,
    dateOfBirth: d.dateOfBirth,
    email: d.email,
    phone: d.phone,
    address: d.address,
    department: d.department,
    position: d.position,
    startDate: d.startDate,
    status: d.status,
    degree: d.degree,
    specialization: d.specialization,
    subjectIds: [...d.subjectIds],
    account: { username: d.account?.username ?? d.code.toLowerCase(), password: '', active: d.account?.active ?? true },
  };
}

/** Cột mặc định bị ẩn trên danh sách */
export const DEFAULT_HIDDEN_TEACHER_COLUMNS = ['phone', 'position', 'startDate', 'dateOfBirth'];

export { formatDate } from '../students/studentUi';
