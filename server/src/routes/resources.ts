import { Router } from 'express';
import {
  DEFAULT_CREDITS,
  validateSubject,
  PERMISSIONS as P,
  type AcademicYear,
  type ClassRoom,
  type Subject,
  type TimetableEntry,
  type HomeClass,
  type HomeClassListItem,
  validateHomeClass,
} from '@sm/shared';
import { createCrudRouter } from '../crud';
import { handle } from '../errors';
import { createSession, deleteSession, findStudentClash, toView, updateSession } from '../services/timetableService';
import { addMembers, listMembers, removeMembers } from '../services/classMemberService';
import { addHomeClassMembers, listHomeClassMembers, removeHomeClassMembers } from '../services/studentService';
import { db, logActivity, newId } from '../db';
import { can, requirePermission, type AuthedRequest } from '../auth';
import {
  classStudents,
  currentStudent,
  currentTeacherId,
  currentTerm,
  currentYear,
  homeClassStudents,
  liveStudents,
  sectionIdsOfHomeClass,
  sectionIdsOfStudent,
  teacherClassIds,
} from '../scope';

const required = (fields: Record<string, unknown>) => {
  for (const [label, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '') return `Vui lòng nhập ${label}`;
  }
  return null;
};

/* Sinh viên: routes/students.ts · Giáo viên: routes/teachers.ts */

/* ---------------- Lớp học phần ---------------- */
const classesCrud = createCrudRouter<ClassRoom>({
  collection: 'classes',
  label: 'lớp học phần',
  read: [P.CLASSES_MANAGE, P.CLASSES_VIEW],
  write: [P.CLASSES_MANAGE],
  describe: (c) => c.name,
  validate: (d, ex) => {
    if (!ex) {
      const err = required({ 'tên lớp': d.name, 'năm học': d.academicYearId });
      if (err) return err;
    }
    // Tên lớp học phần (vd: Lập trình Java-A) không trùng trong cùng năm học
    const name = (d.name ?? ex?.name ?? '').trim().toUpperCase();
    const yearId = d.academicYearId ?? ex?.academicYearId;
    if (db.classes.some((c) => c.id !== ex?.id && c.name.toUpperCase() === name && c.academicYearId === yearId)) {
      return 'Tên lớp đã tồn tại trong năm học này';
    }
    const merged = { ...ex, ...d } as ClassRoom;
    // Môn học
    if (!merged.subjectId) return 'Vui lòng chọn môn học';
    if (!db.subjects.some((s) => s.id === merged.subjectId)) return 'Môn học không tồn tại';
    // Học kỳ thuộc năm học
    const year = db.academicYears.find((y) => y.id === yearId);
    if (!year) return 'Năm học không tồn tại';
    if (!merged.termId) return 'Vui lòng chọn học kỳ';
    const term = year.terms.find((t) => t.id === merged.termId);
    if (!term) return 'Học kỳ không thuộc năm học đã chọn';
    // Thời gian học (mặc định theo học kỳ)
    const start = merged.startDate || term.startDate;
    const end = merged.endDate || term.endDate;
    if (start > end) return 'Ngày bắt đầu phải trước ngày kết thúc';
    // GV đứng lớp: đang công tác và dạy được môn của lớp
    if (merged.homeroomTeacherId) {
      const t = db.teachers.find((x) => x.id === merged.homeroomTeacherId && !x.deletedAt);
      if (!t) return 'Giáo viên không tồn tại';
      if (merged.homeroomTeacherId !== ex?.homeroomTeacherId && t.status !== 'working') return 'GV đứng lớp phải đang công tác';
      if (!t.subjectIds.includes(merged.subjectId)) return `${t.fullName} không giảng dạy môn của lớp này`;
    }
    if (ex) {
      // Đổi thời gian học không được làm trùng lịch học của sinh viên trong lớp
      const clash = findStudentClash(
        { id: ex.id, studentIds: ex.studentIds ?? [], startDate: start, endDate: end },
        db.timetable.filter((t) => t.classId === ex.id),
      );
      if (clash) return clash;
    }
    return null;
  },
  transform: (d, ex) => {
    const yearId = d.academicYearId ?? ex?.academicYearId;
    const termId = d.termId ?? ex?.termId;
    const term = db.academicYears.find((y) => y.id === yearId)?.terms.find((t) => t.id === termId);
    return {
      ...d,
      // Chỉ cập nhật tên khi có gửi lên (tránh ghi đè thành undefined khi sửa một phần)
      ...(d.name !== undefined ? { name: d.name.trim() } : {}),
      // Sinh viên chỉ thay đổi qua API /classes/:id/members
      studentIds: ex?.studentIds ?? [],
      subjectId: d.subjectId ?? ex?.subjectId ?? null,
      termId: termId ?? null,
      startDate: d.startDate || (d.termId && d.termId !== ex?.termId ? '' : ex?.startDate) || term?.startDate || '',
      endDate: d.endDate || (d.termId && d.termId !== ex?.termId ? '' : ex?.endDate) || term?.endDate || '',
      homeroomTeacherId: d.homeroomTeacherId === undefined ? ex?.homeroomTeacherId ?? null : d.homeroomTeacherId || null,
    } as Partial<ClassRoom>;
  },
  scope: (req, items) => {
    const tid = currentTeacherId(req);
    if (!tid || can(req, P.CLASSES_MANAGE)) return items;
    const ids = teacherClassIds(tid);
    return items.filter((c) => ids.has(c.id));
  },
  beforeDelete: (c) => {
    if (db.timetable.some((t) => t.classId === c.id)) return 'Lớp học phần đang có lịch học trong thời khóa biểu';
    if (db.attendance.some((a) => a.classId === c.id)) return 'Lớp học phần đã có dữ liệu điểm danh';
    return null;
  },
});

