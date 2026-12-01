import { Router } from 'express';
import { totalPeriods } from '../services/timetableService';
import { PERMISSIONS as P, type AdminDashboardStats } from '@sm/shared';
import { db } from '../db';
import { requirePermission, type AuthedRequest } from '../auth';
import { currentStudent, currentTeacherId, currentTerm, currentYear, liveStudents, studentsInClasses, teacherClassIds, sectionIdsOfStudent } from '../scope';

export const dashboardRouter = Router();

const attendanceRate = (rows: typeof db.attendance) => {
  if (!rows.length) return 0;
  const attended = rows.filter((r) => r.status === 'present' || r.status === 'late').length;
  return Math.round((attended / rows.length) * 1000) / 10;
};

const termRange = () => {
  const term = currentTerm();
  return (d: string) => !term || (d >= term.startDate && d <= term.endDate);
};

/** Dashboard Admin */
dashboardRouter.get('/admin', requirePermission(P.STUDENTS_MANAGE, P.ACCOUNTS_MANAGE), (_req, res) => {
  const inTerm = termRange();
  const year = currentYear();
  const term = currentTerm();
  const stats: AdminDashboardStats = {
    totalStudents: liveStudents().length,
    totalTeachers: db.teachers.filter((t) => !t.deletedAt).length,
    totalClasses: db.classes.filter((c) => !year || c.academicYearId === year.id).length,
    totalSubjects: db.subjects.length,
    attendanceRate: attendanceRate(db.attendance.filter((a) => inTerm(a.date))),
    currentAcademicYear: year ? { id: year.id, name: year.name } : null,
    currentTerm: term ? { id: term.id, name: term.name } : null,
    recentActivities: db.activities.slice(0, 10),
  };
  res.json(stats);
});

/** Dashboard Giáo viên & Sinh viên (giữ nguyên chức năng hiện có) */
dashboardRouter.get('/me', requirePermission(P.DASHBOARD_VIEW), (req: AuthedRequest, res) => {
  const year = currentYear();
  const term = currentTerm();
  const base = { currentAcademicYear: year?.name ?? null, currentTerm: term?.name ?? null };
  const inTerm = termRange();

  const tid = currentTeacherId(req);
  if (tid) {
    const classIds = teacherClassIds(tid);
    return res.json({
      ...base,
      totalClasses: classIds.size,
      totalStudents: studentsInClasses(classIds).length,
      periodsPerWeek: totalPeriods(db.timetable.filter((t) => t.teacherId === tid && (!term || t.termId === term.id))),
      attendanceRate: attendanceRate(db.attendance.filter((a) => classIds.has(a.classId) && inTerm(a.date))),
    });
  }

  const st = currentStudent(req);
  if (st) {
    const grades = db.grades.filter((g) => g.studentId === st.id && (!term || g.termId === term.id));
    const avg = grades.length ? Math.round((grades.reduce((s, g) => s + g.score, 0) / grades.length) * 100) / 100 : null;
    return res.json({
      ...base,
      className: db.homeClasses.find((c) => c.id === st.classId)?.code ?? null,
      averageScore: avg,
      attendanceRate: attendanceRate(db.attendance.filter((a) => a.studentId === st.id && inTerm(a.date))),
      unreadNotifications: db.notifications.filter((n) => sectionIdsOfStudent(st.id).has(n.classId)).length,
    });
  }
  res.json(base);
});
