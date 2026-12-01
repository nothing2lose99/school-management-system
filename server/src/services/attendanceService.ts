import {
  ABSENT_STATUSES,
  absenceLevel,
  dayLabel,
  periodRangeLabel,
  sessionDates,
  sessionsOnDate,
  type AttendanceStatus,
  type ClassRoom,
  type SectionAttendanceSummary,
  type StudentAttendanceReport,
} from '@sm/shared';
import { db, logActivity, newId } from '../db';
import { badRequest, notFound } from '../errors';
import { classStudents, sectionIdsOfStudent } from '../scope';
import { todayIso } from './common';

/**
 * Business logic Điểm danh: điểm danh theo buổi học của lớp học phần.
 * Một bản ghi = sinh viên + lớp học phần + ngày.
 */

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const vn = (iso: string) => iso.split('-').reverse().join('/');

const sessionsOf = (classId: string) => db.timetable.filter((t) => t.classId === classId);

/** Kiểm tra lớp + ngày có buổi học để điểm danh. Trả về lớp và các buổi học trong ngày. */
export function assertAttendanceSession(classId: unknown, date: unknown) {
  if (typeof classId !== 'string' || !classId) throw badRequest('Vui lòng chọn lớp học phần', { classId: 'Chưa chọn lớp' });
  const cls = db.classes.find((c) => c.id === classId);
  if (!cls) throw notFound('Lớp học phần không tồn tại');
  if (typeof date !== 'string' || !ISO_RE.test(date)) throw badRequest('Ngày điểm danh không hợp lệ', { date: 'Ngày không hợp lệ' });
  if (date > todayIso()) throw badRequest('Không thể điểm danh cho ngày chưa diễn ra', { date: 'Ngày trong tương lai' });
  if (!cls.startDate || !cls.endDate || date < cls.startDate || date > cls.endDate) {
    throw badRequest(`Lớp ${cls.name} chỉ học từ ${vn(cls.startDate)} đến ${vn(cls.endDate)}`, { date: 'Ngoài thời gian học của lớp' });
  }
  const sessions = sessionsOnDate(sessionsOf(cls.id), cls, date);
  if (!sessions.length) {
    const days = [...new Set(sessionsOf(cls.id).map((s) => s.dayOfWeek))].sort().map(dayLabel);
    throw badRequest(
      `Lớp ${cls.name} không có buổi học vào ngày ${vn(date)}${days.length ? ` (lịch học: ${days.join(', ')})` : ' — lớp chưa có lịch học trong thời khóa biểu'}`,
      { date: 'Không có buổi học' },
    );
  }
  return { cls, sessions };
}

/** Lưu điểm danh một buổi học của lớp (upsert theo sinh viên + lớp + ngày) */
export function saveAttendance(body: unknown, actor: string) {
  const { classId, date, records } = (body ?? {}) as { classId?: unknown; date?: unknown; records?: unknown };
  const { cls, sessions } = assertAttendanceSession(classId, date);
  if (!Array.isArray(records) || !records.length) throw badRequest('Chưa có sinh viên nào được điểm danh');

  const members = new Map(classStudents(cls.id).map((s) => [s.id, s]));
  if (!members.size) throw badRequest(`Lớp ${cls.name} chưa có sinh viên đang học`);
  const clean = (records as { studentId?: unknown; status?: unknown; note?: unknown }[]).map((r) => {
    const st = typeof r.studentId === 'string' ? members.get(r.studentId) : undefined;
    if (!st) throw badRequest('Có sinh viên không thuộc lớp học phần này (hoặc không còn đang học)');
    if (!ATTENDANCE_STATUSES.includes(r.status as AttendanceStatus)) throw badRequest(`Trạng thái điểm danh của ${st.fullName} không hợp lệ`);
    return { studentId: st.id, status: r.status as AttendanceStatus, note: typeof r.note === 'string' ? r.note.trim() || undefined : undefined };
  });

  for (const r of clean) {
    const existing = db.attendance.find((a) => a.studentId === r.studentId && a.classId === cls.id && a.date === date);
    if (existing) Object.assign(existing, { status: r.status, note: r.note });
    else db.attendance.push({ id: newId(), studentId: r.studentId, classId: cls.id, date: date as string, status: r.status, note: r.note });
  }
  logActivity(actor, 'điểm danh', `lớp ${cls.name} ngày ${vn(date as string)} (tiết ${sessions.map(periodRangeLabel).join(', ')})`);
  return { saved: clean.length };
}

/* ---------------- Báo cáo chuyên cần của sinh viên ---------------- */

function sectionSummary(cls: ClassRoom, studentId: string): SectionAttendanceSummary {
  const sessions = sessionsOf(cls.id);
  const all = sessionDates(sessions, cls);
  const today = todayIso();
  const periodsOn = (date: string) => sessionsOnDate(sessions, cls, date);
  const records = db.attendance.filter((a) => a.classId === cls.id && a.studentId === studentId);

  let absentPeriods = 0;
  let latePeriods = 0;
  const rows: SectionAttendanceSummary['rows'] = [];
  for (const r of records) {
    const daySessions = periodsOn(r.date);
    if (!daySessions.length) continue; // bản ghi không khớp buổi học nào
    const periods = daySessions.reduce((s, x) => s + x.periodCount, 0);
    if (ABSENT_STATUSES.includes(r.status)) absentPeriods += periods;
    else if (r.status === 'late') latePeriods += periods;
    else continue;
    const first = [...daySessions].sort((a, b) => a.startPeriod - b.startPeriod)[0];
    rows.push({ date: r.date, dayOfWeek: first.dayOfWeek, startPeriod: first.startPeriod, periodCount: periods, status: r.status, note: r.note });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));

  const totalPeriods = all.reduce((s, x) => s + x.session.periodCount, 0);
  const absentPercent = totalPeriods ? Math.round((absentPeriods / totalPeriods) * 10000) / 100 : 0;
  const subject = db.subjects.find((s) => s.id === cls.subjectId);
  return {
    classId: cls.id,
    className: cls.name,
    subjectCode: subject?.code ?? '',
    subjectName: subject?.name ?? '',
    teacherName: db.teachers.find((t) => t.id === cls.homeroomTeacherId)?.fullName ?? '',
    startDate: cls.startDate,
    endDate: cls.endDate,
    totalPeriods,
    totalSessions: all.length,
    heldSessions: all.filter((x) => x.date <= today).length,
    recordedSessions: new Set(records.filter((r) => periodsOn(r.date).length).map((r) => r.date)).size,
    absentPeriods,
    latePeriods,
    absentPercent,
    level: absenceLevel(absentPercent),
    rows,
  };
}

/** Chuyên cần của sinh viên theo từng lớp học phần đang học (lọc theo học kỳ nếu có) */
export function studentAttendanceReport(studentId: string, termId?: string | null): StudentAttendanceReport {
  if (!db.students.some((s) => s.id === studentId && !s.deletedAt)) throw notFound('Không tìm thấy sinh viên');
  const ids = sectionIdsOfStudent(studentId);
  const sections = db.classes
    .filter((c) => ids.has(c.id) && (!termId || c.termId === termId))
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name))
    .map((c) => sectionSummary(c, studentId));
  return { studentId, termId: termId ?? null, sections };
}