export const classesRouter = Router();
// Danh sách sinh viên của lớp: admin hoặc giáo viên dạy lớp đó
classesRouter.get(
  '/:id/students',
  requirePermission(P.CLASSES_MANAGE, P.STUDENTS_MANAGE, P.ATTENDANCE_TAKE, P.GRADES_ENTER),
  (req: AuthedRequest, res) => {
    const tid = currentTeacherId(req);
    if (tid && !teacherClassIds(tid).has(req.params.id)) {
      return res.status(403).json({ message: 'Bạn không dạy lớp này' });
    }
    res.json(classStudents(req.params.id));
  },
);
// Quản lý sinh viên của lớp học phần: xem / thêm / xóa
classesRouter.get(
  '/:id/members',
  requirePermission(P.CLASSES_MANAGE),
  handle((req, res) => res.json(listMembers(req.params.id))),
);
classesRouter.post(
  '/:id/members',
  requirePermission(P.CLASSES_MANAGE),
  handle((req: AuthedRequest, res) => res.json(addMembers(req.params.id, req.body, actorName(req)))),
);
classesRouter.post(
  '/:id/members/remove',
  requirePermission(P.CLASSES_MANAGE),
  handle((req: AuthedRequest, res) => res.json(removeMembers(req.params.id, req.body, actorName(req)))),
);
classesRouter.use(classesCrud);

/* ---------------- Lớp học chung ---------------- */
const toHomeClassItem = (h: HomeClass): HomeClassListItem => ({
  ...h,
  studentCount: homeClassStudents(h.id).length,
  advisorName: db.teachers.find((t) => t.id === h.advisorTeacherId)?.fullName ?? '',
  sectionCount: sectionIdsOfHomeClass(h.id).size,
});

