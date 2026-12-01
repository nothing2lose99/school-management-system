import ExcelJS from 'exceljs';
import {
  GENDER_LABELS,
  STUDENT_STATUS_LABELS,
  emptyStudentInput,
  type StudentInput,
  type StudentListItem,
  type StudentStatus,
} from '@sm/shared';
import { db, logActivity } from '../db';
import { currentYear } from '../scope';
import { ServiceError } from '../errors';
import { createStudent, nextStudentCode } from './studentService';
import { norm, parseDate, readSheet, styleHeader, toVnDate, type ImportResult } from './excelUtils';

export type { ImportResult };

/* ================================================================== */
/* Định nghĩa cột                                                      */
/* ================================================================== */

interface ColumnDef {
  key: string;
  header: string;
  width: number;
}

const EXPORT_COLUMNS: (ColumnDef & { value: (s: StudentListItem, i: number) => string | number })[] = [
  { key: 'stt', header: 'STT', width: 6, value: (_s, i) => i + 1 },
  { key: 'code', header: 'Mã SV', width: 12, value: (s) => s.code },
  { key: 'fullName', header: 'Họ và tên', width: 26, value: (s) => s.fullName },
  { key: 'gender', header: 'Giới tính', width: 10, value: (s) => GENDER_LABELS[s.gender] },
  { key: 'dateOfBirth', header: 'Ngày sinh', width: 12, value: (s) => toVnDate(s.dateOfBirth) },
  { key: 'email', header: 'Email', width: 34, value: (s) => s.email },
  { key: 'phone', header: 'Số điện thoại', width: 14, value: (s) => s.phone },
  { key: 'address', header: 'Địa chỉ', width: 40, value: (s) => s.address },
  { key: 'academicYear', header: 'Năm học', width: 13, value: (s) => s.academicYearName },
  { key: 'className', header: 'Lớp', width: 13, value: (s) => s.className },
  { key: 'enrollmentDate', header: 'Ngày nhập học', width: 14, value: (s) => toVnDate(s.enrollmentDate) },
  { key: 'status', header: 'Trạng thái', width: 14, value: (s) => STUDENT_STATUS_LABELS[s.status] },
  { key: 'username', header: 'Tên đăng nhập', width: 16, value: (s) => s.username },
  { key: 'gName', header: 'Phụ huynh - Họ tên', width: 24, value: (s) => s.guardian.fullName },
  { key: 'gRel', header: 'Phụ huynh - Quan hệ', width: 14, value: (s) => s.guardian.relationship },
  { key: 'gPhone', header: 'Phụ huynh - SĐT', width: 14, value: (s) => s.guardian.phone },
  { key: 'gEmail', header: 'Phụ huynh - Email', width: 28, value: (s) => s.guardian.email },
];

/** Cột của file mẫu import. Dòng tiêu đề được nhận diện theo tên cột, không theo vị trí. */
const IMPORT_COLUMNS: (ColumnDef & { note: string; sample: string })[] = [
  { key: 'code', header: 'Mã SV', width: 12, note: 'Để trống để hệ thống tự sinh', sample: '' },
  { key: 'fullName', header: 'Họ và tên *', width: 24, note: 'Bắt buộc', sample: 'Nguyễn Văn An' },
  { key: 'dateOfBirth', header: 'Ngày sinh *', width: 13, note: 'dd/mm/yyyy', sample: '15/03/2010' },
  { key: 'gender', header: 'Giới tính *', width: 11, note: 'Nam / Nữ', sample: 'Nam' },
  { key: 'email', header: 'Email', width: 30, note: 'Dùng làm email đăng nhập (unique)', sample: 'nguyenvanan@student.school.edu.vn' },
  { key: 'phone', header: 'Số điện thoại', width: 14, note: '', sample: '0912345678' },
  { key: 'address', header: 'Địa chỉ', width: 34, note: '', sample: '12 Lê Lợi, Quận 1, TP. Hồ Chí Minh' },
  { key: 'academicYear', header: 'Năm học *', width: 13, note: 'Tên năm học, vd: 2026 - 2027', sample: '' },
  { key: 'className', header: 'Lớp', width: 13, note: 'Mã lớp học chung (vd: DHCNTT21A); để trống nếu chưa phân lớp', sample: '' },
  { key: 'enrollmentDate', header: 'Ngày nhập học', width: 14, note: 'dd/mm/yyyy', sample: '' },
  { key: 'status', header: 'Trạng thái', width: 13, note: 'Đang học / Bảo lưu / Thôi học / Đã tốt nghiệp', sample: 'Đang học' },
  { key: 'username', header: 'Tên đăng nhập', width: 16, note: 'Để trống = mã SV viết thường', sample: '' },
  { key: 'password', header: 'Mật khẩu khởi tạo', width: 18, note: 'Để trống = Sv@ddmmyyyy (theo ngày sinh)', sample: '' },
  { key: 'gName', header: 'Phụ huynh - Họ tên', width: 22, note: '', sample: 'Nguyễn Văn Bình' },
  { key: 'gRel', header: 'Phụ huynh - Quan hệ', width: 14, note: 'Bố / Mẹ / Người giám hộ…', sample: 'Bố' },
  { key: 'gPhone', header: 'Phụ huynh - SĐT', width: 14, note: '', sample: '0987654321' },
  { key: 'gEmail', header: 'Phụ huynh - Email', width: 26, note: '', sample: '' },
];

/* ================================================================== */
/* Export                                                              */
/* ================================================================== */

