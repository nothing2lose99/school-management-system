import type { ID } from './types';

/* ================================================================== */
/* Model                                                               */
/* ================================================================== */

/** Trạng thái học tập (tách biệt với trạng thái tài khoản) */
export const STUDENT_STATUSES = ['studying', 'reserved', 'dropped', 'graduated'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  studying: 'Đang học',
  reserved: 'Bảo lưu',
  dropped: 'Thôi học',
  graduated: 'Đã tốt nghiệp',
};

export const GENDER_LABELS = { male: 'Nam', female: 'Nữ' } as const;
export type Gender = keyof typeof GENDER_LABELS;

export const GUARDIAN_RELATIONSHIPS = ['Bố', 'Mẹ', 'Ông', 'Bà', 'Anh/Chị', 'Người giám hộ'] as const;

export interface Guardian {
  fullName: string;
  relationship: string;
  phone: string;
  email: string;
}

export interface Student {
  id: ID;
  code: string;
  fullName: string;
  /** Data URL ảnh đại diện (đã thu nhỏ) */
  avatar: string | null;
  gender: Gender;
  dateOfBirth: string;
  email: string;
  phone: string;
  address: string;

  academicYearId: ID | null;
  /** Lớp hành chính hiện tại — mỗi sinh viên chỉ thuộc tối đa 1 lớp tại một thời điểm */
  classId: ID | null;
  enrollmentDate: string;
  status: StudentStatus;

  guardian: Guardian;

  /** Tài khoản đăng nhập (role STUDENT) */
  userId: ID | null;

  createdAt: string;
  updatedAt: string;
  /** Soft delete: khác null nghĩa là đã xóa */
  deletedAt: string | null;
}

export type ClassHistoryAction = 'assign' | 'transfer' | 'unassign';

export const CLASS_HISTORY_ACTION_LABELS: Record<ClassHistoryAction, string> = {
  assign: 'Phân lớp',
  transfer: 'Chuyển lớp',
  unassign: 'Rút khỏi lớp',
};

/** Lịch sử phân lớp / chuyển lớp */
export interface ClassHistoryEntry {
  id: ID;
  studentId: ID;
  classId: ID | null;
  fromClassId: ID | null;
  academicYearId: ID | null;
  action: ClassHistoryAction;
  fromDate: string;
  toDate: string | null;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface ClassHistoryView extends ClassHistoryEntry {
  className: string;
  fromClassName: string;
  academicYearName: string;
}

export interface StudentAccountInfo {
  id: ID;
  username: string;
  email: string;
  role: 'student';
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

/** Bản ghi trả về cho danh sách (đã ghép tên lớp, năm học, tài khoản) */
export interface StudentListItem extends Student {
  className: string;
  academicYearName: string;
  username: string;
  accountActive: boolean | null;
}

export interface StudentDetail extends StudentListItem {
  account: StudentAccountInfo | null;
}

export interface StudentStats {
  total: number;
  studying: number;
  reserved: number;
  dropped: number;
  graduated: number;
  unassigned: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const STUDENT_SORT_FIELDS = [
  'code',
  'fullName',
  'gender',
  'dateOfBirth',
  'className',
  'email',
  'enrollmentDate',
  'academicYearName',
  'status',
  'createdAt',
] as const;
export type StudentSortField = (typeof STUDENT_SORT_FIELDS)[number];

export interface StudentQuery {
  q?: string;
  status?: string; // danh sách phân cách bằng dấu phẩy
  gender?: string;
  academicYearId?: string;
  classId?: string; // 'none' = chưa phân lớp
  enrolledFrom?: string;
  enrolledTo?: string;
  sort?: StudentSortField;
  order?: 'asc' | 'desc';
  page?: string;
  pageSize?: string;
  ids?: string;
}

/* ================================================================== */
/* Input & validation (dùng chung cho form client và API server)       */
/* ================================================================== */

export interface StudentInput {
  code: string;
  fullName: string;
  avatar: string | null;
  gender: Gender | '';
  dateOfBirth: string;
  email: string;
  phone: string;
  address: string;

  academicYearId: string;
  classId: string;
  enrollmentDate: string;
  status: StudentStatus;

