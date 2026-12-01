import type { ID } from './types';

/**
 * Thời khóa biểu theo mô hình cao đẳng/đại học:
 * mỗi buổi học = 1 lớp học phần, học liên tục `periodCount` tiết bắt đầu từ `startPeriod`.
 * Một ngày có 16 tiết — Sáng 1-6, Chiều 7-12, Tối 13-16.
 */

/** 2..7 = Thứ 2..Thứ 7, 8 = Chủ nhật */
export const TIMETABLE_DAYS = [2, 3, 4, 5, 6, 7, 8] as const;
export const dayLabel = (d: number) => (d === 8 ? 'Chủ nhật' : `Thứ ${d}`);

export const MAX_PERIOD = 16;
export const MAX_SESSION_PERIODS = 6;
export const DEFAULT_SESSION_PERIODS = 4;

/** Giờ bắt đầu chuẩn của từng tiết (tiết 1 → index 0), mỗi tiết 50 phút */
export const PERIOD_TIMES = [
  '07:00', '07:50', '08:50', '09:40', '10:40', '11:30', // Sáng
  '12:30', '13:20', '14:20', '15:10', '16:10', '17:00', // Chiều
  '18:00', '18:50', '19:50', '20:40', // Tối
] as const;

export const PERIOD_SHIFTS = [
  { key: 'morning', label: 'Sáng', from: 1, to: 6 },
  { key: 'afternoon', label: 'Chiều', from: 7, to: 12 },
  { key: 'evening', label: 'Tối', from: 13, to: 16 },
] as const;

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const periodStartTime = (period: number) => PERIOD_TIMES[period - 1] ?? '';
export const sessionEndPeriod = (e: { startPeriod: number; periodCount: number }) => e.startPeriod + e.periodCount - 1;
/** "13-16" hoặc "5" nếu chỉ 1 tiết */
export const periodRangeLabel = (e: { startPeriod: number; periodCount: number }) =>
  e.periodCount > 1 ? `${e.startPeriod}-${sessionEndPeriod(e)}` : String(e.startPeriod);
/** "18:00" → "18g00" */
export const formatClock = (time: string) => (TIME_RE.test(time) ? time.replace(':', 'g') : time);

export interface TimetableEntry {
  id: ID;
  classId: ID;
  subjectId: ID;
  teacherId: ID;
  /** Lấy theo học kỳ của lớp học phần */
  termId: ID;
  dayOfWeek: number;
  startPeriod: number;
  periodCount: number;
  /** HH:mm */
  startTime: string;
}

export interface TimetableViewEntry extends TimetableEntry {
  /** Tên lớp học phần (vd Lập trình Java-A) */
  className: string;
  /** Mã các lớp học chung tham gia lớp học phần (vd DHCNTT21A) */
  homeClassCodes: string[];
  subjectCode: string;
  subjectName: string;
  teacherCode: string;
  teacherName: string;
  teacherEmail: string;
  /** Thời gian diễn ra của lớp học phần — buổi học chỉ hiển thị trong khoảng này */
  classStartDate: string;
  classEndDate: string;
}

export interface TimetableInput {
  classId: ID;
  subjectId: ID;
  teacherId: ID;
  dayOfWeek: number;
  startPeriod: number;
  periodCount: number;
  startTime: string;
}

export const emptyTimetableInput = (dayOfWeek = 2, startPeriod = 1): TimetableInput => ({
  classId: '',
  subjectId: '',
  teacherId: '',
  dayOfWeek,
  startPeriod,
  periodCount: Math.min(DEFAULT_SESSION_PERIODS, MAX_PERIOD - startPeriod + 1),
  startTime: periodStartTime(startPeriod),
});

/** Kiểm tra dữ liệu buổi học (dùng chung client + server). Trả về lỗi theo field. */
export function validateTimetableInput(i: Partial<TimetableInput>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!i.classId) e.classId = 'Vui lòng chọn lớp học';
  if (!i.subjectId) e.subjectId = 'Vui lòng chọn môn học';
  if (!i.teacherId) e.teacherId = 'Vui lòng chọn giáo viên';
  const day = Number(i.dayOfWeek);
  if (!(TIMETABLE_DAYS as readonly number[]).includes(day)) e.dayOfWeek = 'Thứ không hợp lệ';
  const start = Number(i.startPeriod);
  const count = Number(i.periodCount);
  if (!Number.isInteger(start) || start < 1 || start > MAX_PERIOD) e.startPeriod = `Tiết bắt đầu từ 1 đến ${MAX_PERIOD}`;
  if (!Number.isInteger(count) || count < 1 || count > MAX_SESSION_PERIODS) e.periodCount = `Số tiết từ 1 đến ${MAX_SESSION_PERIODS}`;
  else if (!e.startPeriod && start + count - 1 > MAX_PERIOD) e.periodCount = `Vượt quá tiết ${MAX_PERIOD} trong ngày`;
  if (!i.startTime || !TIME_RE.test(i.startTime)) e.startTime = 'Giờ bắt đầu không hợp lệ (HH:mm)';
  return e;
}

/* ---------------- Ngày học cụ thể ---------------- */

/** "2026-11-30" (yyyy-mm-dd) → 2..7 = Thứ 2..Thứ 7, 8 = Chủ nhật */
export function dayOfWeekOfIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = CN
  return js === 0 ? 8 : js + 1;
}

const addDaysIso = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Các buổi học của lớp diễn ra vào ngày `iso` (đúng thứ và nằm trong thời gian học của lớp) */
export function sessionsOnDate<T extends { dayOfWeek: number }>(
  sessions: T[],
  cls: { startDate: string; endDate: string },
  iso: string,
): T[] {
  if (!cls.startDate || !cls.endDate || iso < cls.startDate || iso > cls.endDate) return [];
  const dow = dayOfWeekOfIso(iso);
  return sessions.filter((s) => s.dayOfWeek === dow);
}

/** Toàn bộ ngày học của lớp (theo thứ tự thời gian), có thể giới hạn đến ngày `until` */
export function sessionDates<T extends { dayOfWeek: number; startPeriod: number }>(
  sessions: T[],
  cls: { startDate: string; endDate: string },
  until?: string,
): { date: string; session: T }[] {
  if (!cls.startDate || !cls.endDate || !sessions.length) return [];
  const end = until && until < cls.endDate ? until : cls.endDate;
  const out: { date: string; session: T }[] = [];
  for (let d = cls.startDate; d <= end; d = addDaysIso(d, 1)) {
    const dow = dayOfWeekOfIso(d);
    sessions
      .filter((s) => s.dayOfWeek === dow)
      .sort((a, b) => a.startPeriod - b.startPeriod)
      .forEach((s) => out.push({ date: d, session: s }));
  }
  return out;
}

/** Hai buổi học có giao nhau về tiết trong cùng một thứ không */
export const sessionsOverlap = (
  a: { dayOfWeek: number; startPeriod: number; periodCount: number },
  b: { dayOfWeek: number; startPeriod: number; periodCount: number },
) => a.dayOfWeek === b.dayOfWeek && a.startPeriod <= sessionEndPeriod(b) && b.startPeriod <= sessionEndPeriod(a);
