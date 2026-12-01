import type { ID } from './types';
import type { FieldErrors, Gender } from './students';
import { normalizePhone, validatePassword } from './students';

/* ================================================================== */
/* Model                                                               */
/* ================================================================== */

/** Trạng thái công tác (tách biệt với trạng thái tài khoản) */
export const TEACHER_STATUSES = ['working', 'on_leave', 'resigned', 'retired'] as const;
export type TeacherStatus = (typeof TEACHER_STATUSES)[number];

export const TEACHER_STATUS_LABELS: Record<TeacherStatus, string> = {
  working: 'Đang công tác',
  on_leave: 'Tạm nghỉ',
  resigned: 'Đã nghỉ việc',
  retired: 'Nghỉ hưu',
};

export const DEPARTMENTS = [
  'Khoa Công nghệ thông tin',
  'Khoa Kinh tế',
  'Khoa Ngoại ngữ',
  'Khoa Khoa học cơ bản',
  'Khoa Khoa học xã hội',
] as const;

export const DEGREES = ['Cử nhân', 'Kỹ sư', 'Thạc sĩ', 'Tiến sĩ', 'Phó Giáo sư', 'Giáo sư'] as const;

export const POSITIONS = ['Trợ giảng', 'Giảng viên', 'Giảng viên chính', 'Giảng viên cao cấp', 'Trưởng bộ môn', 'Phó trưởng khoa', 'Trưởng khoa'] as const;

export interface Teacher {
  id: ID;
  code: string;
  fullName: string;
  avatar: string | null;
  gender: Gender;
  dateOfBirth: string;
  email: string;
  phone: string;
  address: string;

  /** Thông tin công tác */
  department: string;
  position: string;
  startDate: string;
  status: TeacherStatus;

  /** Chuyên môn */
  degree: string;
  specialization: string;
  subjectIds: ID[];

  /** Tài khoản đăng nhập (role TEACHER) */
  userId: ID | null;

  createdAt: string;
  updatedAt: string;
  /** Soft delete */
  deletedAt: string | null;
}

/** Bản ghi gọn cho dropdown / tra cứu (lớp học, thời khóa biểu...) */
export interface TeacherOption {
  id: ID;
  code: string;
  fullName: string;
  subjectIds: ID[];
  status: TeacherStatus;
}

export interface TeacherListItem extends Teacher {
  subjectNames: string[];
  homeroomClasses: { id: ID; name: string }[];
  /** Số tiết / tuần trong học kỳ hiện tại */
  periodsPerWeek: number;
  username: string;
  accountActive: boolean | null;
}

export interface TeacherAccountInfo {
  id: ID;
  username: string;
  email: string;
  role: 'teacher';
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface TeacherDetail extends TeacherListItem {
  account: TeacherAccountInfo | null;
}

/** Lớp giáo viên phụ trách: chủ nhiệm và/hoặc giảng dạy */
export interface TeacherClassLoad {
  classId: ID;
  className: string;
  academicYearName: string;
  isHomeroom: boolean;
  subjects: { id: ID; name: string; periods: number }[];
  studentCount: number;
}

export const TEACHER_SORT_FIELDS = [
  'code',
  'fullName',
  'gender',
  'dateOfBirth',
  'department',
  'degree',
  'position',
  'email',
  'startDate',
  'periodsPerWeek',
  'status',
  'createdAt',
] as const;
export type TeacherSortField = (typeof TEACHER_SORT_FIELDS)[number];

export interface TeacherQuery {
  q?: string;
  status?: string; // phân cách bằng dấu phẩy
  gender?: string;
  department?: string;
  degree?: string;
  subjectId?: string;
  homeroom?: 'yes' | 'no' | '';
  startFrom?: string;
  startTo?: string;
  sort?: TeacherSortField;
  order?: 'asc' | 'desc';
  page?: string;
  pageSize?: string;
  ids?: string;
}

/* ================================================================== */
/* Input & validation                                                  */
/* ================================================================== */

export interface TeacherInput {
  code: string;
  fullName: string;
  avatar: string | null;
  gender: Gender | '';
  dateOfBirth: string;
  email: string;
  phone: string;
  address: string;

