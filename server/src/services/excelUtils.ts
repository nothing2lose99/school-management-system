import ExcelJS from 'exceljs';
import { badRequest } from '../errors';

/** Helper Excel dùng chung cho import / export các module */

export const MAX_IMPORT_ROWS = 1000;

export interface ImportResult {
  total: number;
  created: number;
  failed: { row: number; name: string; errors: string[] }[];
}

export function toVnDate(iso: string) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Chấp nhận Date (exceljs, UTC), dd/mm/yyyy, yyyy-mm-dd */
export function parseDate(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  const s = String(v ?? '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
  return s; // để validation báo lỗi định dạng
}

const richText = (t: unknown) =>
  t && typeof t === 'object' && 'richText' in t ? (t as { richText: { text: string }[] }).richText.map((r) => r.text).join('') : String(t ?? '');

/** Lấy giá trị từ ô (hỗ trợ rich text, hyperlink, công thức) */
export function cellValue(cell: ExcelJS.Cell): unknown {
  const v = cell.value as unknown;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    const o = v as { text?: unknown; richText?: { text: string }[]; result?: unknown };
    if (o.richText) return o.richText.map((r) => r.text).join('');
    if (o.result !== undefined) return o.result;
    if (o.text !== undefined) return typeof o.text === 'object' ? richText(o.text) : o.text;
  }
  return v;
}

/** Chuẩn hóa để so khớp tên (bỏ dấu, bỏ ký tự đặc biệt) */
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();

export function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.alignment = { vertical: 'middle', wrapText: true };
  row.height = 28;
  row.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B5BDB' } };
    c.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
  });
}

export const xlsxBuffer = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer());

/** Tạo sheet có header được style, cố định dòng đầu */
export function addSheet(wb: ExcelJS.Workbook, name: string, columns: { key: string; header: string; width: number }[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ key: c.key, header: c.header, width: c.width }));
  styleHeader(ws.getRow(1));
  return ws;
}

/** Đọc sheet đầu tiên: nhận diện cột theo tiêu đề, trả về các dòng có dữ liệu */
export async function readSheet(buffer: Buffer, columns: { key: string; header: string }[], requiredKeys: string[]) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw badRequest('File không đúng định dạng Excel (.xlsx)');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw badRequest('File không có dữ liệu');

  const headerMap = new Map<number, string>();
  ws.getRow(1).eachCell((cell, col) => {
    const h = norm(String(cellValue(cell) ?? ''));
    const def = columns.find((c) => norm(c.header) === h || norm(c.header.replace('*', '')) === h);
    if (def) headerMap.set(col, def.key);
  });
  const missing = requiredKeys.filter((k) => ![...headerMap.values()].includes(k));
  if (missing.length) {
    const names = missing.map((k) => columns.find((c) => c.key === k)?.header ?? k).join(', ');
    throw badRequest(`File thiếu cột bắt buộc: ${names}. Vui lòng dùng file mẫu.`);
  }

  const rows: { rowNo: number; data: Record<string, unknown> }[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNo) => {
    if (rowNo === 1) return;
    const data: Record<string, unknown> = {};
    headerMap.forEach((key, col) => (data[key] = cellValue(row.getCell(col))));
    if (Object.values(data).some((v) => String(v ?? '').trim() !== '')) rows.push({ rowNo, data });
  });
  if (!rows.length) throw badRequest('File không có dòng dữ liệu nào');
  if (rows.length > MAX_IMPORT_ROWS) throw badRequest(`Tối đa ${MAX_IMPORT_ROWS} dòng mỗi lần import`);
  return rows;
}
