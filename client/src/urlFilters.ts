import type { AcademicYear, ClassRoom, HomeClass, Subject, TeacherOption, Term } from '@sm/shared';

/**
 * Giá trị bộ lọc trên URL dạng dễ đọc thay cho ID:
 *   lớp → tên lớp (DHCNTT21A) · môn → mã môn (INT2301) · GV → mã GV (GV001)
 *   năm học → 2026-2027 · học kỳ → hoc-ky-i-2026-2027 · chữ có dấu → slug không dấu
 * API vẫn nhận ID — các hàm dưới đây chuyển qua lại giữa hai dạng.
 */

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/* ---------- Năm học: "2026 - 2027" ↔ "2026-2027" ---------- */
export const yearParam = (y: Pick<AcademicYear, 'name'>) => y.name.replace(/\s+/g, '');
export const yearToParam = (years: AcademicYear[], id: string) => {
  const y = years.find((x) => x.id === id);
  return y ? yearParam(y) : '';
};
export const yearFromParam = (years: AcademicYear[], v: string | null) => (v ? years.find((y) => same(yearParam(y), v))?.id ?? '' : '');

/* ---------- Học kỳ: "Học kỳ I" (2026 - 2027) ↔ "hoc-ky-i-2026-2027" ---------- */
type TermWithYear = Term & { yearName: string };
export const termParam = (t: TermWithYear) => `${slugify(t.name)}-${t.yearName.replace(/\s+/g, '')}`;
export const termToParam = (terms: TermWithYear[], id: string) => {
  const t = terms.find((x) => x.id === id);
  return t ? termParam(t) : '';
};
export const termFromParam = (terms: TermWithYear[], v: string | null) => (v ? terms.find((t) => same(termParam(t), v))?.id ?? '' : '');

/* ---------- Lớp học phần: slug tên lớp (vd "Lập trình Java-A" → lap-trinh-java-a) ---------- */
export const classToParam = (classes: ClassRoom[], id: string) => {
  const c = classes.find((x) => x.id === id);
  return c ? slugify(c.name) : '';
};
export const classFromParam = (classes: ClassRoom[], v: string | null, yearId?: string) => {
  if (!v) return '';
  const matches = classes.filter((c) => slugify(c.name) === slugify(v));
  return (matches.find((c) => !yearId || c.academicYearId === yearId) ?? matches[0])?.id ?? '';
};

/* ---------- Lớp học chung: mã lớp (DHCNTT21A) ---------- */
export const homeClassToParam = (classes: HomeClass[], id: string) => classes.find((c) => c.id === id)?.code ?? '';
export const homeClassFromParam = (classes: HomeClass[], v: string | null) => (v ? classes.find((c) => same(c.code, v))?.id ?? '' : '');

/* ---------- Môn học: mã môn ---------- */
export const subjectToParam = (subjects: Subject[], id: string) => subjects.find((s) => s.id === id)?.code ?? '';
export const subjectFromParam = (subjects: Subject[], v: string | null) => (v ? subjects.find((s) => same(s.code, v))?.id ?? '' : '');

/* ---------- Giáo viên: mã GV ---------- */
export const teacherToParam = (teachers: TeacherOption[], id: string) => teachers.find((t) => t.id === id)?.code ?? '';
export const teacherFromParam = (teachers: TeacherOption[], v: string | null) => (v ? teachers.find((t) => same(t.code, v))?.id ?? '' : '');

/** Cập nhật URLSearchParams: giá trị rỗng/null thì xóa param */
export function patchParams(params: URLSearchParams, patch: Record<string, string | number | null | undefined>) {
  const next = new URLSearchParams(params);
  Object.entries(patch).forEach(([k, v]) => (v === null || v === undefined || v === '' ? next.delete(k) : next.set(k, String(v))));
  return next;
}

/* ---------- Bộ chuyển đổi dùng cho các trang danh sách ---------- */

/** Chuyển giá trị bộ lọc (ID / chuỗi gốc) ↔ giá trị trên URL */
export interface ParamCodec {
  /** Tên param trên URL (vd: class, subject, year) */
  param: string;
  toUrl: (value: string) => string;
  fromUrl: (urlValue: string | null) => string;
}

/** Danh sách chuỗi tiếng Việt cố định (khoa, học vị…) → slug không dấu */
export const listCodec = (param: string, list: readonly string[]): ParamCodec => ({
  param,
  toUrl: (v) => slugify(v),
  fromUrl: (v) => (v ? list.find((x) => slugify(x) === v.toLowerCase()) ?? '' : ''),
});

/** Đọc giá trị bộ lọc từ URL (đã giải mã về ID / chuỗi gốc) */
export function readFilters<K extends string>(params: URLSearchParams, keys: readonly K[], codecs: Partial<Record<K, ParamCodec>>) {
  return Object.fromEntries(
    keys.map((k) => {
      const c = codecs[k];
      return [k, c ? c.fromUrl(params.get(c.param)) : params.get(k) ?? ''];
    }),
  ) as Record<K, string>;
}

/** Đổi patch theo key bộ lọc (giá trị ID) sang patch theo param URL (giá trị dễ đọc) */
export function encodePatch<K extends string>(patch: Record<string, string | number | null>, codecs: Partial<Record<K, ParamCodec>>) {
  const out: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(patch)) {
    const c = codecs[k as K];
    if (!c) out[k] = v;
    else out[c.param] = v === null || v === '' ? null : c.toUrl(String(v)) || null;
  }
  return out;
}

/** URL có param nhưng chưa giải mã được (dữ liệu tra cứu chưa tải xong) */
export const hasUnresolved = <K extends string>(params: URLSearchParams, filters: Record<K, string>, codecs: Partial<Record<K, ParamCodec>>) =>
  (Object.entries(codecs) as [K, ParamCodec][]).some(([k, c]) => !!params.get(c.param) && !filters[k]);
