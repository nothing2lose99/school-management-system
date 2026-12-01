import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AcademicYear,
  Activity,
  AttendanceRecord,
  AttendanceStatus,
  ClassHistoryEntry,
  ClassRoom,
  Grade,
  GradeType,
  Notification,
  Student,
  Subject,
  Teacher,
  HomeClass,
  TimetableEntry,
  User,
} from '@sm/shared';

/**
 * Data store tạm thời: giữ trong bộ nhớ và lưu ra file JSON local
 * (server/data/db.json) sau mỗi thao tác ghi. Chưa dùng database.
 * Thay bằng ORM/DB thật bằng cách giữ nguyên interface `db` bên dưới.
 */

export interface UserRecord extends User {
  passwordHash: string;
}

export const newId = () => randomUUID();

/* ---------------- Mật khẩu (scrypt + salt) ---------------- */

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(pw, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

/** Hỗ trợ cả hash cũ (sha256) để không làm hỏng tài khoản đã tạo trước đó */
export function verifyPassword(pw: string, stored: string): boolean {
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    const actual = scryptSync(pw, salt, 32);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  }
  return createHash('sha256').update(pw).digest('hex') === stored;
}

export const isLegacyHash = (stored: string) => !stored.startsWith('scrypt$');

/** Sinh mật khẩu tạm thời (chữ + số) */
export function generateTempPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(length);
  let pw = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  if (!/\d/.test(pw)) pw = pw.slice(0, -1) + '7';
  if (!/[A-Za-z]/.test(pw)) pw = 'a' + pw.slice(1);
  return pw;
}

export const db = {
  users: [] as UserRecord[],
  students: [] as Student[],
  classHistory: [] as ClassHistoryEntry[],
  teachers: [] as Teacher[],
  /** Lớp học phần */
  classes: [] as ClassRoom[],
  /** Lớp học chung (lớp sinh hoạt theo khóa) */
  homeClasses: [] as HomeClass[],
  subjects: [] as Subject[],
  academicYears: [] as AcademicYear[],
  timetable: [] as TimetableEntry[],
  attendance: [] as AttendanceRecord[],
  grades: [] as Grade[],
  notifications: [] as Notification[],
  activities: [] as Activity[],
};

export type Collections = typeof db;

/* ------------------------------------------------------------------ */
/* Lưu trữ local (file JSON)                                           */
/* ------------------------------------------------------------------ */

export const DATA_FILE = process.env.DATA_FILE ?? resolve(dirname(fileURLToPath(import.meta.url)), '../data/db.json');

let saveTimer: NodeJS.Timeout | null = null;

/** Phiên bản schema hiện tại của file dữ liệu (xem migrations.ts) */
export const meta = { schemaVersion: 1 };

/** Ghi toàn bộ dữ liệu ra file (ghi file tạm rồi đổi tên để tránh hỏng file) */
export function saveDatabaseNow() {
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify({ _meta: meta, ...db }, null, 2), 'utf8');
  renameSync(tmp, DATA_FILE);
}

/** Gom nhiều thao tác ghi liên tiếp thành một lần lưu */
export function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      saveDatabaseNow();
    } catch (e) {
      console.error('Không thể lưu dữ liệu:', e);
    }
  }, 200);
}

/**
 * Nạp dữ liệu từ file nếu có, ngược lại seed dữ liệu mẫu (schema v1).
 * Sau đó chạy các migration còn thiếu để đưa dữ liệu lên schema mới nhất.
 */
