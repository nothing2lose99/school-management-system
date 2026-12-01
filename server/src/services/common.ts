/** Helper dùng chung cho các service */

export const nowIso = () => new Date().toISOString();
/** Ngày hôm nay theo giờ địa phương (yyyy-mm-dd) — khớp với ngày hiển thị trên client */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const lower = (s?: string | null) => (s ?? '').trim().toLowerCase();

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

/** So sánh dùng cho sắp xếp (số / chuỗi tiếng Việt) */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''), 'vi', { numeric: true });
}

/** Cắt trang */
export function paginate<T>(rows: T[], pageRaw?: string, pageSizeRaw?: string) {
  const pageSize = Math.min(100, Math.max(1, Number(pageSizeRaw) || 10));
  const maxPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(maxPage, Math.max(1, Number(pageRaw) || 1));
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
}
