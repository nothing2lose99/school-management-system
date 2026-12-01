import {
  DEGREES,
  DEPARTMENTS,
  POSITIONS,
  TEACHER_SORT_FIELDS,
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  normalizePhone,
  validateTeacherInput,
  type FieldErrors,
  type Paginated,
  type Teacher,
  type TeacherClassLoad,
  type TeacherDetail,
  type TeacherInput,
  type TeacherListItem,
  type TeacherOption,
  type TeacherQuery,
  type TeacherSortField,
  type TeacherStatus,
} from '@sm/shared';
import { db, generateTempPassword, hashPassword, logActivity, newId, type UserRecord } from '../db';
import { badRequest, conflict, notFound } from '../errors';
import { classStudents, currentTerm, liveStudents } from '../scope';
import { totalPeriods } from './timetableService';
import { compareValues, fold, lower, nowIso, paginate, todayIso } from './common';

/**
 * Business logic của module Quản lý giáo viên.
 */

const userOf = (t: Teacher) => (t.userId ? db.users.find((u) => u.id === t.userId) : undefined);
const subjectName = (id: string) => db.subjects.find((s) => s.id === id)?.name ?? '';
const termEntries = (teacherId: string) => {
  const term = currentTerm();
  return db.timetable.filter((x) => x.teacherId === teacherId && (!term || x.termId === term.id));
};

/* ================================================================== */
/* Đọc dữ liệu                                                         */
/* ================================================================== */

export function toListItem(t: Teacher): TeacherListItem {
  const user = userOf(t);
  return {
    ...t,
    subjectNames: t.subjectIds.map(subjectName).filter(Boolean),
    homeroomClasses: db.classes.filter((c) => c.homeroomTeacherId === t.id).map((c) => ({ id: c.id, name: c.name })),
    periodsPerWeek: totalPeriods(termEntries(t.id)),
    username: user?.username ?? '',
    accountActive: user ? user.active : null,
  };
}

function findLive(id: string): Teacher {
  const t = db.teachers.find((x) => x.id === id && !x.deletedAt);
  if (!t) throw notFound('Không tìm thấy giáo viên');
  return t;
}

export function queryTeachers(q: TeacherQuery): TeacherListItem[] {
  let rows = db.teachers.filter((t) => !t.deletedAt).map(toListItem);

  if (q.ids) {
    const ids = new Set(q.ids.split(','));
    rows = rows.filter((r) => ids.has(r.id));
  }
  const text = q.q?.trim();
  if (text) {
    const needle = fold(text);
    rows = rows.filter((r) => fold([r.code, r.fullName, r.email, r.phone, r.username, r.specialization].join(' ')).includes(needle));
  }
  if (q.status) {
    const set = new Set(q.status.split(','));
    rows = rows.filter((r) => set.has(r.status));
  }
  if (q.gender) rows = rows.filter((r) => r.gender === q.gender);
  if (q.department) rows = rows.filter((r) => r.department === q.department);
  if (q.degree) rows = rows.filter((r) => r.degree === q.degree);
  if (q.subjectId) rows = rows.filter((r) => r.subjectIds.includes(q.subjectId!));
  if (q.homeroom === 'yes') rows = rows.filter((r) => r.homeroomClasses.length > 0);
  if (q.homeroom === 'no') rows = rows.filter((r) => r.homeroomClasses.length === 0);
  if (q.startFrom) rows = rows.filter((r) => r.startDate >= q.startFrom!);
  if (q.startTo) rows = rows.filter((r) => r.startDate <= q.startTo!);

  const sort: TeacherSortField = TEACHER_SORT_FIELDS.includes(q.sort as TeacherSortField) ? (q.sort as TeacherSortField) : 'code';
  const dir = q.order === 'desc' ? -1 : 1;
  rows.sort((a, b) => compareValues(a[sort], b[sort]) * dir || compareValues(a.code, b.code));
  return rows;
}

export const listTeachers = (q: TeacherQuery): Paginated<TeacherListItem> => paginate(queryTeachers(q), q.page, q.pageSize);

