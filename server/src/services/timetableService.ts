import {
  dayLabel,
  periodRangeLabel,
  sessionsOverlap,
  validateTimetableInput,
  type ClassRoom,
  type TimetableEntry,
  type TimetableInput,
  type TimetableViewEntry,
} from '@sm/shared';
import { db, logActivity, newId } from '../db';
import { badRequest, conflict, notFound } from '../errors';

/**
 * Business logic Thời khóa biểu: mỗi buổi học thuộc một lớp học phần,
 * môn học & học kỳ lấy theo lớp, giáo viên phải dạy được môn đó.
 */

const classOf = (id: string) => db.classes.find((c) => c.id === id);

export function toView(t: TimetableEntry): TimetableViewEntry {
  const c = classOf(t.classId);
  const s = db.subjects.find((x) => x.id === t.subjectId);
  const teacher = db.teachers.find((x) => x.id === t.teacherId);
  return {
    ...t,
    className: c?.name ?? '',
    homeClassCodes: c ? homeClassCodesOf(c) : [],
    classStartDate: c?.startDate ?? '',
    classEndDate: c?.endDate ?? '',
    subjectCode: s?.code ?? '',
    subjectName: s?.name ?? '',
    teacherCode: teacher?.code ?? '',
    teacherName: teacher?.fullName ?? '',
    teacherEmail: teacher?.email ?? '',
  };
}

export const describeSession = (t: TimetableEntry) => {
  const c = classOf(t.classId)?.name ?? '?';
  const s = db.subjects.find((x) => x.id === t.subjectId)?.name ?? '?';
  return `${s} - ${c} (${dayLabel(t.dayOfWeek)}, tiết ${periodRangeLabel(t)})`;
};

/** Hai lớp học phần có thời gian diễn ra giao nhau không */
const datesOverlap = (a?: ClassRoom, b?: ClassRoom) =>
  !a || !b || (a.startDate <= b.endDate && b.startDate <= a.endDate);

function normalize(input: Partial<TimetableInput>, existing?: TimetableEntry): TimetableInput {
  const m = { ...existing, ...input };
  return {
    classId: String(m.classId ?? ''),
    // Môn học mặc định theo lớp học phần
    subjectId: String(m.subjectId || classOf(String(m.classId ?? ''))?.subjectId || ''),
    teacherId: String(m.teacherId ?? ''),
    dayOfWeek: Number(m.dayOfWeek),
    startPeriod: Number(m.startPeriod),
    periodCount: Number(m.periodCount),
    startTime: String(m.startTime ?? '').trim(),
  };
}

function validate(input: TimetableInput, existing?: TimetableEntry): ClassRoom & { termId: string } {
  const errors = validateTimetableInput(input);
  const cls = input.classId ? classOf(input.classId) : undefined;
  if (input.classId && !cls) errors.classId = 'Lớp học không tồn tại';
  else if (cls && !cls.termId) errors.classId = `Lớp ${cls.name} chưa có học kỳ`;
  if (cls && input.subjectId && cls.subjectId && cls.subjectId !== input.subjectId) {
    errors.subjectId = 'Môn học phải trùng với môn của lớp học phần';
  }
  if (input.subjectId && !db.subjects.some((s) => s.id === input.subjectId)) errors.subjectId = 'Môn học không tồn tại';

  const teacher = input.teacherId ? db.teachers.find((t) => t.id === input.teacherId && !t.deletedAt) : undefined;
  if (input.teacherId && !teacher) errors.teacherId = 'Giáo viên không tồn tại';
  else if (teacher) {
    const unchanged = existing?.teacherId === teacher.id;
    if (teacher.status !== 'working' && !unchanged) errors.teacherId = 'Giáo viên không ở trạng thái đang công tác';
    else if (input.subjectId && !teacher.subjectIds.includes(input.subjectId) && !unchanged) {
      errors.teacherId = 'Giáo viên không dạy môn học này';
    }
  }
  if (Object.keys(errors).length) throw badRequest(Object.values(errors)[0], errors);

  // Trùng lịch: cùng lớp, hoặc cùng giáo viên ở lớp có thời gian học giao nhau
  for (const other of db.timetable) {
    if (other.id === existing?.id || !sessionsOverlap(other, input)) continue;
    const when = `${dayLabel(other.dayOfWeek)}, tiết ${periodRangeLabel(other)}`;
    const otherClass = classOf(other.classId);
    if (other.classId === input.classId) {
      throw conflict(`Lớp ${cls!.name} đã có buổi học ${when}`, { startPeriod: 'Trùng lịch của lớp' });
    }
    if (other.teacherId === input.teacherId && datesOverlap(cls, otherClass)) {
      throw conflict(`Giáo viên ${teacher!.fullName} đã dạy lớp ${otherClass?.name ?? '?'} vào ${when}`, {
        teacherId: 'Giáo viên bị trùng lịch',
      });
    }
  }
  // Trùng lịch của sinh viên trong lớp (sinh viên học nhiều lớp học phần)
  const studentClash = findStudentClash(cls!, [{ ...input, id: existing?.id ?? '__new__' }]);
  if (studentClash) throw conflict(studentClash, { startPeriod: 'Trùng lịch của sinh viên trong lớp' });
  return cls as ClassRoom & { termId: string };
}

