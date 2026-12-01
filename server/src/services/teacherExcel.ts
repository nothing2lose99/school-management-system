import ExcelJS from 'exceljs';
import {
  DEGREES,
  DEPARTMENTS,
  GENDER_LABELS,
  POSITIONS,
  TEACHER_STATUS_LABELS,
  emptyTeacherInput,
  type TeacherInput,
  type TeacherListItem,
  type TeacherStatus,
} from '@sm/shared';
import { db, logActivity } from '../db';
import { ServiceError } from '../errors';
import { createTeacher, nextTeacherCode } from './teacherService';
import { addSheet, norm, parseDate, readSheet, toVnDate, xlsxBuffer, type ImportResult } from './excelUtils';

interface ColumnDef {
  key: string;
  header: string;
  width: number;
}

const EXPORT_COLUMNS: (ColumnDef & { value: (t: TeacherListItem, i: number) => string | number })[] = [
  { key: 'stt', header: 'STT', width: 6, value: (_t, i) => i + 1 },
  { key: 'code', header: 'Mã GV', width: 10, value: (t) => t.code },
  { key: 'fullName', header: 'Họ và tên', width: 26, value: (t) => t.fullName },
  { key: 'gender', header: 'Giới tính', width: 10, value: (t) => GENDER_LABELS[t.gender] },
  { key: 'dateOfBirth', header: 'Ngày sinh', width: 12, value: (t) => toVnDate(t.dateOfBirth) },
  { key: 'email', header: 'Email', width: 30, value: (t) => t.email },
  { key: 'phone', header: 'Số điện thoại', width: 14, value: (t) => t.phone },
  { key: 'address', header: 'Địa chỉ', width: 38, value: (t) => t.address },
  { key: 'department', header: 'Khoa / Bộ môn', width: 26, value: (t) => t.department },
  { key: 'position', header: 'Chức vụ', width: 18, value: (t) => t.position },
  { key: 'degree', header: 'Học vị', width: 12, value: (t) => t.degree },
  { key: 'specialization', header: 'Chuyên ngành', width: 22, value: (t) => t.specialization },
  { key: 'subjects', header: 'Môn giảng dạy', width: 24, value: (t) => t.subjectNames.join(', ') },
  { key: 'homeroom', header: 'Lớp đứng lớp', width: 16, value: (t) => t.homeroomClasses.map((c) => c.name).join(', ') },
  { key: 'periods', header: 'Số tiết/tuần', width: 12, value: (t) => t.periodsPerWeek },
  { key: 'startDate', header: 'Ngày vào làm', width: 13, value: (t) => toVnDate(t.startDate) },
  { key: 'status', header: 'Trạng thái', width: 15, value: (t) => TEACHER_STATUS_LABELS[t.status] },
  { key: 'username', header: 'Tên đăng nhập', width: 15, value: (t) => t.username },
];

const IMPORT_COLUMNS: (ColumnDef & { note: string; sample: string })[] = [
  { key: 'code', header: 'Mã GV', width: 10, note: 'Để trống để hệ thống tự sinh', sample: '' },
  { key: 'fullName', header: 'Họ và tên *', width: 24, note: 'Bắt buộc', sample: 'Trần Thị Bích' },
  { key: 'dateOfBirth', header: 'Ngày sinh *', width: 13, note: 'dd/mm/yyyy', sample: '20/10/1985' },
  { key: 'gender', header: 'Giới tính *', width: 11, note: 'Nam / Nữ', sample: 'Nữ' },
  { key: 'email', header: 'Email *', width: 28, note: 'Email công tác, dùng để đăng nhập (unique)', sample: 'tranthibich@school.edu.vn' },
  { key: 'phone', header: 'Số điện thoại', width: 14, note: '', sample: '0912345678' },
  { key: 'address', header: 'Địa chỉ', width: 32, note: '', sample: '' },
  { key: 'department', header: 'Khoa / Bộ môn *', width: 26, note: DEPARTMENTS.join(' / '), sample: DEPARTMENTS[0] },
  { key: 'position', header: 'Chức vụ', width: 18, note: POSITIONS.join(' / '), sample: 'Giảng viên' },
  { key: 'degree', header: 'Học vị', width: 12, note: DEGREES.join(' / '), sample: 'Thạc sĩ' },
  { key: 'specialization', header: 'Chuyên ngành', width: 22, note: '', sample: 'Khoa học máy tính' },
  { key: 'subjects', header: 'Môn giảng dạy', width: 22, note: 'Tên hoặc mã môn, phân cách bằng dấu phẩy', sample: '' },
  { key: 'startDate', header: 'Ngày vào làm', width: 13, note: 'dd/mm/yyyy', sample: '' },
  { key: 'status', header: 'Trạng thái', width: 15, note: Object.values(TEACHER_STATUS_LABELS).join(' / '), sample: 'Đang công tác' },
  { key: 'username', header: 'Tên đăng nhập', width: 15, note: 'Để trống = mã GV viết thường', sample: '' },
  { key: 'password', header: 'Mật khẩu khởi tạo', width: 18, note: 'Để trống = Gv@ddmmyyyy (theo ngày sinh)', sample: '' },
];

export async function exportTeachersXlsx(items: TeacherListItem[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'School Management';
  const ws = addSheet(wb, 'Giáo viên', EXPORT_COLUMNS);
  items.forEach((t, i) => ws.addRow(Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, c.value(t, i)]))));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPORT_COLUMNS.length } };
  return xlsxBuffer(wb);
}