  department: string;
  position: string;
  startDate: string;
  status: TeacherStatus;

  degree: string;
  specialization: string;
  subjectIds: string[];

  account: {
    username: string;
    password: string;
    active: boolean;
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(0|\+84)\d{9,10}$/;
const CODE_RE = /^[A-Za-z0-9_-]{3,20}$/;
const USERNAME_RE = /^[A-Za-z0-9._-]{3,30}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(new Date(s).getTime());

export function validateTeacherInput(input: TeacherInput, mode: 'create' | 'update'): FieldErrors {
  const e: FieldErrors = {};
  const today = new Date().toISOString().slice(0, 10);

  // A. Cá nhân
  if (input.code && !CODE_RE.test(input.code)) e.code = 'Mã chỉ gồm chữ, số, "-" hoặc "_" (3-20 ký tự)';
  if (mode === 'update' && !input.code) e.code = 'Vui lòng nhập mã giáo viên';
  const name = input.fullName.trim();
  if (!name) e.fullName = 'Vui lòng nhập họ và tên';
  else if (name.length < 2 || name.length > 100) e.fullName = 'Họ và tên từ 2 đến 100 ký tự';
  if (!input.dateOfBirth) e.dateOfBirth = 'Vui lòng chọn ngày sinh';
  else if (!isValidDate(input.dateOfBirth)) e.dateOfBirth = 'Ngày sinh không hợp lệ';
  else if (input.dateOfBirth >= today) e.dateOfBirth = 'Ngày sinh phải trước ngày hôm nay';
  if (!input.gender) e.gender = 'Vui lòng chọn giới tính';
  if (!input.email.trim()) e.email = 'Vui lòng nhập email';
  else if (!EMAIL_RE.test(input.email.trim())) e.email = 'Email không hợp lệ';
  if (input.phone && !PHONE_RE.test(normalizePhone(input.phone))) e.phone = 'Số điện thoại không hợp lệ';
  if (input.address.length > 255) e.address = 'Địa chỉ tối đa 255 ký tự';

  // B. Công tác
  if (!input.department) e.department = 'Vui lòng chọn khoa / bộ môn';
  if (input.startDate && !isValidDate(input.startDate)) e.startDate = 'Ngày vào làm không hợp lệ';
  if (input.startDate && input.dateOfBirth && input.startDate <= input.dateOfBirth) e.startDate = 'Ngày vào làm phải sau ngày sinh';
  if (!input.status) e.status = 'Vui lòng chọn trạng thái';

  // C. Chuyên môn
  if (input.specialization.length > 150) e.specialization = 'Tối đa 150 ký tự';

  // D. Tài khoản
  const a = input.account;
  if (!a.username) e['account.username'] = 'Vui lòng nhập tên đăng nhập';
  else if (!USERNAME_RE.test(a.username)) e['account.username'] = 'Chỉ gồm chữ, số, ".", "-", "_" (3-30 ký tự)';
  if (mode === 'create') {
    if (!a.password) e['account.password'] = 'Vui lòng nhập mật khẩu khởi tạo';
    else {
      const pwErr = validatePassword(a.password);
      if (pwErr) e['account.password'] = pwErr;
    }
  }
  return e;
}

export function emptyTeacherInput(): TeacherInput {
  return {
    code: '',
    fullName: '',
    avatar: null,
    gender: '',
    dateOfBirth: '',
    email: '',
    phone: '',
    address: '',
    department: '',
    position: 'Giảng viên',
    startDate: new Date().toISOString().slice(0, 10),
    status: 'working',
    degree: 'Thạc sĩ',
    specialization: '',
    subjectIds: [],
    account: { username: '', password: '', active: true },
  };
}