/** Danh sách gọn cho dropdown (lớp học, thời khóa biểu) */
export function teacherOptions(): TeacherOption[] {
  return db.teachers
    .filter((t) => !t.deletedAt)
    .map((t) => ({ id: t.id, code: t.code, fullName: t.fullName, subjectIds: t.subjectIds, status: t.status }))
    .sort((a, b) => compareValues(a.code, b.code));
}

export function getDetail(id: string): TeacherDetail {
  const t = findLive(id);
  const user = userOf(t);
  return {
    ...toListItem(t),
    account: user
      ? {
          id: user.id,
          username: user.username,
          email: user.email ?? '',
          role: 'teacher',
          active: user.active,
          mustChangePassword: !!user.mustChangePassword,
          lastLoginAt: user.lastLoginAt ?? null,
        }
      : null,
  };
}

/** Lớp phụ trách: lớp đứng lớp + lớp có tiết dạy trong học kỳ hiện tại */
export function getClassLoads(id: string): TeacherClassLoad[] {
  const t = findLive(id);
  const entries = termEntries(t.id);
  const classIds = new Set([...db.classes.filter((c) => c.homeroomTeacherId === t.id).map((c) => c.id), ...entries.map((e) => e.classId)]);
  return [...classIds]
    .map((cid) => {
      const cls = db.classes.find((c) => c.id === cid);
      const bySubject = new Map<string, number>();
      entries.filter((e) => e.classId === cid).forEach((e) => bySubject.set(e.subjectId, (bySubject.get(e.subjectId) ?? 0) + e.periodCount));
      return {
        classId: cid,
        className: cls?.name ?? '—',
        academicYearName: db.academicYears.find((y) => y.id === cls?.academicYearId)?.name ?? '',
        isHomeroom: cls?.homeroomTeacherId === t.id,
        subjects: [...bySubject].map(([sid, periods]) => ({ id: sid, name: subjectName(sid), periods })),
        studentCount: classStudents(cid).length,
      };
    })
    .sort((a, b) => Number(b.isHomeroom) - Number(a.isHomeroom) || compareValues(a.className, b.className));
}

/** Mã giáo viên tự động: GV + số lớn nhất + 1 (tính cả hồ sơ đã xóa mềm) */
export function nextTeacherCode(): string {
  const max = Math.max(0, ...db.teachers.map((t) => (/^GV(\d+)$/i.test(t.code) ? Number(t.code.slice(2)) : 0)));
  return `GV${String(max + 1).padStart(3, '0')}`;
}

/* ================================================================== */
/* Kiểm tra nghiệp vụ                                                  */
/* ================================================================== */

function normalizeInput(raw: TeacherInput): TeacherInput {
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
    department: (raw.department ?? '').trim(),
    position: (raw.position ?? '').trim(),
    startDate: raw.startDate ?? '',
    status: raw.status ?? 'working',
    degree: (raw.degree ?? '').trim(),
    specialization: (raw.specialization ?? '').trim(),
    subjectIds: Array.isArray(raw.subjectIds) ? [...new Set(raw.subjectIds)] : [],
    account: { username: lower(a.username), password: a.password ?? '', active: a.active !== false },
  };
}

