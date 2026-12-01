import { db } from './db';
import type { AuthedRequest } from './auth';

/** Các helper xác định phạm vi dữ liệu theo người dùng hiện tại */

export function currentTeacherId(req: AuthedRequest): string | null {
  return req.user?.role === 'teacher' ? req.user.profileId ?? null : null;
}

export function currentStudent(req: AuthedRequest) {
  if (req.user?.role !== 'student') return null;
  return db.students.find((s) => s.id === req.user!.profileId && !s.deletedAt) ?? null;
}

/** Sinh viên chưa bị xóa mềm */
export const liveStudents = () => db.students.filter((s) => !s.deletedAt);

/**
 * Lớp học phần (section.studentIds): sinh viên được thêm / xóa trực tiếp vào lớp.
 * Lớp học chung (student.classId) chỉ là lớp sinh hoạt theo khóa.
 */
const studentIdsOf = (sectionId: string) => new Set(db.classes.find((c) => c.id === sectionId)?.studentIds ?? []);

/** Toàn bộ sinh viên (chưa xóa) có trong lớp học phần, mọi trạng thái */
export const sectionMembers = (sectionId: string) => {
  const ids = studentIdsOf(sectionId);
  return db.students.filter((s) => !s.deletedAt && ids.has(s.id));
};

/** Sinh viên đang học của một lớp học phần (dùng cho điểm danh / nhập điểm) */
export const classStudents = (sectionId: string) => sectionMembers(sectionId).filter((s) => s.status === 'studying');

/** Sinh viên đang học thuộc một trong các lớp học phần */
export const studentsInClasses = (sectionIds: Set<string>) => {
  const ids = new Set([...sectionIds].flatMap((id) => [...studentIdsOf(id)]));
  return db.students.filter((s) => !s.deletedAt && ids.has(s.id) && s.status === 'studying');
};

/** Sinh viên đang học thuộc lớp chung */
export const homeClassStudents = (homeClassId: string) =>
  db.students.filter((s) => !s.deletedAt && s.classId === homeClassId && s.status === 'studying');

/** Các lớp học phần mà sinh viên đang học */
export const sectionIdsOfStudent = (studentId: string | null | undefined) =>
  new Set(studentId ? db.classes.filter((c) => c.studentIds?.includes(studentId)).map((c) => c.id) : []);

/** Các lớp học phần có sinh viên thuộc lớp chung */
export const sectionIdsOfHomeClass = (homeClassId: string) => {
  const ids = new Set(liveStudents().filter((s) => s.classId === homeClassId).map((s) => s.id));
  return new Set(db.classes.filter((c) => c.studentIds?.some((id) => ids.has(id))).map((c) => c.id));
};

/** Lớp mà giáo viên đứng lớp hoặc có tiết dạy */
export function teacherClassIds(teacherId: string): Set<string> {
  const ids = new Set<string>();
  db.classes.forEach((c) => c.homeroomTeacherId === teacherId && ids.add(c.id));
  db.timetable.forEach((t) => t.teacherId === teacherId && ids.add(t.classId));
  return ids;
}

export function teacherSubjectIds(teacherId: string): Set<string> {
  const t = db.teachers.find((x) => x.id === teacherId);
  return new Set(t?.subjectIds ?? []);
}

const today = () => new Date().toISOString().slice(0, 10);

/** Chọn mục chứa ngày hôm nay; nếu không có: mục sắp tới gần nhất; cuối cùng: mục kết thúc gần nhất */
function pickByDate<T extends { startDate: string; endDate: string }>(items: T[]): T | null {
  const d = today();
  return (
    items.find((x) => x.startDate <= d && d <= x.endDate) ??
    [...items].filter((x) => x.startDate > d).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ??
    [...items].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ??
    null
  );
}

/** Năm học hiện tại — tự xác định theo ngày (không còn chọn thủ công) */
export function currentYear() {
  return pickByDate(db.academicYears);
}

/** Học kỳ hiện tại của năm học hiện tại — tự xác định theo ngày */
export function currentTerm() {
  const y = currentYear();
  return y ? pickByDate(y.terms) : null;
}
