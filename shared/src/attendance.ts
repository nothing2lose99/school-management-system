import type { AttendanceStatus, ID } from './types';

/**
 * Chuyên cần theo lớp học phần.
 *  - Số tiết vắng = tổng số tiết của các buổi Vắng có phép + Vắng không phép (đi trễ không tính vắng)
 *  - Tỉ lệ vắng  = số tiết vắng / tổng số tiết của lớp học phần
 *  - Vắng quá ABSENCE_LIMIT_PERCENT → không đủ điều kiện dự thi; từ ABSENCE_WARNING_PERCENT → cảnh báo
 */
export const ABSENCE_LIMIT_PERCENT = 20;
export const ABSENCE_WARNING_PERCENT = 15;

/** Trạng thái tính là vắng */
export const ABSENT_STATUSES: readonly AttendanceStatus[] = ['absent', 'excused'];

export type AbsenceLevel = 'ok' | 'warning' | 'banned';
export const ABSENCE_LEVEL_LABELS: Record<AbsenceLevel, string> = {
  ok: 'Đủ điều kiện dự thi',
  warning: 'Cảnh báo chuyên cần',
  banned: 'Không đủ điều kiện dự thi',
};

export const absenceLevel = (percent: number): AbsenceLevel =>
  percent > ABSENCE_LIMIT_PERCENT ? 'banned' : percent >= ABSENCE_WARNING_PERCENT ? 'warning' : 'ok';

/** Một buổi học sinh viên đi trễ / vắng */
export interface AttendanceSessionRow {
  date: string;
  dayOfWeek: number;
  startPeriod: number;
  periodCount: number;
  status: AttendanceStatus;
  note?: string;
}

/** Chuyên cần của sinh viên tại một lớp học phần */
export interface SectionAttendanceSummary {
  classId: ID;
  className: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  startDate: string;
  endDate: string;
  /** Tổng số tiết của lớp học phần (toàn bộ thời gian học) */
  totalPeriods: number;
  /** Số buổi đã diễn ra tính đến hôm nay / tổng số buổi */
  heldSessions: number;
  totalSessions: number;
  /** Số buổi đã được điểm danh cho sinh viên */
  recordedSessions: number;
  absentPeriods: number;
  latePeriods: number;
  /** 0..100, làm tròn 2 chữ số */
  absentPercent: number;
  level: AbsenceLevel;
  /** Các buổi đi trễ / vắng (mới nhất trước) */
  rows: AttendanceSessionRow[];
}

export interface StudentAttendanceReport {
  studentId: ID;
  termId: ID | null;
  sections: SectionAttendanceSummary[];
}