export async function exportStudentsXlsx(items: StudentListItem[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'School Management';
  const ws = wb.addWorksheet('Sinh viên', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = EXPORT_COLUMNS.map((c) => ({ key: c.key, header: c.header, width: c.width }));
  styleHeader(ws.getRow(1));
  items.forEach((s, i) => ws.addRow(Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, c.value(s, i)]))));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPORT_COLUMNS.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function importTemplateXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sinh viên', { views: [{ state: 'frozen', ySplit: 1 }] });
  const year = currentYear();
  ws.columns = IMPORT_COLUMNS.map((c) => ({ key: c.key, header: c.header, width: c.width }));
  styleHeader(ws.getRow(1));
  IMPORT_COLUMNS.forEach((c, i) => {
    if (c.note) ws.getRow(1).getCell(i + 1).note = c.note;
  });
  ws.addRow(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.key === 'academicYear' ? year?.name ?? '' : c.sample])));

  // Sheet hướng dẫn
  const guide = wb.addWorksheet('Hướng dẫn');
  guide.columns = [
    { header: 'Cột', key: 'col', width: 24 },
    { header: 'Ghi chú', key: 'note', width: 70 },
  ];
  styleHeader(guide.getRow(1));
  IMPORT_COLUMNS.forEach((c) => guide.addRow({ col: c.header, note: c.note || '—' }));
  guide.addRow({});
  guide.addRow({ col: 'Năm học hiện có', note: db.academicYears.map((y) => y.name).join(', ') });
  guide.addRow({ col: 'Lớp học chung hiện có', note: db.homeClasses.map((c) => c.code).join(', ') });
  guide.addRow({ col: 'Lưu ý', note: 'Mỗi dòng là một sinh viên. Tối đa 1000 dòng / lần. Sinh viên phải đổi mật khẩu khi đăng nhập lần đầu.' });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ================================================================== */
/* Import                                                              */
/* ================================================================== */

const FIELD_LABELS: Record<string, string> = {
  code: 'Mã SV',
  fullName: 'Họ và tên',
  dateOfBirth: 'Ngày sinh',
  gender: 'Giới tính',
  email: 'Email',
  phone: 'Số điện thoại',
  academicYearId: 'Năm học',
  classId: 'Lớp',
  enrollmentDate: 'Ngày nhập học',
  status: 'Trạng thái',
  'account.username': 'Tên đăng nhập',
  'account.password': 'Mật khẩu',
  'guardian.fullName': 'Phụ huynh - Họ tên',
  'guardian.phone': 'Phụ huynh - SĐT',
  'guardian.email': 'Phụ huynh - Email',
};

export async function importStudentsXlsx(buffer: Buffer, actor: string): Promise<ImportResult> {
  const rows = await readSheet(buffer, IMPORT_COLUMNS, ['fullName', 'dateOfBirth', 'gender', 'academicYear']);

  const result: ImportResult = { total: rows.length, created: 0, failed: [] };

  for (const { rowNo, data } of rows) {
    const text = (k: string) => String(data[k] ?? '').trim();
    const errors: string[] = [];

    const year = db.academicYears.find((y) => norm(y.name) === norm(text('academicYear')));
    if (text('academicYear') && !year) errors.push(`Năm học "${text('academicYear')}" không tồn tại`);
    const cls = text('className') ? db.homeClasses.find((c) => norm(c.code) === norm(text('className'))) : undefined;
    if (text('className') && !cls) errors.push(`Lớp "${text('className')}" không tồn tại`);

    const genderText = norm(text('gender'));
    const gender = genderText === 'nam' ? 'male' : genderText === 'nu' ? 'female' : '';
    if (text('gender') && !gender) errors.push('Giới tính phải là Nam hoặc Nữ');

    const statusEntry = Object.entries(STUDENT_STATUS_LABELS).find(([, label]) => norm(label) === norm(text('status')));
    if (text('status') && !statusEntry) errors.push(`Trạng thái "${text('status')}" không hợp lệ`);

    const dob = parseDate(data.dateOfBirth);
    const code = text('code').toUpperCase() || nextStudentCode();
    const [y, m, d] = dob.split('-');

    const input: StudentInput = {
      ...emptyStudentInput(),
      code,
      fullName: text('fullName'),
      gender: gender as StudentInput['gender'],
      dateOfBirth: dob,
      email: text('email'),
      phone: text('phone'),
      address: text('address'),
      academicYearId: year?.id ?? '',
      classId: cls?.id ?? '',
      enrollmentDate: parseDate(data.enrollmentDate) || new Date().toISOString().slice(0, 10),
      status: (statusEntry?.[0] as StudentStatus) ?? 'studying',
      guardian: { fullName: text('gName'), relationship: text('gRel'), phone: text('gPhone'), email: text('gEmail') },
      account: {
        username: text('username') || code.toLowerCase(),
        password: text('password') || (d && m && y ? `Sv@${d}${m}${y}` : ''),
        active: true,
      },
    };

    if (errors.length) {
      result.failed.push({ row: rowNo, name: input.fullName, errors });
      continue;
    }
    try {
      createStudent(input, actor);
      result.created++;
    } catch (e) {
      if (e instanceof ServiceError) {
        const msgs = e.fieldErrors ? Object.entries(e.fieldErrors).map(([f, msg]) => `${FIELD_LABELS[f] ?? f}: ${msg}`) : [e.message];
        result.failed.push({ row: rowNo, name: input.fullName, errors: msgs });
      } else throw e;
    }
  }

  logActivity(actor, 'import sinh viên', `${result.created}/${result.total} dòng thành công`);
  return result;
}