function assertValid(input: TeacherInput, mode: 'create' | 'update', existing?: Teacher) {
  const errors: FieldErrors = validateTeacherInput(input, mode);
  if (!TEACHER_STATUSES.includes(input.status)) errors.status = 'Trạng thái không hợp lệ';
  if (input.department && !(DEPARTMENTS as readonly string[]).includes(input.department)) errors.department = 'Khoa / bộ môn không hợp lệ';
  if (input.degree && !(DEGREES as readonly string[]).includes(input.degree)) errors.degree = 'Học vị không hợp lệ';
  if (input.position && !(POSITIONS as readonly string[]).includes(input.position)) errors.position = 'Chức vụ không hợp lệ';
  if (input.avatar && !/^data:image\/(png|jpe?g|webp);base64,/.test(input.avatar)) errors.avatar = 'Ảnh đại diện không hợp lệ';
  if (input.avatar && input.avatar.length > 2.8 * 1024 * 1024) errors.avatar = 'Ảnh đại diện tối đa 2 MB';
  if (input.subjectIds.some((id) => !db.subjects.some((s) => s.id === id))) errors.subjectIds = 'Môn học không tồn tại';

  // Không bỏ môn đang có lịch dạy trong học kỳ hiện tại
  if (existing) {
    const scheduled = new Set(termEntries(existing.id).map((e) => e.subjectId));
    const removed = [...scheduled].filter((sid) => !input.subjectIds.includes(sid));
    if (removed.length) {
      errors.subjectIds = `Đang có lịch dạy môn ${removed.map(subjectName).join(', ')} trong học kỳ hiện tại — hãy phân công lại thời khóa biểu trước`;
    }
    // Không bỏ môn của lớp đang đứng lớp
    const teaching = db.classes.filter((c) => c.homeroomTeacherId === existing.id && c.subjectId && !input.subjectIds.includes(c.subjectId));
    if (teaching.length && !errors.subjectIds) {
      errors.subjectIds = `Đang đứng lớp ${teaching.map((c) => `${c.name} (${subjectName(c.subjectId!)})`).join(', ')} — hãy phân công GV khác trước khi bỏ môn`;
    }
  }
  if (Object.keys(errors).length) throw badRequest('Dữ liệu không hợp lệ, vui lòng kiểm tra lại', errors);
}

function assertUnique(input: TeacherInput, teacherId?: string, userId?: string) {
  const errors: FieldErrors = {};
  if (db.teachers.some((t) => t.id !== teacherId && lower(t.code) === lower(input.code))) errors.code = 'Mã giáo viên đã tồn tại';
  if (db.users.some((u) => u.id !== userId && lower(u.username) === input.account.username)) {
    errors['account.username'] = 'Tên đăng nhập đã tồn tại';
  }
  if (input.email && db.users.some((u) => u.id !== userId && lower(u.email) === input.email)) {
    errors.email = 'Email đã được dùng cho một tài khoản khác';
  }
  if (Object.keys(errors).length) throw conflict('Dữ liệu bị trùng', errors);
}

/** Lý do không thể xóa (đang có lịch dạy / đứng lớp) */
function deleteBlocker(t: Teacher): string | null {
  const periods = totalPeriods(termEntries(t.id));
  const homeroom = db.classes.filter((c) => c.homeroomTeacherId === t.id).map((c) => c.name);
  const advisor = db.homeClasses.filter((c) => c.advisorTeacherId === t.id).map((c) => c.code);
  if (periods) return `Đang có ${periods} tiết dạy trong học kỳ hiện tại`;
  if (homeroom.length) return `Đang đứng lớp ${homeroom.join(', ')}`;
  if (advisor.length) return `Đang chủ nhiệm lớp ${advisor.join(', ')}`;
  return null;
}

/* ================================================================== */
/* Ghi dữ liệu                                                         */
/* ================================================================== */