export async function teacherTemplateXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = addSheet(wb, 'Giáo viên', IMPORT_COLUMNS);
  IMPORT_COLUMNS.forEach((c, i) => {
    if (c.note) ws.getRow(1).getCell(i + 1).note = c.note;
  });
  ws.addRow(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.key === 'subjects' ? db.subjects[0]?.name ?? '' : c.sample])));

  const guide = addSheet(wb, 'Hướng dẫn', [
    { key: 'col', header: 'Cột', width: 24 },
    { key: 'note', header: 'Ghi chú', width: 80 },
  ]);
  IMPORT_COLUMNS.forEach((c) => guide.addRow({ col: c.header, note: c.note || '—' }));
  guide.addRow({});
  guide.addRow({ col: 'Môn học hiện có', note: db.subjects.map((s) => `${s.name} (${s.code})`).join(', ') });
  guide.addRow({ col: 'Lưu ý', note: 'Mỗi dòng là một giáo viên. Tối đa 1000 dòng / lần. Giáo viên phải đổi mật khẩu khi đăng nhập lần đầu.' });
  return xlsxBuffer(wb);
}

const FIELD_LABELS: Record<string, string> = {
  code: 'Mã GV',
  fullName: 'Họ và tên',
  dateOfBirth: 'Ngày sinh',
  gender: 'Giới tính',
  email: 'Email',
  phone: 'Số điện thoại',
  department: 'Khoa / Bộ môn',
  position: 'Chức vụ',
  degree: 'Học vị',
  subjectIds: 'Môn giảng dạy',
  startDate: 'Ngày vào làm',
  status: 'Trạng thái',
  'account.username': 'Tên đăng nhập',
  'account.password': 'Mật khẩu',
};

/** Khớp giá trị text với danh sách hợp lệ (không phân biệt dấu / hoa thường) */
const matchOption = (text: string, options: readonly string[]) => options.find((o) => norm(o) === norm(text));

export async function importTeachersXlsx(buffer: Buffer, actor: string): Promise<ImportResult> {
  const rows = await readSheet(buffer, IMPORT_COLUMNS, ['fullName', 'dateOfBirth', 'gender', 'email', 'department']);
  const result: ImportResult = { total: rows.length, created: 0, failed: [] };

  for (const { rowNo, data } of rows) {
    const text = (k: string) => String(data[k] ?? '').trim();
    const errors: string[] = [];

    const genderText = norm(text('gender'));
    const gender = genderText === 'nam' ? 'male' : genderText === 'nu' ? 'female' : '';
    if (text('gender') && !gender) errors.push('Giới tính phải là Nam hoặc Nữ');

    const department = matchOption(text('department'), DEPARTMENTS);
    if (text('department') && !department) errors.push(`Khoa / bộ môn "${text('department')}" không hợp lệ`);
    const position = text('position') ? matchOption(text('position'), POSITIONS) : 'Giảng viên';
    if (!position) errors.push(`Chức vụ "${text('position')}" không hợp lệ`);
    const degree = text('degree') ? matchOption(text('degree'), DEGREES) : '';
    if (degree === undefined) errors.push(`Học vị "${text('degree')}" không hợp lệ`);

    const statusEntry = Object.entries(TEACHER_STATUS_LABELS).find(([, label]) => norm(label) === norm(text('status')));
    if (text('status') && !statusEntry) errors.push(`Trạng thái "${text('status')}" không hợp lệ`);

    const subjectIds: string[] = [];
    for (const name of text('subjects').split(/[,;]/).map((x) => x.trim()).filter(Boolean)) {
      const subj = db.subjects.find((s) => norm(s.name) === norm(name) || norm(s.code) === norm(name));
      if (subj) subjectIds.push(subj.id);
      else errors.push(`Môn "${name}" không tồn tại`);
    }

    const dob = parseDate(data.dateOfBirth);
    const code = text('code').toUpperCase() || nextTeacherCode();
    const [y, m, d] = dob.split('-');

    const input: TeacherInput = {
      ...emptyTeacherInput(),
      code,
      fullName: text('fullName'),
      gender: gender as TeacherInput['gender'],
      dateOfBirth: dob,
      email: text('email'),
      phone: text('phone'),
      address: text('address'),
      department: department ?? '',
      position: position ?? '',
      degree: degree ?? '',
      specialization: text('specialization'),
      subjectIds,
      startDate: parseDate(data.startDate) || new Date().toISOString().slice(0, 10),
      status: (statusEntry?.[0] as TeacherStatus) ?? 'working',
      account: {
        username: text('username') || code.toLowerCase(),
        password: text('password') || (d && m && y ? `Gv@${d}${m}${y}` : ''),
        active: true,
      },
    };

    if (errors.length) {
      result.failed.push({ row: rowNo, name: input.fullName, errors });
      continue;
    }
    try {
      createTeacher(input, actor);
      result.created++;
    } catch (e) {
      if (e instanceof ServiceError) {
        const msgs = e.fieldErrors ? Object.entries(e.fieldErrors).map(([f, msg]) => `${FIELD_LABELS[f] ?? f}: ${msg}`) : [e.message];
        result.failed.push({ row: rowNo, name: input.fullName, errors: msgs });
      } else throw e;
    }
  }

  logActivity(actor, 'import giáo viên', `${result.created}/${result.total} dòng thành công`);
  return result;
}