const homeClassesCrud = createCrudRouter<HomeClass>({
  collection: 'homeClasses',
  label: 'lớp học chung',
  read: [P.CLASSES_MANAGE, P.CLASSES_VIEW, P.STUDENTS_MANAGE],
  write: [P.CLASSES_MANAGE],
  describe: (h) => h.code,
  validate: (d, ex) => {
    const merged = { ...ex, ...d } as HomeClass;
    const errors = validateHomeClass(merged);
    if (Object.keys(errors).length) return Object.values(errors)[0];
    const code = String(merged.code).trim().toUpperCase();
    if (db.homeClasses.some((h) => h.id !== ex?.id && h.code === code)) return `Mã lớp ${code} đã tồn tại`;
    if (merged.advisorTeacherId) {
      const t = db.teachers.find((x) => x.id === merged.advisorTeacherId && !x.deletedAt);
      if (!t) return 'Giáo viên chủ nhiệm không tồn tại';
      if (merged.advisorTeacherId !== ex?.advisorTeacherId && t.status !== 'working') return 'GV chủ nhiệm phải đang công tác';
    }
    return null;
  },
  transform: (d, ex) =>
    ({
      ...d,
      ...(d.code !== undefined ? { code: String(d.code).trim().toUpperCase() } : {}),
      ...(d.department !== undefined ? { department: String(d.department).trim() } : {}),
      ...(d.major !== undefined ? { major: String(d.major).trim() } : {}),
      ...(d.startYear !== undefined ? { startYear: Number(d.startYear) } : {}),
      ...(d.endYear !== undefined ? { endYear: Number(d.endYear) } : {}),
      advisorTeacherId: d.advisorTeacherId === undefined ? ex?.advisorTeacherId ?? null : d.advisorTeacherId || null,
    }) as Partial<HomeClass>,
  beforeDelete: (h) => {
    const students = liveStudents().filter((s) => s.classId === h.id).length;
    if (students) return `Lớp vẫn còn ${students} sinh viên`;
    return null;
  },
});

export const homeClassesRouter = Router();
/** Danh sách kèm sĩ số, tên GV chủ nhiệm, số lớp học phần */
homeClassesRouter.get('/', requirePermission(P.CLASSES_MANAGE, P.CLASSES_VIEW, P.STUDENTS_MANAGE), (_req, res) => {
  res.json([...db.homeClasses].sort((a, b) => a.code.localeCompare(b.code)).map(toHomeClassItem));
});
homeClassesRouter.get('/:id/students', requirePermission(P.CLASSES_MANAGE, P.STUDENTS_MANAGE), (req, res) => {
  res.json(homeClassStudents(req.params.id));
});
// Quản lý sinh viên của lớp học chung: xem / thêm (phân lớp, chuyển lớp) / xóa (rút khỏi lớp)
homeClassesRouter.get(
  '/:id/members',
  requirePermission(P.CLASSES_MANAGE),
  handle((req, res) => res.json(listHomeClassMembers(req.params.id))),
);
homeClassesRouter.post(
  '/:id/members',
  requirePermission(P.CLASSES_MANAGE),
  handle((req: AuthedRequest, res) => res.json(addHomeClassMembers(req.params.id, req.body, actorName(req)))),
);
homeClassesRouter.post(
  '/:id/members/remove',
  requirePermission(P.CLASSES_MANAGE),
  handle((req: AuthedRequest, res) => res.json(removeHomeClassMembers(req.params.id, req.body, actorName(req)))),
);
homeClassesRouter.use(homeClassesCrud);

/* ---------------- Môn học ---------------- */
export const subjectsRouter = createCrudRouter<Subject>({
  collection: 'subjects',
  label: 'môn học',
  read: [P.SUBJECTS_MANAGE, P.SUBJECTS_VIEW, P.TIMETABLE_VIEW, P.GRADES_VIEW_OWN],
  write: [P.SUBJECTS_MANAGE],
  describe: (s) => s.name,
  validate: (d, ex) => {
    const merged = { ...ex, ...d };
    const err = validateSubject({ code: merged.code, name: merged.name, credits: merged.credits ?? DEFAULT_CREDITS });
    if (err) return err;
    const code = String(merged.code).trim().toUpperCase();
    if (db.subjects.some((s) => s.id !== ex?.id && s.code.toUpperCase() === code)) return 'Mã môn học đã tồn tại';
    const name = String(merged.name).trim().toLowerCase();
    if (db.subjects.some((s) => s.id !== ex?.id && s.name.trim().toLowerCase() === name)) return 'Tên môn học đã tồn tại';
    return null;
  },
  transform: (d, ex) =>
    ({
      ...d,
      ...(d.code !== undefined ? { code: d.code.trim().toUpperCase() } : {}),
      ...(d.name !== undefined ? { name: d.name.trim().replace(/\s+/g, ' ') } : {}),
      credits: d.credits !== undefined && (d.credits as unknown) !== '' ? Number(d.credits) : ex?.credits ?? DEFAULT_CREDITS,
    }) as Partial<Subject>,
  beforeDelete: (s) => {
    if (db.timetable.some((x) => x.subjectId === s.id)) return 'Môn học đang được dùng trong thời khóa biểu';
    const cls = db.classes.filter((c) => c.subjectId === s.id).map((c) => c.name);
    if (cls.length) return `Môn học đang được dùng ở lớp ${cls.join(', ')}`;
    if (db.teachers.some((t) => !t.deletedAt && t.subjectIds.includes(s.id))) return 'Môn học đang thuộc chuyên môn của giáo viên';
    if (db.grades.some((g) => g.subjectId === s.id)) return 'Môn học đã có điểm số';
    return null;
  },
});

