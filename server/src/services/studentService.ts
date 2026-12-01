import {
  STUDENT_SORT_FIELDS,
  STUDENT_STATUSES,
  STUDENT_STATUS_LABELS,
  homeClassAddBlockedReason,
  normalizePhone,
  validateStudentInput,
  type ClassHistoryAction,
  type ClassHistoryView,
  type FieldErrors,
  type Paginated,
  type Student,
  type StudentDetail,
  type StudentInput,
  type StudentListItem,
  type StudentQuery,
  type StudentSortField,
  type StudentStats,
  type StudentStatus,
} from '@sm/shared';
import { db, generateTempPassword, hashPassword, logActivity, newId, type UserRecord } from '../db';
import { badRequest, conflict, notFound } from '../errors';
import { fold, lower, nowIso, todayIso } from './common';

/**
 * Business logic của module Quản lý sinh viên.
 * Routes chỉ gọi các hàm ở đây; mọi kiểm tra nghiệp vụ nằm tại service.
 */


const yearName = (id: string | null) => db.academicYears.find((y) => y.id === id)?.name ?? '';
/** Lớp của sinh viên = lớp học chung (lớp sinh hoạt theo khóa) */
const classById = (id: string | null) => (id ? db.homeClasses.find((c) => c.id === id) : undefined);
const userOf = (s: Student) => (s.userId ? db.users.find((u) => u.id === s.userId) : undefined);

/* ================================================================== */
/* Đọc dữ liệu                                                         */
/* ================================================================== */

export function toListItem(s: Student): StudentListItem {
  const user = userOf(s);
  return {
    ...s,
    className: classById(s.classId)?.code ?? '',
    academicYearName: yearName(s.academicYearId),
    username: user?.username ?? '',
    accountActive: user ? user.active : null,
  };
}

function findLive(id: string): Student {
  const s = db.students.find((x) => x.id === id && !x.deletedAt);
  if (!s) throw notFound('Không tìm thấy sinh viên');
  return s;
}

/** Lọc + sắp xếp (không phân trang) — dùng chung cho danh sách và export */
export function queryStudents(q: StudentQuery): StudentListItem[] {
  let rows = db.students.filter((s) => !s.deletedAt).map(toListItem);

  if (q.ids) {
    const ids = new Set(q.ids.split(','));
    rows = rows.filter((r) => ids.has(r.id));
  }
  const text = q.q?.trim();
  if (text) {
    const needle = fold(text);
    rows = rows.filter((r) => fold([r.code, r.fullName, r.email, r.phone, r.username].join(' ')).includes(needle));
  }
  if (q.status) {
    const set = new Set(q.status.split(','));
    rows = rows.filter((r) => set.has(r.status));
  }
  if (q.gender) rows = rows.filter((r) => r.gender === q.gender);
  if (q.academicYearId) rows = rows.filter((r) => r.academicYearId === q.academicYearId);
  if (q.classId) rows = rows.filter((r) => (q.classId === 'none' ? !r.classId : r.classId === q.classId));
  if (q.enrolledFrom) rows = rows.filter((r) => r.enrollmentDate >= q.enrolledFrom!);
  if (q.enrolledTo) rows = rows.filter((r) => r.enrollmentDate <= q.enrolledTo!);

  const sort: StudentSortField = STUDENT_SORT_FIELDS.includes(q.sort as StudentSortField) ? (q.sort as StudentSortField) : 'code';
  const dir = q.order === 'desc' ? -1 : 1;
  rows.sort((a, b) => {
    const va = a[sort] ?? '';
    const vb = b[sort] ?? '';
    const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'vi', { numeric: true });
    return cmp * dir || a.code.localeCompare(b.code, 'vi', { numeric: true });
  });
  return rows;
}

export function listStudents(q: StudentQuery): Paginated<StudentListItem> {
  const rows = queryStudents(q);
  const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 10));
  const maxPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(maxPage, Math.max(1, Number(q.page) || 1));
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
}

export function getStats(): StudentStats {
  const live = db.students.filter((s) => !s.deletedAt);
  const count = (st: StudentStatus) => live.filter((s) => s.status === st).length;
  return {
    total: live.length,
    studying: count('studying'),
    reserved: count('reserved'),
    dropped: count('dropped'),
    graduated: count('graduated'),
    unassigned: live.filter((s) => !s.classId && s.status === 'studying').length,
  };
}

