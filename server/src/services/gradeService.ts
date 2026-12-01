import { GRADE_TYPES, type GradeType } from '@sm/shared';
import { db, logActivity, newId } from '../db';
import { badRequest, notFound } from '../errors';
import { classStudents } from '../scope';

/**
 * Business logic Điểm số: nhập điểm theo lớp học phần.
 * Môn học + học kỳ lấy từ lớp học phần → không chọn môn riêng, không thể nhập nhầm môn.
 */

/** Điểm hợp lệ: 0 – 10, tối đa 2 chữ số thập phân */
const parseScore = (v: unknown): number | null | 'invalid' => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10 || Math.abs(Math.round(n * 100) - n * 100) > 1e-6) return 'invalid';
  return Math.round(n * 100) / 100;
};

/** Lưu bảng điểm của lớp học phần (upsert theo sinh viên + lớp + loại điểm; điểm trống = xóa) */
export function saveClassGrades(body: unknown, actor: string) {
  const { classId, entries } = (body ?? {}) as { classId?: unknown; entries?: unknown };
  if (typeof classId !== 'string' || !classId) throw badRequest('Vui lòng chọn lớp học phần');
  const cls = db.classes.find((c) => c.id === classId);
  if (!cls) throw notFound('Lớp học phần không tồn tại');
  if (!cls.subjectId || !db.subjects.some((s) => s.id === cls.subjectId)) throw badRequest(`Lớp ${cls.name} chưa có môn học`);
  if (!cls.termId) throw badRequest(`Lớp ${cls.name} chưa có học kỳ`);
  if (!Array.isArray(entries) || !entries.length) throw badRequest('Bảng điểm trống');

  // Kiểm tra toàn bộ trước khi ghi
  const members = new Map(classStudents(cls.id).map((s) => [s.id, s]));
  const clean = (entries as { studentId?: unknown; type?: unknown; score?: unknown }[]).map((e) => {
    const st = typeof e.studentId === 'string' ? members.get(e.studentId) : undefined;
    if (!st) throw badRequest('Có sinh viên không thuộc lớp học phần này (hoặc không còn đang học)');
    if (!(GRADE_TYPES as readonly unknown[]).includes(e.type)) throw badRequest('Loại điểm không hợp lệ');
    const score = parseScore(e.score);
    if (score === 'invalid') throw badRequest(`Điểm của ${st.fullName} (${st.code}) phải từ 0 đến 10, tối đa 2 chữ số thập phân`);
    return { studentId: st.id, type: e.type as GradeType, score };
  });

  let changed = 0;
  for (const e of clean) {
    const idx = db.grades.findIndex((g) => g.studentId === e.studentId && g.classId === cls.id && g.type === e.type);
    if (e.score === null) {
      if (idx >= 0) {
        db.grades.splice(idx, 1);
        changed++;
      }
      continue;
    }
    if (idx >= 0) {
      if (db.grades[idx].score !== e.score) changed++;
      Object.assign(db.grades[idx], { score: e.score, subjectId: cls.subjectId, termId: cls.termId });
    } else {
      db.grades.push({ id: newId(), studentId: e.studentId, classId: cls.id, subjectId: cls.subjectId, termId: cls.termId, type: e.type, score: e.score });
      changed++;
    }
  }
  const subject = db.subjects.find((s) => s.id === cls.subjectId)?.name ?? '';
  logActivity(actor, 'cập nhật điểm', `lớp ${cls.name} (${subject}) · ${changed} điểm thay đổi`);
  return { saved: clean.length, changed };
}