export function createSession(input: Partial<TimetableInput>, actor: string): TimetableEntry {
  const data = normalize(input);
  const cls = validate(data);
  const entry: TimetableEntry = { id: newId(), ...data, termId: cls.termId };
  db.timetable.push(entry);
  logActivity(actor, 'thêm buổi học', describeSession(entry));
  return entry;
}

export function updateSession(id: string, input: Partial<TimetableInput>, actor: string): TimetableEntry {
  const idx = db.timetable.findIndex((x) => x.id === id);
  if (idx < 0) throw notFound('Không tìm thấy buổi học');
  const data = normalize(input, db.timetable[idx]);
  const cls = validate(data, db.timetable[idx]);
  db.timetable[idx] = { ...db.timetable[idx], ...data, termId: cls.termId };
  logActivity(actor, 'cập nhật buổi học', describeSession(db.timetable[idx]));
  return db.timetable[idx];
}

export function deleteSession(id: string, actor: string) {
  const idx = db.timetable.findIndex((x) => x.id === id);
  if (idx < 0) throw notFound('Không tìm thấy buổi học');
  const [removed] = db.timetable.splice(idx, 1);
  logActivity(actor, 'xóa buổi học', describeSession(removed));
}

/** Tổng số tiết/tuần của danh sách buổi học */
export const totalPeriods = (entries: TimetableEntry[]) => entries.reduce((s, e) => s + (e.periodCount || 0), 0);

/** Mã các lớp học chung của sinh viên trong lớp học phần (hiển thị gọn trên thời khóa biểu) */
export function homeClassCodesOf(section: Pick<ClassRoom, 'studentIds'>): string[] {
  const ids = new Set(section.studentIds ?? []);
  const homeIds = new Set(db.students.filter((s) => !s.deletedAt && ids.has(s.id) && s.classId).map((s) => s.classId!));
  return db.homeClasses
    .filter((h) => homeIds.has(h.id))
    .map((h) => h.code)
    .sort();
}

/**
 * Trùng lịch của sinh viên: một sinh viên học nhiều lớp học phần, nên buổi học của các lớp học phần
 * có chung sinh viên (và thời gian học giao nhau) không được trùng giờ.
 * @param studentIds sinh viên cần kiểm tra (mặc định: toàn bộ sinh viên của lớp)
 */
export function findStudentClash(
  section: Pick<ClassRoom, 'id' | 'studentIds' | 'startDate' | 'endDate'>,
  sessions: Pick<TimetableEntry, 'id' | 'dayOfWeek' | 'startPeriod' | 'periodCount'>[],
  studentIds: string[] = section.studentIds ?? [],
): string | null {
  const ids = new Set(studentIds.filter((id) => db.students.some((s) => s.id === id && !s.deletedAt)));
  if (!ids.size || !sessions.length) return null;
  const mine = new Set(sessions.map((s) => s.id));
  for (const other of db.timetable) {
    if (other.classId === section.id || mine.has(other.id)) continue;
    const otherSection = classOf(other.classId);
    const sharedId = otherSection?.studentIds?.find((id) => ids.has(id));
    if (!sharedId || !datesOverlap(section as ClassRoom, otherSection)) continue;
    if (sessions.some((s) => sessionsOverlap(s, other))) {
      const st = db.students.find((s) => s.id === sharedId);
      const more = (otherSection?.studentIds ?? []).filter((id) => ids.has(id)).length - 1;
      return (
        `Sinh viên ${st?.fullName ?? '?'} (${st?.code ?? '?'})${more > 0 ? ` và ${more} sinh viên khác` : ''} ` +
        `đã có buổi học ${otherSection?.name ?? ''} vào ${dayLabel(other.dayOfWeek)}, tiết ${periodRangeLabel(other)}`
      );
    }
  }
  return null;
}