export function getDetail(id: string): StudentDetail {
  const s = findLive(id);
  const user = userOf(s);
  return {
    ...toListItem(s),
    account: user
      ? {
          id: user.id,
          username: user.username,
          email: user.email ?? '',
          role: 'student',
          active: user.active,
          mustChangePassword: !!user.mustChangePassword,
          lastLoginAt: user.lastLoginAt ?? null,
        }
      : null,
  };
}

export function getClassHistory(id: string): ClassHistoryView[] {
  findLive(id);
  return db.classHistory
    .filter((h) => h.studentId === id)
    .map((h) => ({
      ...h,
      className: classById(h.classId)?.code ?? '—',
      fromClassName: classById(h.fromClassId)?.code ?? '',
      academicYearName: yearName(h.academicYearId),
    }))
    .sort((a, b) => b.fromDate.localeCompare(a.fromDate) || b.createdAt.localeCompare(a.createdAt));
}

/** Mã sinh viên tự động: SV + số thứ tự lớn nhất (tính cả hồ sơ đã xóa mềm) + 1 */
export function nextStudentCode(): string {
  const max = Math.max(0, ...db.students.map((s) => (/^SV(\d+)$/i.test(s.code) ? Number(s.code.slice(2)) : 0)));
  return `SV${String(max + 1).padStart(4, '0')}`;
}

/* ================================================================== */
/* Kiểm tra nghiệp vụ                                                  */
/* ================================================================== */

function normalizeInput(raw: StudentInput): StudentInput {
  const g = raw.guardian ?? { fullName: '', relationship: '', phone: '', email: '' };
  const a = raw.account ?? { username: '', password: '', active: true };
  return {
    code: (raw.code ?? '').trim().toUpperCase(),
    fullName: (raw.fullName ?? '').trim().replace(/\s+/g, ' '),
    avatar: raw.avatar || null,
    gender: raw.gender ?? '',
    dateOfBirth: raw.dateOfBirth ?? '',
    email: lower(raw.email),
    phone: normalizePhone(raw.phone ?? ''),
    address: (raw.address ?? '').trim(),
    academicYearId: raw.academicYearId ?? '',
    classId: raw.classId ?? '',
    enrollmentDate: raw.enrollmentDate ?? '',
    status: raw.status ?? 'studying',
    guardian: {
      fullName: (g.fullName ?? '').trim(),
      relationship: (g.relationship ?? '').trim(),
      phone: normalizePhone(g.phone ?? ''),
      email: lower(g.email),
    },
    account: { username: lower(a.username), password: a.password ?? '', active: a.active !== false },
  };
}

function assertValid(input: StudentInput, mode: 'create' | 'update', currentClassId: string | null = null) {
  const errors: FieldErrors = validateStudentInput(input, mode);
  if (!STUDENT_STATUSES.includes(input.status)) errors.status = 'Trạng thái không hợp lệ';
  if (input.avatar && !/^data:image\/(png|jpe?g|webp);base64,/.test(input.avatar)) errors.avatar = 'Ảnh đại diện không hợp lệ';
  if (input.avatar && input.avatar.length > 2.8 * 1024 * 1024) errors.avatar = 'Ảnh đại diện tối đa 2 MB';

  if (input.academicYearId && !db.academicYears.some((y) => y.id === input.academicYearId)) {
    errors.academicYearId = 'Năm học không tồn tại';
  }
  // Lớp học chung
  if (input.classId) {
    const cls = classById(input.classId);
    if (!cls) errors.classId = 'Lớp không tồn tại';
    else if (input.status !== 'studying' && input.classId !== currentClassId) {
      errors.classId = 'Chỉ phân lớp cho sinh viên đang học';
    } else if (input.classId !== currentClassId) {
      const blocked = homeClassAddBlockedReason(cls, todayIso());
      if (blocked) errors.classId = blocked;
    }
  }
  if (Object.keys(errors).length) throw badRequest('Dữ liệu không hợp lệ, vui lòng kiểm tra lại', errors);
}

/** Mã SV, username, email tài khoản phải unique */
function assertUnique(input: StudentInput, studentId?: string, userId?: string) {
  const errors: FieldErrors = {};
  if (db.students.some((s) => s.id !== studentId && lower(s.code) === lower(input.code))) {
    errors.code = 'Mã sinh viên đã tồn tại';
  }
  if (db.users.some((u) => u.id !== userId && lower(u.username) === input.account.username)) {
    errors['account.username'] = 'Tên đăng nhập đã tồn tại';
  }
  if (input.email && db.users.some((u) => u.id !== userId && lower(u.email) === input.email)) {
    errors.email = 'Email đã được dùng cho một tài khoản khác';
  }
  if (Object.keys(errors).length) throw conflict('Dữ liệu bị trùng', errors);
}