/* ---------------- Năm học & học kỳ (chỉ đọc) ----------------
 * Module quản lý năm học / học kỳ đã được gỡ khỏi Admin.
 * Dữ liệu vẫn được dùng chung (lớp học phần, điểm, thời khóa biểu...) nên giữ API đọc.
 * Năm học / học kỳ hiện tại được tính theo ngày hôm nay.
 */
const withCurrent = (y: AcademicYear): AcademicYear => {
  const year = currentYear();
  const term = currentTerm();
  return { ...y, isCurrent: y.id === year?.id, currentTermId: y.id === year?.id ? term?.id ?? null : null };
};

export const academicYearsRouter = Router();
academicYearsRouter.use(requirePermission(P.ACADEMIC_VIEW));
academicYearsRouter.get('/', (_req, res) => {
  res.json([...db.academicYears].sort((a, b) => a.startDate.localeCompare(b.startDate)).map(withCurrent));
});
academicYearsRouter.get('/:id', (req, res) => {
  const y = db.academicYears.find((x) => x.id === req.params.id);
  if (!y) return res.status(404).json({ message: 'Không tìm thấy năm học' });
  res.json(withCurrent(y));
});

/* ---------------- Thời khóa biểu ----------------
 * Mỗi buổi học thuộc một lớp học phần (môn + học kỳ theo lớp), học liên tục N tiết.
 * Business logic: services/timetableService.ts
 */
const timetableScope = (req: AuthedRequest, items: TimetableEntry[]) => {
  if (can(req, P.TIMETABLE_MANAGE)) return items;
  const tid = currentTeacherId(req);
  if (tid) return items.filter((t) => t.teacherId === tid);
  const st = currentStudent(req);
  if (st) {
    const sections = sectionIdsOfStudent(st.id);
    return items.filter((t) => sections.has(t.classId));
  }
  return [];
};

const byDayPeriod = (a: TimetableEntry, b: TimetableEntry) => a.dayOfWeek - b.dayOfWeek || a.startPeriod - b.startPeriod;
const actorName = (req: AuthedRequest) => req.user?.fullName ?? 'unknown';

export const timetableRouter = Router();
/** Thời khóa biểu đã ghép tên lớp / môn / giáo viên — dùng cho mọi role (lọc theo quyền) */
timetableRouter.get('/view', requirePermission(P.TIMETABLE_MANAGE, P.TIMETABLE_VIEW), (req: AuthedRequest, res) => {
  const { classId, termId, teacherId } = req.query as Record<string, string | undefined>;
  const rows = timetableScope(req, db.timetable)
    .filter((t) => (!classId || t.classId === classId) && (!termId || t.termId === termId) && (!teacherId || t.teacherId === teacherId))
    .sort(byDayPeriod)
    .map(toView);
  res.json(rows);
});
timetableRouter.get('/', requirePermission(P.TIMETABLE_MANAGE, P.TIMETABLE_VIEW), (req: AuthedRequest, res) => {
  res.json(timetableScope(req, db.timetable));
});
timetableRouter.post(
  '/',
  requirePermission(P.TIMETABLE_MANAGE),
  handle((req: AuthedRequest, res) => {
    res.status(201).json(toView(createSession(req.body ?? {}, actorName(req))));
  }),
);
timetableRouter.put(
  '/:id',
  requirePermission(P.TIMETABLE_MANAGE),
  handle((req: AuthedRequest, res) => {
    res.json(toView(updateSession(req.params.id, req.body ?? {}, actorName(req))));
  }),
);
timetableRouter.delete(
  '/:id',
  requirePermission(P.TIMETABLE_MANAGE),
  handle((req: AuthedRequest, res) => {
    deleteSession(req.params.id, actorName(req));
    res.status(204).end();
  }),
);