export function initDatabase(runMigrations: () => number) {
  let loaded = false;
  if (existsSync(DATA_FILE)) {
    try {
      const saved = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as Partial<Collections> & { _meta?: { schemaVersion?: number } };
      for (const key of Object.keys(db) as (keyof Collections)[]) {
        (db[key] as unknown[]) = Array.isArray(saved[key]) ? (saved[key] as unknown[]) : [];
      }
      meta.schemaVersion = saved._meta?.schemaVersion ?? 1;
      loaded = true;
      console.log(`Đã nạp dữ liệu từ ${DATA_FILE} (schema v${meta.schemaVersion})`);
    } catch (e) {
      console.error(`File dữ liệu lỗi, tạo lại dữ liệu mẫu (${DATA_FILE}):`, e);
    }
  }
  if (!loaded) {
    seedDatabase();
    meta.schemaVersion = 1;
    console.log(`Đã tạo dữ liệu mẫu tại ${DATA_FILE}`);
  }
  const applied = runMigrations();
  if (!loaded || applied > 0) saveDatabaseNow();
}

export function logActivity(actor: string, action: string, target: string) {
  db.activities.unshift({ id: newId(), actor, action, target, createdAt: new Date().toISOString() });
  if (db.activities.length > 200) db.activities.length = 200;
}

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

// Deterministic PRNG để dữ liệu mẫu ổn định giữa các lần chạy
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];

const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ'];
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Gia', 'Hoàng', 'Thanh', 'Quốc', 'Bảo', 'Khánh'];
const FIRST = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hiếu', 'Huy', 'Khoa', 'Linh', 'Long', 'Mai', 'Nam', 'Ngân', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trang', 'Tú', 'Vy'];
const fullName = () => `${pick(LAST)} ${pick(MIDDLE)} ${pick(FIRST)}`;

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