/* ================================================================== */
/* Lịch sử lớp                                                         */
/* ================================================================== */

function moveClass(s: Student, targetClassId: string | null, date: string, note: string, actor: string): ClassHistoryAction {
  const action: ClassHistoryAction = !s.classId ? 'assign' : targetClassId ? 'transfer' : 'unassign';
  // Đóng bản ghi lớp đang mở — đảm bảo không thuộc 2 lớp cùng lúc
  for (const h of db.classHistory) {
    if (h.studentId === s.id && h.toDate === null) h.toDate = date;
  }
  const target = classById(targetClassId);
  db.classHistory.push({
    id: newId(),
    studentId: s.id,
    classId: target?.id ?? null,
    fromClassId: s.classId,
    academicYearId: s.academicYearId,
    action,
    fromDate: date,
    toDate: target ? null : date,
    note,
    createdBy: actor,
    createdAt: nowIso(),
  });
  s.classId = target?.id ?? null;
  return action;
}

/* ================================================================== */
/* Ghi dữ liệu                                                         */
/* ================================================================== */

export function createStudent(raw: StudentInput, actor: string): StudentDetail {
  const input = normalizeInput(raw);
  if (!input.code) input.code = nextStudentCode();
  assertValid(input, 'create');
  assertUnique(input);

  const id = newId();
  const user: UserRecord = {
    id: newId(),
    username: input.account.username,
    fullName: input.fullName,
    role: 'student', // luôn gán role STUDENT
    active: input.account.active,
    profileId: id,
    email: input.email,
    mustChangePassword: true, // bắt buộc đổi mật khẩu lần đầu
    lastLoginAt: null,
    passwordHash: hashPassword(input.account.password),
  };
  db.users.push(user);

  const now = nowIso();
  const student: Student = {
    id,
    code: input.code,
    fullName: input.fullName,
    avatar: input.avatar,
    gender: input.gender as Student['gender'],
    dateOfBirth: input.dateOfBirth,
    email: input.email,
    phone: input.phone,
    address: input.address,
    academicYearId: input.academicYearId,
    classId: null,
    enrollmentDate: input.enrollmentDate || todayIso(),
    status: input.status,
    guardian: input.guardian,
    userId: user.id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  db.students.push(student);
  if (input.classId) moveClass(student, input.classId, student.enrollmentDate, 'Phân lớp khi tạo hồ sơ', actor);

  logActivity(actor, 'thêm sinh viên', `${student.fullName} (${student.code})`);
  return getDetail(id);
}

export function updateStudent(id: string, raw: StudentInput, actor: string): StudentDetail & { tempPassword?: string } {
  const s = findLive(id);
  let user = userOf(s);
  const input = normalizeInput(raw);
  assertValid(input, 'update', s.classId);
  assertUnique(input, s.id, user?.id);

  // Đổi lớp từ form chỉnh sửa vẫn được ghi lịch sử
  const targetClass = input.classId || null;
  if (targetClass !== s.classId) moveClass(s, targetClass, todayIso(), 'Cập nhật từ hồ sơ sinh viên', actor);

  Object.assign(s, {
    code: input.code,
    fullName: input.fullName,
    avatar: input.avatar,
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    email: input.email,
    phone: input.phone,
    address: input.address,
    academicYearId: input.academicYearId,
    enrollmentDate: input.enrollmentDate || s.enrollmentDate,
    status: input.status,
    guardian: input.guardian,
    updatedAt: nowIso(),
  });

  let tempPassword: string | undefined;
  if (user) {
    if (user.active !== input.account.active) {
      logActivity(actor, input.account.active ? 'mở khóa tài khoản' : 'khóa tài khoản', user.username);
    }
    Object.assign(user, { username: input.account.username, email: input.email, fullName: input.fullName, active: input.account.active });
  } else {
    // Hồ sơ chưa có tài khoản: tạo mới với mật khẩu tạm
    tempPassword = generateTempPassword();
    user = {
      id: newId(),
      username: input.account.username,
      fullName: input.fullName,
      role: 'student',
      active: input.account.active,
      profileId: s.id,
      email: input.email,
      mustChangePassword: true,
      lastLoginAt: null,
      passwordHash: hashPassword(tempPassword),
    };
    db.users.push(user);
    s.userId = user.id;
  }

  logActivity(actor, 'cập nhật sinh viên', `${s.fullName} (${s.code})`);
  return { ...getDetail(id), tempPassword };
}

export function changeClass(id: string, body: { classId?: string | null; effectiveDate?: string; note?: string }, actor: string) {
  const s = findLive(id);
  const targetId = body.classId || null;
  const date = body.effectiveDate || todayIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('Ngày hiệu lực không hợp lệ', { effectiveDate: 'Ngày không hợp lệ' });
  if (targetId) {
    const target = classById(targetId);
    if (!target) throw badRequest('Lớp không tồn tại', { classId: 'Lớp không tồn tại' });
    if (s.status !== 'studying') throw badRequest('Chỉ phân lớp cho sinh viên đang học');
    const blocked = target.id !== s.classId ? homeClassAddBlockedReason(target, todayIso()) : null;
    if (blocked) throw badRequest(blocked, { classId: blocked });
  }
  if (targetId === s.classId) throw badRequest('Sinh viên đã thuộc lớp này', { classId: 'Sinh viên đã thuộc lớp này' });
  if (!targetId && !s.classId) throw badRequest('Sinh viên chưa được phân lớp');

  const fromName = classById(s.classId)?.code;
  const action = moveClass(s, targetId, date, (body.note ?? '').trim(), actor);
  s.updatedAt = nowIso();
  const toName = classById(targetId)?.code;
  const label = action === 'assign' ? 'phân lớp' : action === 'transfer' ? 'chuyển lớp' : 'rút khỏi lớp';
  logActivity(actor, label, `${s.fullName} (${s.code})${fromName ? ` ${fromName}` : ''}${toName ? ` → ${toName}` : ''}`);
  return getDetail(id);
}

/* ---------------- Sinh viên của lớp học chung (Quản lý lớp học) ---------------- */

const idList = (body: unknown): string[] => {
  const raw = (body as { studentIds?: unknown } | undefined)?.studentIds;
  if (!Array.isArray(raw) || raw.some((x) => typeof x !== 'string')) throw badRequest('Danh sách sinh viên không hợp lệ');
  const ids = [...new Set(raw as string[])];
  if (!ids.length) throw badRequest('Chưa chọn sinh viên nào');
  return ids;
};
const names = (list: Student[]) => {
  const n = list.map((s) => `${s.fullName} (${s.code})`);
  return n.length <= 3 ? n.join(', ') : `${n.slice(0, 3).join(', ')} và ${n.length - 3} sinh viên khác`;
};
const findHomeClass = (id: string) => {
  const h = classById(id);
  if (!h) throw notFound('Không tìm thấy lớp học chung');
  return h;
};

/** Toàn bộ sinh viên (mọi trạng thái) của lớp học chung */
export function listHomeClassMembers(homeClassId: string): StudentListItem[] {
  findHomeClass(homeClassId);
  return db.students
    .filter((s) => !s.deletedAt && s.classId === homeClassId)
    .map(toListItem)
    .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
}

/** Thêm sinh viên vào lớp chung: chưa có lớp → phân lớp, đang ở lớp khác → chuyển lớp (ghi lịch sử) */
export function addHomeClassMembers(homeClassId: string, body: unknown, actor: string): { added: number; transferred: number } {
  const home = findHomeClass(homeClassId);
  const blocked = homeClassAddBlockedReason(home, todayIso());
  if (blocked) throw badRequest(blocked);
  const ids = idList(body);
  // Kiểm tra toàn bộ trước khi ghi: thêm tất cả hoặc không thêm ai
  const students = ids.map((id) => findLive(id)).filter((s) => s.classId !== home.id);
  if (!students.length) throw badRequest('Các sinh viên đã chọn đều đã thuộc lớp này');
  const notStudying = students.find((s) => s.status !== 'studying');
  if (notStudying) throw badRequest(`${notStudying.fullName} (${notStudying.code}) không ở trạng thái đang học`);

  const date = todayIso();
  const transferred = students.filter((s) => s.classId);
  for (const s of students) {
    moveClass(s, home.id, date, `Thêm vào lớp ${home.code} từ Quản lý lớp học`, actor);
    s.updatedAt = nowIso();
  }
  logActivity(actor, 'thêm sinh viên vào lớp', `${home.code}: ${names(students)}${transferred.length ? ` (${transferred.length} chuyển lớp)` : ''}`);
  return { added: students.length, transferred: transferred.length };
}

/** Xóa sinh viên khỏi lớp chung (rút khỏi lớp, ghi lịch sử) */
export function removeHomeClassMembers(homeClassId: string, body: unknown, actor: string): { removed: number } {
  const home = findHomeClass(homeClassId);
  const ids = new Set(idList(body));
  const students = db.students.filter((s) => !s.deletedAt && ids.has(s.id) && s.classId === home.id);
  if (!students.length) throw badRequest('Sinh viên đã chọn không thuộc lớp này');
  const date = todayIso();
  for (const s of students) {
    moveClass(s, null, date, `Xóa khỏi lớp ${home.code} từ Quản lý lớp học`, actor);
    s.updatedAt = nowIso();
  }
  logActivity(actor, 'xóa sinh viên khỏi lớp', `${home.code}: ${names(students)}`);
  return { removed: students.length };
}

export function changeStatus(id: string, body: { status?: StudentStatus; note?: string }, actor: string) {
  const s = findLive(id);
  const status = body.status;
  if (!status || !STUDENT_STATUSES.includes(status)) throw badRequest('Trạng thái không hợp lệ', { status: 'Trạng thái không hợp lệ' });
  if (status === s.status) throw badRequest('Sinh viên đã ở trạng thái này', { status: 'Trạng thái không thay đổi' });
  const from = s.status;
  s.status = status;
  s.updatedAt = nowIso();
  const note = body.note?.trim();
  logActivity(actor, 'đổi trạng thái học tập', `${s.fullName} (${s.code}): ${STUDENT_STATUS_LABELS[from]} → ${STUDENT_STATUS_LABELS[status]}${note ? ` — ${note}` : ''}`);
  return getDetail(id);
}

/** Reset mật khẩu: sinh mật khẩu tạm, trả về đúng một lần, bắt buộc đổi khi đăng nhập */
export function resetPassword(id: string, actor: string): { tempPassword: string } {
  const s = findLive(id);
  const user = userOf(s);
  if (!user) throw badRequest('Sinh viên chưa có tài khoản đăng nhập');
  const tempPassword = generateTempPassword();
  user.passwordHash = hashPassword(tempPassword);
  user.mustChangePassword = true;
  logActivity(actor, 'reset mật khẩu', `${user.username} (${s.code})`);
  return { tempPassword };
}

export function setAccountActive(id: string, active: boolean, actor: string) {
  const s = findLive(id);
  const user = userOf(s);
  if (!user) throw badRequest('Sinh viên chưa có tài khoản đăng nhập');
  user.active = active;
  logActivity(actor, active ? 'mở khóa tài khoản' : 'khóa tài khoản', `${user.username} (${s.code})`);
  return getDetail(id);
}

/** Gỡ sinh viên khỏi mọi lớp học phần (khi xóa sinh viên) */
function removeFromAllSections(studentId: string) {
  for (const c of db.classes) {
    if (c.studentIds?.includes(studentId)) c.studentIds = c.studentIds.filter((x) => x !== studentId);
  }
}

/** Xóa mềm: giữ nguyên điểm số, điểm danh, lịch sử lớp; khóa tài khoản; gỡ khỏi các lớp học phần */
export function softDelete(id: string, actor: string) {
  const s = findLive(id);
  s.deletedAt = nowIso();
  s.updatedAt = s.deletedAt;
  const user = userOf(s);
  if (user) user.active = false;
  removeFromAllSections(s.id);
  logActivity(actor, 'xóa (mềm) sinh viên', `${s.fullName} (${s.code})`);
}

export function bulkAction(body: { ids?: string[]; action?: 'delete' | 'status'; status?: StudentStatus }, actor: string) {
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (!ids.length) throw badRequest('Chưa chọn sinh viên nào');
  if (body.action === 'status' && (!body.status || !STUDENT_STATUSES.includes(body.status))) {
    throw badRequest('Trạng thái không hợp lệ');
  }
  let affected = 0;
  for (const id of ids) {
    const s = db.students.find((x) => x.id === id && !x.deletedAt);
    if (!s) continue;
    if (body.action === 'delete') {
      s.deletedAt = nowIso();
      const user = userOf(s);
      if (user) user.active = false;
      removeFromAllSections(s.id);
    } else if (body.action === 'status') {
      if (s.status === body.status) continue;
      s.status = body.status!;
    } else throw badRequest('Thao tác không hợp lệ');
    s.updatedAt = nowIso();
    affected++;
  }
  logActivity(
    actor,
    body.action === 'delete' ? 'xóa (mềm) hàng loạt' : 'đổi trạng thái hàng loạt',
    `${affected} sinh viên${body.action === 'status' ? ` → ${STUDENT_STATUS_LABELS[body.status!]}` : ''}`,
  );
  return { affected };
}
