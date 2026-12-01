import {
  GRADE_TYPES,
  PASS_SCORE,
  academicRank,
  classStatus,
  convertScore,
  weightedAverage,
  type ClassRoom,
  type GpaSummary,
  type GradeType,
  type StudentTranscript,
  type TranscriptCourse,
  type TranscriptTerm,
} from '@sm/shared';
import { db } from '../db';
import { notFound } from '../errors';
import { sectionIdsOfStudent } from '../scope';
import { todayIso } from './common';

/**
 * Kết quả học tập của sinh viên: chỉ các lớp học phần sinh viên đã / đang học, nhóm theo học kỳ.
 * Quy tắc tính điểm: xem @sm/shared/transcript.
 */

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

function toCourse(cls: ClassRoom, studentId: string, today: string): TranscriptCourse {
  const subject = db.subjects.find((s) => s.id === cls.subjectId);
  const grades = db.grades.filter((g) => g.studentId === studentId && g.classId === cls.id);
  const scores: Partial<Record<GradeType, number>> = {};
  for (const t of GRADE_TYPES) {
    const g = grades.find((x) => x.type === t);
    if (g) scores[t] = g.score;
  }
  const avg = weightedAverage(grades);
  const hasFinal = scores.final !== undefined;
  const score10 = hasFinal && avg !== null ? round(avg, 1) : null;
  const conv = score10 !== null ? convertScore(score10) : null;
  const status = classStatus(cls, today);
  return {
    classId: cls.id,
    className: cls.name,
    subjectId: cls.subjectId ?? '',
    subjectCode: subject?.code ?? '',
    subjectName: subject?.name ?? '',
    credits: subject?.credits ?? 0,
    teacherName: db.teachers.find((t) => t.id === cls.homeroomTeacherId)?.fullName ?? '',
    startDate: cls.startDate,
    endDate: cls.endDate,
    classStatus: status,
    scores,
    score10,
    score4: conv?.gpa ?? null,
    letter: conv?.letter ?? null,
    provisional: !hasFinal && avg !== null ? round(avg, 1) : null,
    result: score10 !== null ? (score10 >= PASS_SCORE ? 'passed' : 'failed') : status === 'ended' ? 'missing-final' : 'studying',
  };
}

/** Điểm TB theo tín chỉ của các học phần đã có điểm */
function summarize(courses: TranscriptCourse[]): GpaSummary {
  const graded = courses.filter((c) => c.score10 !== null && c.credits > 0);
  const registered = graded.reduce((s, c) => s + c.credits, 0);
  const earned = graded.filter((c) => c.result === 'passed').reduce((s, c) => s + c.credits, 0);
  if (!registered) return { registeredCredits: 0, earnedCredits: 0, gpa10: null, gpa4: null };
  return {
    registeredCredits: registered,
    earnedCredits: earned,
    gpa10: round(graded.reduce((s, c) => s + c.score10! * c.credits, 0) / registered, 2),
    gpa4: round(graded.reduce((s, c) => s + c.score4! * c.credits, 0) / registered, 2),
  };
}

export function studentTranscript(studentId: string): StudentTranscript {
  if (!db.students.some((s) => s.id === studentId && !s.deletedAt)) throw notFound('Không tìm thấy sinh viên');
  const today = todayIso();
  const ids = sectionIdsOfStudent(studentId);
  const sections = db.classes.filter((c) => ids.has(c.id) && c.termId);

  const allTerms = db.academicYears.flatMap((y) => y.terms.map((t) => ({ ...t, yearName: y.name })));
  const terms = allTerms
    .filter((t) => sections.some((c) => c.termId === t.id))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const history: TranscriptCourse[] = [];
  const result: TranscriptTerm[] = terms.map((t) => {
    const courses = sections
      .filter((c) => c.termId === t.id)
      .map((c) => toCourse(c, studentId, today))
      .sort((a, b) => a.subjectCode.localeCompare(b.subjectCode) || a.className.localeCompare(b.className));
    history.push(...courses);
    return {
      termId: t.id,
      termName: t.name,
      yearName: t.yearName,
      startDate: t.startDate,
      endDate: t.endDate,
      courses,
      totalCredits: courses.reduce((s, c) => s + c.credits, 0),
      term: summarize(courses),
      cumulative: summarize(history),
    };
  });

  const cumulative = summarize(history);
  return {
    studentId,
    terms: result,
    cumulative: { ...cumulative, rank: cumulative.gpa4 !== null ? academicRank(cumulative.gpa4) : null },
  };
}
