import type { Role } from './permissions';

export type ID = string;

export interface User {
  id: ID;
  username: string;
  fullName: string;
  role: Role;
  active: boolean;
  /** Liên kết tới hồ sơ sinh viên / giáo viên tương ứng */
  profileId?: ID;
  /** Email đăng nhập (unique nếu có) */
  email?: string;
  /** Bắt buộc đổi mật khẩu ở lần đăng nhập tiếp theo */
  mustChangePassword?: boolean;
  lastLoginAt?: string | null;
}

/** Lớp học phần: một môn, một học kỳ, một GV đứng lớp */
export interface ClassRoom {
  id: ID;
  name: string;
  /** Môn học của lớp học phần */
  subjectId: ID | null;
  academicYearId: ID;
  /** Học kỳ (thuộc năm học) */
  termId: ID | null;
  /** Thời gian học của lớp (mặc định theo học kỳ) */
  startDate: string;
  endDate: string;
  /** GV đứng lớp (tên trường giữ nguyên để tương thích dữ liệu cũ) */
  homeroomTeacherId: ID | null;
  /** Sinh viên học lớp học phần (thêm / xóa trực tiếp, không theo lớp học chung) */
  studentIds: ID[];
}

/** Body thêm / xóa sinh viên của lớp học phần */
export interface ClassMembersInput {
  studentIds: ID[];
}

export const CLASS_STATUSES = ['upcoming', 'ongoing', 'ended'] as const;
export type ClassStatus = (typeof CLASS_STATUSES)[number];
export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  upcoming: 'Sắp mở',
  ongoing: 'Đang diễn ra',
  ended: 'Đã kết thúc',
};

/** Trạng thái lớp tính theo ngày bắt đầu / kết thúc so với hôm nay */
export function classStatus(c: Pick<ClassRoom, 'startDate' | 'endDate'>, today = new Date().toISOString().slice(0, 10)): ClassStatus | null {
  if (!c.startDate || !c.endDate) return null;
  if (today < c.startDate) return 'upcoming';
  if (today > c.endDate) return 'ended';
  return 'ongoing';
}

export interface Subject {
  id: ID;
  /** Mã môn chuẩn CĐ/ĐH: 3 chữ cái mã ngành + 4 chữ số, vd INT2204 */
  code: string;
  name: string;
  /** Số tín chỉ */
  credits: number;
}

/** Mã môn: 3 chữ cái in hoa (mã ngành) + 4 chữ số (cấp học + số thứ tự), vd INT2204 */
export const SUBJECT_CODE_RE = /^[A-Z]{3}\d{4}$/;
export const DEFAULT_CREDITS = 4;
export const MIN_CREDITS = 1;
export const MAX_CREDITS = 10;

/** Kiểm tra dữ liệu môn học (dùng chung client / server) */
export function validateSubject(input: { code?: string; name?: string; credits?: number | string }): string | null {
  const code = (input.code ?? '').trim().toUpperCase();
  if (!code) return 'Vui lòng nhập mã môn';
  if (!SUBJECT_CODE_RE.test(code)) return 'Mã môn gồm 3 chữ cái + 4 chữ số, vd: INT2204';
  const name = (input.name ?? '').trim();
  if (!name) return 'Vui lòng nhập tên môn';
  if (name.length > 150) return 'Tên môn tối đa 150 ký tự';
  const credits = Number(input.credits);
  if (!Number.isInteger(credits) || credits < MIN_CREDITS || credits > MAX_CREDITS) {
    return `Số tín chỉ là số nguyên từ ${MIN_CREDITS} đến ${MAX_CREDITS}`;
  }
  return null;
}

export interface Term {
  id: ID;
  name: string;
  startDate: string;
  endDate: string;
}

export interface AcademicYear {
  id: ID;
  name: string;
  startDate: string;
  endDate: string;
  /** Tính theo ngày khi trả về từ API (không chỉnh tay) */
  isCurrent: boolean;
  terms: Term[];
  currentTermId: ID | null;
}

/** Một tiết học trong tuần. Môn + học kỳ luôn lấy theo lớp học phần. */
/* Thời khóa biểu: xem ./timetable.ts */

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: ID;
  studentId: ID;
  classId: ID;
  date: string;
  status: AttendanceStatus;
  note?: string;
}

/** Cột điểm: Chuyên cần, Định kỳ, Giữa kỳ, Cuối kỳ (thứ tự hiển thị) */
export const GRADE_TYPES = ['diligence', 'periodic', 'midterm', 'final'] as const;
export type GradeType = (typeof GRADE_TYPES)[number];

export const GRADE_TYPE_LABELS: Record<GradeType, string> = {
  diligence: 'Chuyên cần',
  periodic: 'Định kỳ',
  midterm: 'Giữa kỳ',
  final: 'Cuối kỳ',
};

/** Hệ số tính điểm trung bình */
export const GRADE_WEIGHTS: Record<GradeType, number> = { diligence: 1, periodic: 1, midterm: 2, final: 3 };

/** Mô tả hệ số, vd "Chuyên cần ×1 · Định kỳ ×1 · Giữa kỳ ×2 · Cuối kỳ ×3" */
export const GRADE_WEIGHTS_LABEL = GRADE_TYPES.map((t) => `${GRADE_TYPE_LABELS[t]} ×${GRADE_WEIGHTS[t]}`).join(' · ');

/**
 * Điểm của sinh viên tại một lớp học phần (khóa: sinh viên + lớp học phần + loại điểm).
 * Môn học và học kỳ luôn lấy theo lớp học phần (lưu kèm để tra cứu / tổng hợp theo môn).
 */
export interface Grade {
  id: ID;
  studentId: ID;
  /** Lớp học phần */
  classId: ID;
  subjectId: ID;
  termId: ID;
  type: GradeType;
  score: number;
}

export interface Notification {
  id: ID;
  senderId: ID;
  /** classId nhận thông báo */
  classId: ID;
  title: string;
  content: string;
  createdAt: string;
}

export interface NotificationView extends Notification {
  senderName: string;
  className: string;
}

export interface Activity {
  id: ID;
  actor: string;
  action: string;
  target: string;
  createdAt: string;
}

export interface AdminDashboardStats {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalSubjects: number;
  attendanceRate: number; // 0..100
  currentAcademicYear: { id: ID; name: string } | null;
  currentTerm: { id: ID; name: string } | null;
  recentActivities: Activity[];
}

export interface AuthResponse {
  token: string;
  user: User;
}
