import type { ClassRoom, StudentListItem } from '@sm/shared';
import { db, logActivity } from '../db';
import { badRequest, conflict, notFound } from '../errors';
import { sectionMembers } from '../scope';
import { toListItem } from './studentService';
import { findStudentClash } from './timetableService';

/**
 * Sinh viên của lớp học phần: thêm / xóa trực tiếp từng sinh viên
 * (thay cho việc chọn lớp học chung tham gia).
 */

function findSection(id: string): ClassRoom {
  const c = db.classes.find((x) => x.id === id);
  if (!c) throw notFound('Không tìm thấy lớp học phần');
  c.studentIds ??= [];
  return c;
}

const idsOf = (body: unknown): string[] => {
  const raw = (body as { studentIds?: unknown } | undefined)?.studentIds;
  if (!Array.isArray(raw) || raw.some((x) => typeof x !== 'string')) throw badRequest('Danh sách sinh viên không hợp lệ');
  const ids = [...new Set(raw as string[])];
  if (!ids.length) throw badRequest('Chưa chọn sinh viên nào');
  return ids;
};

const describe = (names: string[]) => (names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} và ${names.length - 3} sinh viên khác`);

/** Danh sách sinh viên của lớp (mọi trạng thái), sắp theo mã sinh viên */
export function listMembers(sectionId: string): StudentListItem[] {
  findSection(sectionId);
  return sectionMembers(sectionId)
    .map(toListItem)
    .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
}

/** Thêm sinh viên vào lớp học phần */
export function addMembers(sectionId: string, body: unknown, actor: string): { added: number } {
  const section = findSection(sectionId);
  const ids = idsOf(body).filter((id) => !section.studentIds.includes(id));
  if (!ids.length) throw badRequest('Các sinh viên đã chọn đều đã có trong lớp');

  const students = ids.map((id) => {
    const s = db.students.find((x) => x.id === id && !x.deletedAt);
    if (!s) throw notFound('Sinh viên không tồn tại hoặc đã bị xóa');
    if (s.status !== 'studying') throw badRequest(`${s.fullName} (${s.code}) không ở trạng thái đang học`);
    return s;
  });

  // Không học 2 lớp học phần cùng môn trong cùng học kỳ
  if (section.subjectId && section.termId) {
    for (const s of students) {
      const other = db.classes.find(
        (c) => c.id !== section.id && c.subjectId === section.subjectId && c.termId === section.termId && c.studentIds?.includes(s.id),
      );
      if (other) throw conflict(`${s.fullName} (${s.code}) đã học lớp ${other.name} cùng môn trong học kỳ này`);
    }
  }

  // Không trùng lịch với các lớp học phần khác của sinh viên
  const clash = findStudentClash(section, db.timetable.filter((t) => t.classId === section.id), ids);
  if (clash) throw conflict(clash);

  section.studentIds.push(...ids);
  logActivity(actor, 'thêm sinh viên vào lớp', `${section.name}: ${describe(students.map((s) => `${s.fullName} (${s.code})`))}`);
  return { added: ids.length };
}

/** Xóa sinh viên khỏi lớp học phần (giữ nguyên điểm danh / điểm số đã có) */
export function removeMembers(sectionId: string, body: unknown, actor: string): { removed: number } {
  const section = findSection(sectionId);
  const ids = new Set(idsOf(body).filter((id) => section.studentIds.includes(id)));
  if (!ids.size) throw badRequest('Sinh viên đã chọn không có trong lớp');
  section.studentIds = section.studentIds.filter((id) => !ids.has(id));
  const names = db.students.filter((s) => ids.has(s.id)).map((s) => `${s.fullName} (${s.code})`);
  logActivity(actor, 'xóa sinh viên khỏi lớp', `${section.name}: ${describe(names)}`);
  return { removed: ids.size };
}
