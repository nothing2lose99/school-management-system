import { Router } from 'express';
import { PERMISSIONS as P } from '@sm/shared';
import { db } from '../db';
import { can, requirePermission, type AuthedRequest } from '../auth';
import { handle } from '../errors';
import { currentStudent, currentTeacherId, teacherClassIds } from '../scope';
import { saveAttendance, studentAttendanceReport } from '../services/attendanceService';
import { saveClassGrades } from '../services/gradeService';
import { studentTranscript } from '../services/transcriptService';

/* ================= Điểm danh ================= */
export const attendanceRouter = Router();

attendanceRouter.get(
  '/',
  requirePermission(P.ATTENDANCE_MANAGE, P.ATTENDANCE_TAKE, P.ATTENDANCE_VIEW_OWN),
  (req: AuthedRequest, res) => {
    const { classId, date, from, to, studentId } = req.query as Record<string, string | undefined>;
    let rows = db.attendance;

    if (!can(req, P.ATTENDANCE_MANAGE)) {
      const tid = currentTeacherId(req);
      const st = currentStudent(req);
      if (tid) {
        const ids = teacherClassIds(tid);
        rows = rows.filter((r) => ids.has(r.classId));
      } else if (st) {
        rows = rows.filter((r) => r.studentId === st.id);
      } else rows = [];
    }
    if (studentId) rows = rows.filter((r) => r.studentId === studentId);
    if (classId) rows = rows.filter((r) => r.classId === classId);
    if (date) rows = rows.filter((r) => r.date === date);
    if (from) rows = rows.filter((r) => r.date >= from);
    if (to) rows = rows.filter((r) => r.date <= to);
    res.json(rows);
  },
);

/**
 * Chuyên cần theo lớp học phần.
 * Sinh viên: của chính mình · Admin: của sinh viên bất kỳ (?studentId=)
 */
attendanceRouter.get(
  '/report',
  requirePermission(P.ATTENDANCE_MANAGE, P.ATTENDANCE_VIEW_OWN),
  handle((req: AuthedRequest, res) => {
    const { studentId, termId } = req.query as Record<string, string | undefined>;
    const st = currentStudent(req);
    const target = can(req, P.ATTENDANCE_MANAGE) ? studentId : st?.id;
    if (!target) return res.status(400).json({ message: 'Thiếu sinh viên' });
    res.json(studentAttendanceReport(target, termId || null));
  }),
);

/** Lưu điểm danh một buổi học của lớp học phần (upsert theo sinh viên + lớp + ngày) */
attendanceRouter.post(
  '/bulk',
  requirePermission(P.ATTENDANCE_MANAGE, P.ATTENDANCE_TAKE),
  handle((req: AuthedRequest, res) => {
    const tid = currentTeacherId(req);
    const classId = (req.body as { classId?: string } | undefined)?.classId;
    if (!can(req, P.ATTENDANCE_MANAGE) && tid && classId && !teacherClassIds(tid).has(classId)) {
      return res.status(403).json({ message: 'Bạn không dạy lớp này' });
    }
    res.json(saveAttendance(req.body, req.user!.fullName));
  }),
);

/* ================= Điểm số ================= */
export const gradesRouter = Router();

gradesRouter.get('/', requirePermission(P.GRADES_MANAGE, P.GRADES_ENTER, P.GRADES_VIEW_OWN), (req: AuthedRequest, res) => {
  const { classId, subjectId, termId, studentId } = req.query as Record<string, string | undefined>;
  let rows = db.grades;

  if (!can(req, P.GRADES_MANAGE)) {
    const tid = currentTeacherId(req);
    const st = currentStudent(req);
    if (tid) {
      // Giáo viên: điểm của các lớp học phần mình dạy
      const classIds = teacherClassIds(tid);
      rows = rows.filter((g) => classIds.has(g.classId));
    } else if (st) {
      rows = rows.filter((g) => g.studentId === st.id);
    } else rows = [];
  }
  if (classId) rows = rows.filter((g) => g.classId === classId);
  if (studentId) rows = rows.filter((g) => g.studentId === studentId);
  if (subjectId) rows = rows.filter((g) => g.subjectId === subjectId);
  if (termId) rows = rows.filter((g) => g.termId === termId);
  res.json(rows);
});

/**
 * Kết quả học tập (bảng điểm theo học kỳ, chỉ các lớp học phần đã / đang học).
 * Sinh viên: của chính mình · Admin: của sinh viên bất kỳ (?studentId=)
 */
gradesRouter.get(
  '/transcript',
  requirePermission(P.GRADES_MANAGE, P.GRADES_VIEW_OWN),
  handle((req: AuthedRequest, res) => {
    const st = currentStudent(req);
    const target = can(req, P.GRADES_MANAGE) ? (req.query.studentId as string | undefined) : st?.id;
    if (!target) return res.status(400).json({ message: 'Thiếu sinh viên' });
    res.json(studentTranscript(target));
  }),
);

/**
 * Nhập / cập nhật bảng điểm theo lớp học phần: { classId, entries: [{ studentId, type, score }] }.
 * Môn học + học kỳ lấy theo lớp. Giáo viên chỉ nhập được lớp mình dạy.
 */
gradesRouter.post(
  '/bulk',
  requirePermission(P.GRADES_MANAGE, P.GRADES_ENTER),
  handle((req: AuthedRequest, res) => {
    const tid = currentTeacherId(req);
    const classId = (req.body as { classId?: string } | undefined)?.classId;
    if (!can(req, P.GRADES_MANAGE) && tid && classId && !teacherClassIds(tid).has(classId)) {
      return res.status(403).json({ message: 'Bạn không dạy lớp học phần này' });
    }
    res.json(saveClassGrades(req.body, req.user!.fullName));
  }),
);