  guardian: Guardian;

  account: {
    username: string;
    /** Chỉ dùng khi tạo mới */
    password: string;
    active: boolean;
  };
}

export type FieldErrors = Record<string, string>;

export const STUDENT_PASSWORD_MIN = 8;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(0|\+84)\d{9,10}$/;
const CODE_RE = /^[A-Za-z0-9_-]{3,20}$/;
const USERNAME_RE = /^[A-Za-z0-9._-]{3,30}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(new Date(s).getTime());

export const normalizePhone = (s: string) => s.replace(/[\s.-]/g, '');

export function validatePassword(pw: string): string | null {
  if (pw.length < STUDENT_PASSWORD_MIN) return `Mật khẩu tối thiểu ${STUDENT_PASSWORD_MIN} ký tự`;
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Mật khẩu phải gồm cả chữ và số';
  return null;
}

/**
 * Kiểm tra định dạng dữ liệu sinh viên.
 * Ràng buộc unique (mã, username, email) được kiểm tra thêm ở server.
 */
export function validateStudentInput(input: StudentInput, mode: 'create' | 'update'): FieldErrors {
  const e: FieldErrors = {};
  const today = new Date().toISOString().slice(0, 10);

  // A. Thông tin cá nhân
  if (input.code && !CODE_RE.test(input.code)) e.code = 'Mã chỉ gồm chữ, số, "-" hoặc "_" (3-20 ký tự)';
  if (mode === 'update' && !input.code) e.code = 'Vui lòng nhập mã sinh viên';
  const name = input.fullName.trim();
  if (!name) e.fullName = 'Vui lòng nhập họ và tên';
  else if (name.length < 2 || name.length > 100) e.fullName = 'Họ và tên từ 2 đến 100 ký tự';
  if (!input.dateOfBirth) e.dateOfBirth = 'Vui lòng chọn ngày sinh';
  else if (!isValidDate(input.dateOfBirth)) e.dateOfBirth = 'Ngày sinh không hợp lệ';
  else if (input.dateOfBirth >= today) e.dateOfBirth = 'Ngày sinh phải trước ngày hôm nay';
  if (!input.gender) e.gender = 'Vui lòng chọn giới tính';
  if (input.email && !EMAIL_RE.test(input.email.trim())) e.email = 'Email không hợp lệ';
  if (input.phone && !PHONE_RE.test(normalizePhone(input.phone))) e.phone = 'Số điện thoại không hợp lệ';
  if (input.address.length > 255) e.address = 'Địa chỉ tối đa 255 ký tự';

  // B. Thông tin học tập
  if (!input.academicYearId) e.academicYearId = 'Vui lòng chọn năm học';
  if (input.enrollmentDate && !isValidDate(input.enrollmentDate)) e.enrollmentDate = 'Ngày nhập học không hợp lệ';
  if (input.enrollmentDate && input.dateOfBirth && input.enrollmentDate <= input.dateOfBirth) {
    e.enrollmentDate = 'Ngày nhập học phải sau ngày sinh';
  }
  if (!input.status) e.status = 'Vui lòng chọn trạng thái';

  // C. Phụ huynh
  const g = input.guardian;
  if (g.phone && !PHONE_RE.test(normalizePhone(g.phone))) e['guardian.phone'] = 'Số điện thoại không hợp lệ';
  if (g.email && !EMAIL_RE.test(g.email.trim())) e['guardian.email'] = 'Email không hợp lệ';
  if ((g.phone || g.email || g.relationship) && !g.fullName.trim()) e['guardian.fullName'] = 'Vui lòng nhập họ tên phụ huynh';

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

export function emptyStudentInput(): StudentInput {
  return {
    code: '',
    fullName: '',
    avatar: null,
    gender: '',
    dateOfBirth: '',
    email: '',
    phone: '',
    address: '',
    academicYearId: '',
    classId: '',
    enrollmentDate: new Date().toISOString().slice(0, 10),
    status: 'studying',
    guardian: { fullName: '', relationship: '', phone: '', email: '' },
    account: { username: '', password: '', active: true },
  };
}