export function createTeacher(raw: TeacherInput, actor: string): TeacherDetail {
  const input = normalizeInput(raw);
  if (!input.code) input.code = nextTeacherCode();
  assertValid(input, 'create');
  assertUnique(input);

  const id = newId();
  const user: UserRecord = {
    id: newId(),
    username: input.account.username,
    fullName: input.fullName,
    role: 'teacher', // luôn gán role TEACHER
    active: input.account.active,
    profileId: id,
    email: input.email,
    mustChangePassword: true,
    lastLoginAt: null,
    passwordHash: hashPassword(input.account.password),
  };
  db.users.push(user);

  const now = nowIso();
  db.teachers.push({
    id,
    code: input.code,
    fullName: input.fullName,
    avatar: input.avatar,
    gender: input.gender as Teacher['gender'],
    dateOfBirth: input.dateOfBirth,
    email: input.email,
    phone: input.phone,
    address: input.address,
    department: input.department,
    position: input.position,
    startDate: input.startDate || todayIso(),
    status: input.status,
    degree: input.degree,
    specialization: input.specialization,
    subjectIds: input.subjectIds,
    userId: user.id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  logActivity(actor, 'thêm giáo viên', `${input.fullName} (${input.code})`);
  return getDetail(id);
}

export function updateTeacher(id: string, raw: TeacherInput, actor: string): TeacherDetail & { tempPassword?: string } {
  const t = findLive(id);
  let user = userOf(t);
  const input = normalizeInput(raw);
  assertValid(input, 'update', t);
  assertUnique(input, t.id, user?.id);

  Object.assign(t, {
    code: input.code,
    fullName: input.fullName,
    avatar: input.avatar,
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    email: input.email,
    phone: input.phone,
    address: input.address,
    department: input.department,
    position: input.position,
    startDate: input.startDate || t.startDate,
    status: input.status,
    degree: input.degree,
    specialization: input.specialization,
    subjectIds: input.subjectIds,
    updatedAt: nowIso(),
  });

  let tempPassword: string | undefined;
  if (user) {
    if (user.active !== input.account.active) {
      logActivity(actor, input.account.active ? 'mở khóa tài khoản' : 'khóa tài khoản', user.username);
    }
    Object.assign(user, { username: input.account.username, email: input.email, fullName: input.fullName, active: input.account.active });
  } else {
    tempPassword = generateTempPassword();
    user = {
      id: newId(),
      username: input.account.username,
      fullName: input.fullName,
      role: 'teacher',
      active: input.account.active,
      profileId: t.id,
      email: input.email,
      mustChangePassword: true,
      lastLoginAt: null,
      passwordHash: hashPassword(tempPassword),
    };
    db.users.push(user);
    t.userId = user.id;
  }

  logActivity(actor, 'cập nhật giáo viên', `${t.fullName} (${t.code})`);
  return { ...getDetail(id), tempPassword };
}

/** Phân công đứng lớp: đặt danh sách lớp học phần do giáo viên đứng lớp (mỗi lớp 1 GV) */
export function setHomeroom(id: string, body: { classIds?: string[] }, actor: string) {
  const t = findLive(id);
  const classIds = Array.isArray(body.classIds) ? [...new Set(body.classIds)] : [];
  if (classIds.some((cid) => !db.classes.some((c) => c.id === cid))) throw badRequest('Lớp không tồn tại', { classIds: 'Lớp không tồn tại' });
  if (classIds.length && t.status !== 'working') throw badRequest('Chỉ phân công đứng lớp cho giáo viên đang công tác');
  // Chỉ đứng lớp các lớp có môn mà giáo viên giảng dạy
  const wrong = db.classes.filter((c) => classIds.includes(c.id) && c.homeroomTeacherId !== t.id && c.subjectId && !t.subjectIds.includes(c.subjectId));
  if (wrong.length) {
    throw badRequest(`Giáo viên không giảng dạy môn của lớp ${wrong.map((c) => c.name).join(', ')}`, { classIds: 'Môn của lớp không thuộc chuyên môn giáo viên' });
  }

  const changes: string[] = [];
  for (const c of db.classes) {
    const shouldBe = classIds.includes(c.id);
    if (shouldBe && c.homeroomTeacherId !== t.id) {
      const prev = db.teachers.find((x) => x.id === c.homeroomTeacherId);
      c.homeroomTeacherId = t.id;
      changes.push(`+${c.name}${prev ? ` (thay ${prev.fullName})` : ''}`);
    } else if (!shouldBe && c.homeroomTeacherId === t.id) {
      c.homeroomTeacherId = null;
      changes.push(`−${c.name}`);
    }
  }
  if (changes.length) logActivity(actor, 'phân công đứng lớp', `${t.fullName} (${t.code}): ${changes.join(', ')}`);
  return getDetail(id);
}

export function changeStatus(id: string, body: { status?: TeacherStatus; note?: string }, actor: string) {
  const t = findLive(id);
  const status = body.status;
  if (!status || !TEACHER_STATUSES.includes(status)) throw badRequest('Trạng thái không hợp lệ', { status: 'Trạng thái không hợp lệ' });
  if (status === t.status) throw badRequest('Giáo viên đã ở trạng thái này', { status: 'Trạng thái không thay đổi' });
  if (status === 'resigned' || status === 'retired') {
    const blocker = deleteBlocker(t);
    if (blocker) throw conflict(`${blocker}. Vui lòng phân công lại trước khi chuyển sang "${TEACHER_STATUS_LABELS[status]}".`, { status: blocker });
  }
  const from = t.status;
  t.status = status;
  t.updatedAt = nowIso();
  const note = body.note?.trim();
  logActivity(actor, 'đổi trạng thái công tác', `${t.fullName} (${t.code}): ${TEACHER_STATUS_LABELS[from]} → ${TEACHER_STATUS_LABELS[status]}${note ? ` — ${note}` : ''}`);
  return getDetail(id);
}

export function resetPassword(id: string, actor: string): { tempPassword: string } {
  const t = findLive(id);
  const user = userOf(t);
  if (!user) throw badRequest('Giáo viên chưa có tài khoản đăng nhập');
  const tempPassword = generateTempPassword();
  user.passwordHash = hashPassword(tempPassword);
  user.mustChangePassword = true;
  logActivity(actor, 'reset mật khẩu', `${user.username} (${t.code})`);
  return { tempPassword };
}

export function setAccountActive(id: string, active: boolean, actor: string) {
  const t = findLive(id);
  const user = userOf(t);
  if (!user) throw badRequest('Giáo viên chưa có tài khoản đăng nhập');
  user.active = active;
  logActivity(actor, active ? 'mở khóa tài khoản' : 'khóa tài khoản', `${user.username} (${t.code})`);
  return getDetail(id);
}

/** Xóa mềm: giữ lịch sử điểm, điểm danh, thông báo; khóa tài khoản */
export function softDelete(id: string, actor: string) {
  const t = findLive(id);
  const blocker = deleteBlocker(t);
  if (blocker) throw conflict(`Không thể xóa: ${blocker}. Vui lòng phân công lại trước.`);
  t.deletedAt = nowIso();
  t.updatedAt = t.deletedAt;
  const user = userOf(t);
  if (user) user.active = false;
  logActivity(actor, 'xóa (mềm) giáo viên', `${t.fullName} (${t.code})`);
}

export function bulkAction(body: { ids?: string[]; action?: 'delete' | 'status'; status?: TeacherStatus }, actor: string) {
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (!ids.length) throw badRequest('Chưa chọn giáo viên nào');
  if (body.action === 'status' && (!body.status || !TEACHER_STATUSES.includes(body.status))) throw badRequest('Trạng thái không hợp lệ');
  if (body.action !== 'delete' && body.action !== 'status') throw badRequest('Thao tác không hợp lệ');

  let affected = 0;
  const skipped: { code: string; reason: string }[] = [];
  for (const id of ids) {
    const t = db.teachers.find((x) => x.id === id && !x.deletedAt);
    if (!t) continue;
    const leaving = body.action === 'delete' || body.status === 'resigned' || body.status === 'retired';
    const blocker = leaving ? deleteBlocker(t) : null;
    if (blocker) {
      skipped.push({ code: t.code, reason: blocker });
      continue;
    }
    if (body.action === 'delete') {
      t.deletedAt = nowIso();
      const user = userOf(t);
      if (user) user.active = false;
    } else {
      if (t.status === body.status) continue;
      t.status = body.status!;
    }
    t.updatedAt = nowIso();
    affected++;
  }
  logActivity(
    actor,
    body.action === 'delete' ? 'xóa (mềm) hàng loạt giáo viên' : 'đổi trạng thái hàng loạt giáo viên',
    `${affected} giáo viên${body.action === 'status' ? ` → ${TEACHER_STATUS_LABELS[body.status!]}` : ''}${skipped.length ? `, bỏ qua ${skipped.length}` : ''}`,
  );
  return { affected, skipped };
}
