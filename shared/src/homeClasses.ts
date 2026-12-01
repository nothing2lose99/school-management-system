import type { ID } from './types';
import type { FieldErrors } from './students';

/**
 * Lớp học chung (lớp sinh hoạt / lớp hành chính): sinh viên cùng khóa, cùng ngành.
 * Ví dụ DHCNTT21A = Công nghệ thông tin · Khóa 21 · lớp A (không phân loại hệ đào tạo).
 * Mỗi sinh viên thuộc 1 lớp chung (Student.classId); lớp học phần chọn các lớp chung tham gia.
 */

/** Số năm đào tạo mặc định khi tạo lớp mới (năm tốt nghiệp = năm nhập học + 4) */
export const DEFAULT_TRAINING_YEARS = 4;

export const MAJORS = [
  'Công nghệ thông tin',
  'Kỹ thuật phần mềm',
  'Hệ thống thông tin',
  'An toàn thông tin',
  'Quản trị kinh doanh',
  'Kế toán',
  'Ngôn ngữ Anh',
] as const;

export interface HomeClass {
  id: ID;
  /** Mã lớp, vd DHCNTT21A */
  code: string;
  department: string;
  major: string;
  /** Năm nhập học — khóa = 2 số cuối (2021 → K21) */
  startYear: number;
  /** Năm dự kiến tốt nghiệp */
  endYear: number;
  /** GV chủ nhiệm / cố vấn học tập */
  advisorTeacherId: ID | null;
}

/** Thông tin lớp chung kèm số liệu (API trả về) */
export interface HomeClassListItem extends HomeClass {
  studentCount: number;
  advisorName: string;
  /** Số lớp học phần lớp chung đang tham gia */
  sectionCount: number;
}

export const HOME_CLASS_CODE_RE = /^[A-Z0-9]{4,15}$/;

/* ---------------- Trạng thái lớp học chung (theo khóa đào tạo) ----------------
 * Khóa học bắt đầu từ 01/09 năm nhập học, kết thúc 31/08 năm tốt nghiệp (dự kiến).
 *  - Chưa khai giảng: trước 01/09 năm nhập học
 *  - Đang đào tạo:    trong khoảng thời gian đào tạo (kèm năm học thứ mấy)
 *  - Đã kết thúc:     sau 31/08 năm tốt nghiệp → không nhận thêm sinh viên
 */
export const HOME_CLASS_STATUSES = ['upcoming', 'ongoing', 'ended'] as const;
export type HomeClassStatus = (typeof HOME_CLASS_STATUSES)[number];
export const HOME_CLASS_STATUS_LABELS: Record<HomeClassStatus, string> = {
  upcoming: 'Chưa khai giảng',
  ongoing: 'Đang đào tạo',
  ended: 'Đã kết thúc',
};

export const homeClassStartDate = (c: Pick<HomeClass, 'startYear'>) => `${c.startYear}-09-01`;
export const homeClassEndDate = (c: Pick<HomeClass, 'endYear'>) => `${c.endYear}-08-31`;

export function homeClassStatus(c: Pick<HomeClass, 'startYear' | 'endYear'>, today = new Date().toISOString().slice(0, 10)): HomeClassStatus {
  if (today < homeClassStartDate(c)) return 'upcoming';
  if (today > homeClassEndDate(c)) return 'ended';
  return 'ongoing';
}

/** Năm học thứ mấy của khóa (1..số năm đào tạo), null nếu chưa / hết thời gian đào tạo */
export function homeClassStudyYear(c: Pick<HomeClass, 'startYear' | 'endYear'>, today = new Date().toISOString().slice(0, 10)) {
  if (homeClassStatus(c, today) !== 'ongoing') return null;
  const [y, m] = today.split('-').map(Number);
  const schoolYear = m >= 9 ? y : y - 1; // năm học bắt đầu từ tháng 9
  return { current: schoolYear - c.startYear + 1, total: c.endYear - c.startYear };
}

/** Rule: lớp đã kết thúc khóa đào tạo không nhận thêm sinh viên. Trả về lý do nếu không được thêm. */
export function homeClassAddBlockedReason(c: Pick<HomeClass, 'code' | 'startYear' | 'endYear'>, today?: string): string | null {
  return homeClassStatus(c, today) === 'ended'
    ? `Lớp ${c.code} đã kết thúc khóa đào tạo (${c.startYear} - ${c.endYear}), không thể thêm sinh viên`
    : null;
}

export const cohortLabel = (c: Pick<HomeClass, 'startYear' | 'endYear'>) =>
  `K${String(c.startYear).slice(-2)} (${c.startYear} - ${c.endYear})`;

export function validateHomeClass(i: Partial<HomeClass>): FieldErrors {
  const e: FieldErrors = {};
  const code = String(i.code ?? '').trim().toUpperCase();
  if (!code) e.code = 'Vui lòng nhập mã lớp';
  else if (!HOME_CLASS_CODE_RE.test(code)) e.code = 'Mã lớp gồm 4-15 chữ in hoa hoặc số, không dấu cách (vd DHCNTT21A)';
  if (!String(i.department ?? '').trim()) e.department = 'Vui lòng chọn khoa';
  if (!String(i.major ?? '').trim()) e.major = 'Vui lòng chọn ngành';
  const start = Number(i.startYear);
  const end = Number(i.endYear);
  if (!Number.isInteger(start) || start < 2000 || start > 2100) e.startYear = 'Năm nhập học không hợp lệ';
  if (!Number.isInteger(end) || end < 2000 || end > 2100) e.endYear = 'Năm tốt nghiệp không hợp lệ';
  else if (!e.startYear && end <= start) e.endYear = 'Năm tốt nghiệp phải sau năm nhập học';
  else if (!e.startYear && end - start > 7) e.endYear = 'Thời gian đào tạo tối đa 7 năm';
  return e;
}