function seedDatabase() {
  // Năm học & học kỳ
  const yearId = newId();
  const hk1 = { id: newId(), name: 'Học kỳ I', startDate: '2026-09-05', endDate: '2027-01-15' };
  const hk2 = { id: newId(), name: 'Học kỳ II', startDate: '2027-01-18', endDate: '2027-05-31' };
  db.academicYears.push(
    {
      id: newId(),
      name: '2025 - 2026',
      startDate: '2025-09-05',
      endDate: '2026-05-31',
      isCurrent: false,
      terms: [
        { id: newId(), name: 'Học kỳ I', startDate: '2025-09-05', endDate: '2026-01-15' },
        { id: newId(), name: 'Học kỳ II', startDate: '2026-01-18', endDate: '2026-05-31' },
      ],
      currentTermId: null,
    },
    {
      id: yearId,
      name: '2026 - 2027',
      startDate: '2026-09-05',
      endDate: '2027-05-31',
      isCurrent: true,
      terms: [hk1, hk2],
      currentTermId: hk1.id,
    },
  );

  // Môn học
  const subjectDefs: [string, string, number][] = [
    ['TOAN', 'Toán', 4],
    ['VAN', 'Ngữ văn', 4],
    ['ANH', 'Tiếng Anh', 3],
    ['LY', 'Vật lý', 2],
    ['HOA', 'Hóa học', 2],
    ['SINH', 'Sinh học', 2],
    ['SU', 'Lịch sử', 1],
    ['DIA', 'Địa lý', 1],
  ];
  for (const [code, name, periodsPerWeek] of subjectDefs) {
    db.subjects.push({ id: newId(), code, name, periodsPerWeek } as unknown as Subject); // schema v1 — migration v6 đổi sang tín chỉ
  }

  // Giáo viên
  db.subjects.forEach((s, i) => {
    for (let k = 0; k < 2; k++) {
      const n = i * 2 + k + 1;
      db.teachers.push({
        id: newId(),
        code: `GV${String(n).padStart(3, '0')}`,
        fullName: fullName(),
        email: `gv${n}@school.edu.vn`,
        phone: `09${Math.floor(10000000 + rand() * 89999999)}`,
        subjectIds: [s.id],
      } as unknown as Teacher); // schema v1 — migration v4 bổ sung hồ sơ
    }
  });

  // Lớp học (schema v1: tên/khối kiểu phổ thông — migration v3 đổi sang lớp cao đẳng/đại học)
  const classNames = ['10A1', '10A2', '11A1', '11A2', '12A1', '12A2'];
  classNames.forEach((name, i) => {
    db.classes.push({
      id: newId(),
      name,
      grade: Number(name.slice(0, 2)),
      homeroomTeacherId: db.teachers[i].id,
      academicYearId: yearId,
    } as unknown as ClassRoom);
  });

  // Sinh viên (schema v1 — các trường mở rộng được bổ sung bởi migration v2)
  let sCounter = 1;
  for (const c of db.classes) {
    const grade = Number(c.name.slice(0, 2));
    for (let k = 0; k < 20; k++) {
      db.students.push({
        id: newId(),
        code: `SV${String(sCounter++).padStart(4, '0')}`,
        fullName: fullName(),
        gender: rand() > 0.5 ? 'male' : 'female',
        dateOfBirth: `${2026 - grade - 6}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
        classId: c.id,
      } as unknown as Student);
    }
  }

  // Thời khóa biểu (đơn giản: mỗi môn 1 tiết/ngày luân phiên)
  for (const c of db.classes) {
    let slot = 0;
    for (const s of db.subjects) {
      const teacher = db.teachers.find((t) => t.subjectIds.includes(s.id))!;
      for (let p = 0; p < (s as unknown as { periodsPerWeek: number }).periodsPerWeek; p++) {
        db.timetable.push({
          id: newId(),
          classId: c.id,
          subjectId: s.id,
          teacherId: teacher.id,
          dayOfWeek: 2 + (slot % 6),
          period: 1 + Math.floor(slot / 6),
          termId: hk1.id,
        } as unknown as TimetableEntry); // schema v1 — migration v7 đổi sang buổi học
        slot++;
      }
    }
  }

  // Điểm danh 10 ngày gần nhất
  const statuses: AttendanceStatus[] = ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'late', 'absent', 'excused'];
  const today = new Date();
  for (let d = 0; d < 14; d++) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    if (date.getDay() === 0) continue; // bỏ Chủ nhật
    for (const st of db.students) {
      db.attendance.push({
        id: newId(),
        studentId: st.id,
        classId: st.classId!,
        date: isoDate(date),
        status: pick(statuses),
      });
    }
  }

  // Điểm số
  const types: GradeType[] = ['diligence', 'periodic', 'midterm'];
  for (const st of db.students) {
    for (const s of db.subjects) {
      for (const type of types) {
        db.grades.push({
          id: newId(),
          studentId: st.id,
          classId: '', // schema v1 — migration v16 gán điểm theo lớp học phần
          subjectId: s.id,
          termId: hk1.id,
          type,
          score: Math.round((4 + rand() * 6) * 4) / 4,
        });
      }
    }
  }

  // Tài khoản
  const teacher0 = db.teachers[0];
  const student0 = db.students[0];
  db.users.push(
    { id: newId(), username: 'admin', fullName: 'Quản trị hệ thống', role: 'admin', active: true, passwordHash: hashPassword('admin123') },
    { id: newId(), username: 'teacher', fullName: teacher0.fullName, role: 'teacher', active: true, profileId: teacher0.id, passwordHash: hashPassword('teacher123') },
    { id: newId(), username: 'student', fullName: student0.fullName, role: 'student', active: true, profileId: student0.id, passwordHash: hashPassword('student123') },
  );

  // Thông báo mẫu giáo viên -> sinh viên
  const teacherUser = db.users[1];
  db.notifications.push({
    id: newId(),
    senderId: teacherUser.id,
    classId: student0.classId!,
    title: 'Lịch kiểm tra giữa kỳ',
    content: 'Lớp kiểm tra giữa kỳ môn Toán vào thứ 5 tuần sau. Các em ôn tập chương 1-3.',
    createdAt: new Date().toISOString(),
  });

  logActivity('Hệ thống', 'khởi tạo', 'dữ liệu mẫu');
}
