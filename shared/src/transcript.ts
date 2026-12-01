import { GRADE_WEIGHTS, type ClassStatus, type GradeType, type ID } from './types';

/**
 * Kết quả học tập theo hệ tín chỉ.
 *  - Điểm học phần (hệ 10) = trung bình có hệ số các cột điểm, làm tròn 1 chữ số; chỉ tính khi đã có điểm Cuối kỳ
 *  - Quy đổi điểm chữ / hệ 4 theo thang dưới đây; đạt khi điểm học phần ≥ PASS_SCORE (điểm D)
 *  - Điểm TB học kỳ / tích lũy = trung bình theo số tín chỉ của các học phần đã có điểm
 */

/** Trung bình có hệ số của các cột điểm (làm tròn 2 chữ số) */
export function weightedAverage(scores: { type: GradeType; score: number }[]): number | null {
  if (!scores.length) return null;
  let sum = 0;
  let w = 0;
  for (const s of scores) {
    sum += s.score * GRADE_WEIGHTS[s.type];
    w += GRADE_WEIGHTS[s.type];
  }
  return Math.round((sum / w) * 100) / 100;
}

export const PASS_SCORE = 4;

/** Thang quy đổi (từ cao xuống thấp): điểm hệ 10 tối thiểu → điểm chữ, hệ 4 */
export const GRADE_SCALE = [
  { min: 8.5, letter: 'A', gpa: 4 },
  { min: 8.0, letter: 'B+', gpa: 3.5 },
  { min: 7.0, letter: 'B', gpa: 3 },
  { min: 6.5, letter: 'C+', gpa: 2.5 },
  { min: 5.5, letter: 'C', gpa: 2 },
  { min: 5.0, letter: 'D+', gpa: 1.5 },
  { min: 4.0, letter: 'D', gpa: 1 },
  { min: 0, letter: 'F', gpa: 0 },
] as const;

export const convertScore = (score10: number) => GRADE_SCALE.find((s) => score10 >= s.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1];

/** Xếp loại học lực theo điểm TB tích lũy hệ 4 */
export const ACADEMIC_RANKS = [
  { min: 3.6, label: 'Xuất sắc' },
  { min: 3.2, label: 'Giỏi' },
  { min: 2.5, label: 'Khá' },
  { min: 2.0, label: 'Trung bình' },
  { min: 1.0, label: 'Yếu' },
  { min: 0, label: 'Kém' },
] as const;
export const academicRank = (gpa4: number) => (ACADEMIC_RANKS.find((r) => gpa4 >= r.min) ?? ACADEMIC_RANKS[ACADEMIC_RANKS.length - 1]).label;

/** Trạng thái học phần trong bảng điểm */
export type CourseResult = 'passed' | 'failed' | 'studying' | 'missing-final';
export const COURSE_RESULT_LABELS: Record<CourseResult, string> = {
  passed: 'Đạt',
  failed: 'Không đạt',
  studying: 'Đang học',
  'missing-final': 'Chưa có điểm cuối kỳ',
};

export interface TranscriptCourse {
  classId: ID;
  className: string;
  subjectId: ID;
  subjectCode: string;
  subjectName: string;
  credits: number;
  teacherName: string;
  startDate: string;
  endDate: string;
  classStatus: ClassStatus | null;
  /** Điểm thành phần đã có */
  scores: Partial<Record<GradeType, number>>;
  /** Điểm học phần hệ 10 (1 chữ số) — null khi chưa có điểm cuối kỳ */
  score10: number | null;
  score4: number | null;
  letter: string | null;
  /** Trung bình tạm tính từ các cột đã có (khi chưa có điểm cuối kỳ) */
  provisional: number | null;
  result: CourseResult;
}

export interface GpaSummary {
  /** Tín chỉ đã đăng ký của các học phần đã có điểm */
  registeredCredits: number;
  /** Tín chỉ đạt (tích lũy) */
  earnedCredits: number;
  gpa10: number | null;
  gpa4: number | null;
}

export interface TranscriptTerm {
  termId: ID;
  termName: string;
  yearName: string;
  startDate: string;
  endDate: string;
  courses: TranscriptCourse[];
  /** Tổng tín chỉ các học phần trong học kỳ (kể cả đang học) */
  totalCredits: number;
  term: GpaSummary;
  /** Tích lũy tính đến hết học kỳ này */
  cumulative: GpaSummary;
}

export interface StudentTranscript {
  studentId: ID;
  terms: TranscriptTerm[];
  cumulative: GpaSummary & { rank: string | null };
}
