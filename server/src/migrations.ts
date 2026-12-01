import type { ClassRoom, Guardian, Student, StudentStatus, Subject, Teacher } from '@sm/shared';
import { DEFAULT_TRAINING_YEARS, GUARDIAN_RELATIONSHIPS, periodStartTime, sessionDates, sessionsOnDate, sessionsOverlap, type AttendanceStatus, type GradeType, type HomeClass, type TimetableEntry } from '@sm/shared';
import { todayIso as localToday } from './services/common';
import { db, hashPassword, logActivity, meta, newId, type UserRecord } from './db';

/**
 * Migration cho file dữ liệu local (thay cho migration DB).
 * Mỗi migration chạy đúng một lần, theo thứ tự version tăng dần.
 */
interface Migration {
  version: number;
  name: string;
  up: () => void;
}

/* ---------------- Lớp học chung: suy ra ngành / khóa từ mã lớp ---------------- */
const MAJOR_CODES: Record<string, [major: string, department: string]> = {
  CNTT: ['Công nghệ thông tin', 'Khoa Công nghệ thông tin'],
  KTPM: ['Kỹ thuật phần mềm', 'Khoa Công nghệ thông tin'],
  HTTT: ['Hệ thống thông tin', 'Khoa Công nghệ thông tin'],
  ATTT: ['An toàn thông tin', 'Khoa Công nghệ thông tin'],
  QTKD: ['Quản trị kinh doanh', 'Khoa Kinh tế'],
  KT: ['Kế toán', 'Khoa Kinh tế'],
  NNA: ['Ngôn ngữ Anh', 'Khoa Ngoại ngữ'],
};
/** DHCNTT21A → Công nghệ thông tin · 2021 - 2025 (mã CD… học 3 năm, còn lại 4 năm) */
function deriveHomeClass(code: string): Omit<HomeClass, 'id' | 'code' | 'advisorTeacherId'> {
  const m = /^(DH|CD)([A-Z]+?)([0-9]{2})[A-Z]?$/.exec(code);
  const [major, department] = MAJOR_CODES[m?.[2] ?? ''] ?? MAJOR_CODES.CNTT;
  const startYear = m ? 2000 + Number(m[3]) : new Date().getFullYear();
  return { major, department, startYear, endYear: startYear + (m?.[1] === 'CD' ? 3 : DEFAULT_TRAINING_YEARS) };
}

/* ---------------- Helpers sinh dữ liệu có tính xác định ---------------- */

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const pickBy = <T>(key: string, arr: readonly T[]) => arr[hash(key) % arr.length];
const digits = (key: string, n: number) => String(hash(key)).padStart(n, '7').slice(-n);

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');

const STREETS = ['Lê Lợi', 'Nguyễn Huệ', 'Trần Hưng Đạo', 'Hai Bà Trưng', 'Lý Thường Kiệt', 'Điện Biên Phủ', 'Cách Mạng Tháng 8', 'Võ Văn Tần'];
const DISTRICTS = ['Quận 1', 'Quận 3', 'Quận 5', 'Quận 10', 'Bình Thạnh', 'Phú Nhuận', 'Gò Vấp', 'Thủ Đức'];
const PARENT_LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi'];
const PARENT_FIRST = ['Văn Hùng', 'Thị Lan', 'Minh Tuấn', 'Thị Hoa', 'Quốc Bảo', 'Thị Mai', 'Văn Nam', 'Thị Hạnh'];
const NEW_NAMES = ['Trương Gia Bảo', 'Lý Minh Khang', 'Hồ Ngọc Ánh', 'Mai Thanh Trúc', 'Tạ Quang Vinh', 'Dương Khánh Ngọc'];

/** Mật khẩu mặc định cho tài khoản sinh viên mock (bắt buộc đổi khi đăng nhập lần đầu) */
export const MOCK_STUDENT_PASSWORD = 'Student@123';
/** Mật khẩu mặc định cho tài khoản giáo viên mock */
export const MOCK_TEACHER_PASSWORD = 'Teacher@123';

function mockGuardian(key: string, studentLastName: string): Guardian {
  const rel = pickBy(key + 'rel', GUARDIAN_RELATIONSHIPS.slice(0, 2));
  const first = pickBy(key + 'pf', PARENT_FIRST.filter((f) => (rel === 'Mẹ' ? f.startsWith('Thị') : !f.startsWith('Thị'))));
  return {
    fullName: `${rel === 'Bố' ? studentLastName : pickBy(key + 'pl', PARENT_LAST)} ${first}`,
    relationship: rel,
    phone: `09${digits(key + 'gp', 8)}`,
    email: hash(key) % 3 === 0 ? `${slugify(first)}.${digits(key, 3)}@gmail.com` : '',
  };
}

/* ---------------- Danh sách migration ---------------- */

const migrations: Migration[] = [
  {
    version: 2,
    name: 'student-profile-and-accounts',
    up() {
      const now = new Date().toISOString();
      const currentYear = db.academicYears.find((y) => y.isCurrent) ?? db.academicYears[0];
      const enrollByGrade: Record<number, string> = {
        10: currentYear?.startDate ?? '2026-09-05',
        11: '2025-09-05',
        12: '2024-09-05',
      };

      // 1. Users: thêm các trường mới
      for (const u of db.users) {
        u.email ??= '';
        u.mustChangePassword ??= false;
        u.lastLoginAt ??= null;
      }

      // Hash một lần cho mọi tài khoản mock (scrypt chậm có chủ đích)
      const mockHash = hashPassword(MOCK_STUDENT_PASSWORD);

      const createAccount = (st: Student): UserRecord => {
        const user: UserRecord = {
          id: newId(),
          username: st.code.toLowerCase(),
          fullName: st.fullName,
          role: 'student',
          active: st.status !== 'dropped',
          profileId: st.id,
          email: st.email,
          mustChangePassword: true,
          lastLoginAt: null,
          passwordHash: mockHash,
        };
        db.users.push(user);
        return user;
      };

      // 2. Sinh viên: bổ sung hồ sơ, trạng thái, phụ huynh, tài khoản
      db.students.forEach((raw, i) => {
        const st = raw as Student;
        const cls = db.classes.find((c) => c.id === st.classId);
        // Dữ liệu v1 còn trường 'grade' (khối) — chỉ dùng tạm tại đây, migration v3 sẽ xóa
        const grade = (cls as { grade?: number } | undefined)?.grade ?? (st as { grade?: number }).grade ?? 10;
        const lastName = st.fullName.split(' ')[0];

        let status: StudentStatus = 'studying';
        const slot = i % 20;
        if (i > 0) {
          if (slot === 15 || slot === 16) status = 'reserved';
          else if (slot === 17 || slot === 18) status = 'dropped';
          else if (slot === 19 && grade === 12) status = 'graduated';
        }

        Object.assign(st, {
          avatar: st.avatar ?? null,
          email: st.email ?? `${slugify(st.fullName)}.${st.code.toLowerCase()}@student.school.edu.vn`,
          phone: st.phone || `03${digits(st.code + 'p', 8)}`,
          address: st.address ?? `${1 + (hash(st.code) % 250)} ${pickBy(st.code + 's', STREETS)}, ${pickBy(st.code + 'd', DISTRICTS)}, TP. Hồ Chí Minh`,
          academicYearId: st.academicYearId ?? cls?.academicYearId ?? currentYear?.id ?? null,
          enrollmentDate: st.enrollmentDate ?? enrollByGrade[grade] ?? enrollByGrade[10],
          status: st.status ?? status,
          guardian: st.guardian ?? mockGuardian(st.code, lastName),
          createdAt: st.createdAt ?? now,
          updatedAt: st.updatedAt ?? now,
          deletedAt: st.deletedAt ?? null,
        });

        // Liên kết tài khoản: tài khoản demo "student" đã có sẵn profileId
        const existing = db.users.find((u) => u.role === 'student' && u.profileId === st.id);
        if (existing) {
          existing.email ||= st.email;
          st.userId = existing.id;
        } else if (st.userId === undefined || st.userId === null) {
          st.userId = createAccount(st).id;
        }

        // Lịch sử phân lớp ban đầu
        if (st.classId && !db.classHistory.some((h) => h.studentId === st.id)) {
          db.classHistory.push({
            id: newId(),
            studentId: st.id,
            classId: st.classId,
            fromClassId: null,
            academicYearId: cls?.academicYearId ?? null,
            action: 'assign',
            fromDate: st.enrollmentDate,
            toDate: null,
            note: 'Phân lớp đầu khóa',
            createdBy: 'Hệ thống',
            createdAt: now,
          });
        }
      });

      // 3. Thêm sinh viên mới nhập học, chưa phân lớp
      let maxNo = Math.max(0, ...db.students.map((s) => Number(s.code.replace(/\D/g, '')) || 0));
      NEW_NAMES.forEach((name, k) => {
        const code = `SV${String(++maxNo).padStart(4, '0')}`;
        const st: Student = {
          id: newId(),
          code,
          fullName: name,
          avatar: null,
          gender: k % 2 === 0 ? 'male' : 'female',
          dateOfBirth: `2010-${String(2 + k).padStart(2, '0')}-${String(10 + k).padStart(2, '0')}`,
          email: `${slugify(name)}.${code.toLowerCase()}@student.school.edu.vn`,
          phone: `03${digits(code + 'p', 8)}`,
          address: `${10 + k * 7} ${STREETS[k]}, ${DISTRICTS[k]}, TP. Hồ Chí Minh`,
          academicYearId: currentYear?.id ?? null,
          classId: null,
          enrollmentDate: now.slice(0, 10),
          status: 'studying',
          guardian: mockGuardian(code, name.split(' ')[0]),
          userId: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        db.students.push(st);
        st.userId = createAccount(st).id;
      });

      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'hồ sơ & tài khoản sinh viên (schema v2)');
    },
  },
  {
    version: 3,
    name: 'remove-grade-university-classes',
    up() {
      // Tên lớp kiểu cao đẳng / đại học: <Bậc><Ngành><Khóa><Lớp>
      // DH = Đại học, CD = Cao đẳng · CNTT = Công nghệ thông tin, KTPM = Kỹ thuật phần mềm,
      // QTKD = Quản trị kinh doanh, KT = Kế toán
      const RENAME: Record<string, string> = {
        '10A1': 'DHCNTT21A',
        '10A2': 'DHCNTT21B',
        '11A1': 'DHKTPM20A',
        '11A2': 'CDCNTT20A',
        '12A1': 'DHQTKD19A',
        '12A2': 'CDKT19A',
      };
      const renamed: string[] = [];
      for (const c of db.classes) {
        const next = RENAME[c.name];
        if (next && !db.classes.some((x) => x.name === next)) {
          renamed.push(`${c.name} → ${next}`);
          c.name = next;
        }
        delete (c as { grade?: number }).grade;
      }
      // Bỏ dữ liệu khối của sinh viên
      for (const s of db.students) delete (s as { grade?: number | null }).grade;

      logActivity('Hệ thống', 'nâng cấp dữ liệu', `bỏ khối, đổi tên lớp (${renamed.length} lớp) — schema v3`);
    },
  },
  {
    version: 4,
    name: 'teacher-profile-and-accounts',
    up() {
      const now = new Date().toISOString();
      // Khoa theo môn dạy
      const deptBySubject: Record<string, string> = {
        TOAN: 'Khoa Khoa học cơ bản',
        LY: 'Khoa Khoa học cơ bản',
        HOA: 'Khoa Khoa học cơ bản',
        SINH: 'Khoa Khoa học cơ bản',
        VAN: 'Khoa Khoa học xã hội',
        SU: 'Khoa Khoa học xã hội',
        DIA: 'Khoa Khoa học xã hội',
        ANH: 'Khoa Ngoại ngữ',
      };
      const specBySubject: Record<string, string> = {
        TOAN: 'Toán ứng dụng',
        LY: 'Vật lý kỹ thuật',
        HOA: 'Hóa học',
        SINH: 'Công nghệ sinh học',
        VAN: 'Văn học Việt Nam',
        SU: 'Lịch sử Việt Nam',
        DIA: 'Địa lý tự nhiên',
        ANH: 'Ngôn ngữ Anh',
      };
      const degrees = ['Thạc sĩ', 'Thạc sĩ', 'Tiến sĩ', 'Thạc sĩ', 'Cử nhân', 'Tiến sĩ', 'Phó Giáo sư', 'Thạc sĩ'];
      const positions = ['Giảng viên', 'Giảng viên chính', 'Giảng viên', 'Trưởng bộ môn', 'Giảng viên', 'Trợ giảng', 'Giảng viên', 'Phó trưởng khoa'];
      const mockHash = hashPassword(MOCK_TEACHER_PASSWORD);

      db.teachers.forEach((t, i) => {
        const subj = db.subjects.find((s) => s.id === t.subjectIds?.[0]);
        const female = / Thị /.test(` ${t.fullName} `) || (!/ Văn /.test(` ${t.fullName} `) && hash(t.code) % 2 === 0);
        // Trạng thái: phần lớn đang công tác; giáo viên có lịch dạy luôn "đang công tác"
        const hasTimetable = db.timetable.some((x) => x.teacherId === t.id);
        let status: Teacher['status'] = 'working';
        if (!hasTimetable) status = i % 3 === 0 ? 'on_leave' : i % 3 === 1 ? 'retired' : 'working';

        Object.assign(t, {
          avatar: t.avatar ?? null,
          gender: t.gender ?? (female ? 'female' : 'male'),
          dateOfBirth: t.dateOfBirth ?? `${1968 + (hash(t.code) % 27)}-${String(1 + (hash(t.code + 'm') % 12)).padStart(2, '0')}-${String(1 + (hash(t.code + 'd') % 28)).padStart(2, '0')}`,
          email: (t.email ?? '').toLowerCase(),
          phone: t.phone || `09${digits(t.code + 'p', 8)}`,
          address: t.address ?? `${1 + (hash(t.code) % 250)} ${pickBy(t.code + 's', STREETS)}, ${pickBy(t.code + 'd', DISTRICTS)}, TP. Hồ Chí Minh`,
          department: t.department ?? (subj ? deptBySubject[subj.code] : undefined) ?? 'Khoa Khoa học cơ bản',
          position: t.position ?? positions[i % positions.length],
          startDate: t.startDate ?? `${2005 + (hash(t.code + 'y') % 18)}-0${1 + (hash(t.code) % 9)}-01`,
          status: t.status ?? status,
          degree: t.degree ?? degrees[i % degrees.length],
          specialization: t.specialization ?? (subj ? specBySubject[subj.code] : '') ?? '',
          subjectIds: t.subjectIds ?? [],
          createdAt: t.createdAt ?? now,
          updatedAt: t.updatedAt ?? now,
          deletedAt: t.deletedAt ?? null,
        });

        // Tài khoản: liên kết tài khoản sẵn có (vd: "teacher"), hoặc tạo mới
        const existing = db.users.find((u) => u.role === 'teacher' && u.profileId === t.id);
        if (existing) {
          existing.email ||= t.email;
          t.userId = existing.id;
        } else if (!t.userId) {
          const user: UserRecord = {
            id: newId(),
            username: t.code.toLowerCase(),
            fullName: t.fullName,
            role: 'teacher',
            active: t.status === 'working' || t.status === 'on_leave',
            profileId: t.id,
            email: db.users.some((u) => u.email === t.email) ? '' : t.email,
            mustChangePassword: true,
            lastLoginAt: null,
            passwordHash: mockHash,
          };
          db.users.push(user);
          t.userId = user.id;
        }
      });

      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'hồ sơ & tài khoản giáo viên (schema v4)');
    },
  },
  {
    version: 5,
    name: 'class-sections-subject-term',
    up() {
      // 1. Môn học phần cao đẳng / đại học
      const NEW_SUBJECTS: [string, string, number][] = [
        ['JAVA', 'Lập trình Java', 3],
        ['FE', 'Lập trình Frontend', 3],
        ['BE', 'Lập trình Backend', 3],
        ['CPP', 'Lập trình C++', 3],
        ['CSDL', 'Cơ sở dữ liệu', 3],
        ['KTTC', 'Kế toán tài chính', 3],
      ];
      for (const [code, name, periodsPerWeek] of NEW_SUBJECTS) {
        if (!db.subjects.some((s) => s.code === code)) db.subjects.push({ id: newId(), code, name, periodsPerWeek } as unknown as Subject);
      }
      const subj = (code: string) => db.subjects.find((s) => s.code === code)!;

      // 2. Gán môn + học kỳ + thời gian học cho các lớp mẫu (đủ 3 trạng thái)
      const year = db.academicYears.find((y) => y.isCurrent) ?? db.academicYears[0];
      const [hk1, hk2] = year?.terms ?? [];
      const PLAN: Record<string, { subject: string; term: typeof hk1; start?: string; end?: string }> = {
        DHCNTT21A: { subject: 'JAVA', term: hk1 }, // đang diễn ra
        DHCNTT21B: { subject: 'CPP', term: hk1, end: '2026-11-15' }, // đã kết thúc
        DHKTPM20A: { subject: 'BE', term: hk1, start: '2026-09-15', end: '2026-12-20' }, // đang diễn ra
        CDCNTT20A: { subject: 'FE', term: hk2 }, // sắp mở
        DHQTKD19A: { subject: 'ANH', term: hk1, end: '2026-10-30' }, // đã kết thúc
        CDKT19A: { subject: 'KTTC', term: hk2, start: '2027-02-25', end: '2027-05-25' }, // sắp mở
      };

      for (const c of db.classes) {
        const plan = PLAN[c.name];
        const term = plan?.term ?? hk1;
        Object.assign(c, {
          subjectId: c.subjectId ?? (plan ? subj(plan.subject)?.id ?? null : null),
          termId: c.termId ?? term?.id ?? null,
          startDate: c.startDate ?? plan?.start ?? term?.startDate ?? '',
          endDate: c.endDate ?? plan?.end ?? term?.endDate ?? '',
        });
        // GV đứng lớp phải dạy được môn của lớp → bổ sung môn cho GV hiện tại
        const teacher = db.teachers.find((t) => t.id === c.homeroomTeacherId);
        if (teacher && c.subjectId && !teacher.subjectIds.includes(c.subjectId)) teacher.subjectIds.push(c.subjectId);
      }

      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'lớp học phần: môn, học kỳ, thời gian học (schema v5)');
    },
  },
  {
    version: 6,
    name: 'it-subjects-codes-credits',
    up() {
      // Đổi tên / mã tại chỗ (giữ id) để thời khóa biểu, điểm, lớp, chuyên môn GV vẫn liên kết đúng.
      // Mã: <mã ngành 3 chữ><cấp học 1 số><số thứ tự 3 số>
      const RENAME: Record<string, [string, string]> = {
        TOAN: ['MAT1101', 'Toán rời rạc'],
        VAN: ['INT1101', 'Nhập môn lập trình'],
        ANH: ['ENG1101', 'Tiếng Anh chuyên ngành CNTT'],
        LY: ['INT1201', 'Kiến trúc máy tính'],
        HOA: ['INT1202', 'Hệ điều hành'],
        SINH: ['INT2201', 'Mạng máy tính'],
        SU: ['INT2202', 'Cấu trúc dữ liệu và giải thuật'],
        DIA: ['INT2203', 'Phân tích và thiết kế hệ thống'],
        CPP: ['INT1301', 'Lập trình C++'],
        CSDL: ['INT2204', 'Cơ sở dữ liệu'],
        JAVA: ['INT2301', 'Lập trình Java'],
        FE: ['INT3301', 'Lập trình Frontend'],
        BE: ['INT3302', 'Lập trình Backend'],
        KTTC: ['INT3402', 'Hệ thống thông tin kế toán'],
      };
      for (const s of db.subjects) {
        const next = RENAME[s.code];
        if (next && !db.subjects.some((x) => x.code === next[0])) [s.code, s.name] = next;
        s.credits ??= 4;
        delete (s as { periodsPerWeek?: number }).periodsPerWeek;
      }
      // Bổ sung một số môn chuyên ngành CNTT
      const EXTRA: [string, string][] = [
        ['INT3303', 'Phát triển ứng dụng di động'],
        ['INT3401', 'Trí tuệ nhân tạo'],
        ['INT3403', 'Kiểm thử phần mềm'],
        ['INT3404', 'An toàn thông tin'],
        ['INT3405', 'Điện toán đám mây'],
      ];
      for (const [code, name] of EXTRA) {
        if (!db.subjects.some((s) => s.code === code)) db.subjects.push({ id: newId(), code, name, credits: 4 });
      }
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'môn học CNTT, mã môn chuẩn CĐ/ĐH, số tín chỉ (schema v6)');
    },
  },
  {
    version: 7,
    name: 'timetable-sessions',
    up() {
      // TKB cũ (kiểu THPT: mỗi lớp học mọi môn, 1 tiết/ô) → buổi học của lớp học phần:
      // mỗi lớp 2 buổi/tuần, môn + học kỳ theo lớp, GV đứng lớp giảng dạy.
      const SLOTS: [day: number, start: number, count: number][] = [
        [2, 1, 4], [4, 7, 4], [3, 13, 4], [5, 1, 4], [6, 7, 4], [7, 13, 4], [8, 1, 4],
        [2, 7, 3], [3, 1, 3], [4, 13, 3], [5, 7, 3], [6, 1, 3], [7, 7, 3], [8, 7, 3],
      ];
      const created: TimetableEntry[] = [];
      const clashes = (e: Omit<TimetableEntry, 'id'>) =>
        created.some((o) => {
          if (!sessionsOverlap(o, e)) return false;
          if (o.classId === e.classId) return true;
          const a = db.classes.find((c) => c.id === o.classId);
          const b = db.classes.find((c) => c.id === e.classId);
          return o.teacherId === e.teacherId && !!a && !!b && a.startDate <= b.endDate && b.startDate <= a.endDate;
        });

      db.classes.forEach((c, i) => {
        const { subjectId, termId } = c;
        if (!subjectId || !termId) return;
        const teacher =
          db.teachers.find((t) => t.id === c.homeroomTeacherId && !t.deletedAt) ??
          db.teachers.find((t) => !t.deletedAt && t.status === 'working' && t.subjectIds.includes(subjectId));
        if (!teacher) return;
        for (const base of [i % 7, 7 + ((i * 3 + 3) % 7)]) {
          for (let k = 0; k < 7; k++) {
            const [day, start, count] = SLOTS[base < 7 ? (base + k) % 7 : 7 + ((base - 7 + k) % 7)];
            const entry = {
              classId: c.id,
              subjectId,
              teacherId: teacher.id,
              termId,
              dayOfWeek: day,
              startPeriod: start,
              periodCount: count,
              startTime: periodStartTime(start),
            };
            if (!clashes(entry)) {
              created.push({ id: newId(), ...entry });
              break;
            }
          }
        }
      });
      db.timetable.splice(0, db.timetable.length, ...created);
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'thời khóa biểu theo buổi học của lớp học phần (schema v7)');
    },
  },
  {
    version: 8,
    name: 'remove-academic-year-2025-2026',
    up() {
      // Bỏ năm học 2025 - 2026 (Học kỳ I, II) — chỉ xóa khi không còn dữ liệu nào tham chiếu
      const year = db.academicYears.find((y) => y.name === '2025 - 2026');
      if (!year) return;
      const ids = new Set([year.id, ...year.terms.map((t) => t.id)]);
      const used =
        db.classes.some((c) => ids.has(c.academicYearId) || (c.termId && ids.has(c.termId))) ||
        db.timetable.some((t) => ids.has(t.termId)) ||
        db.grades.some((g) => ids.has(g.termId));
      if (used) {
        console.warn('Migration v8: năm học 2025 - 2026 đang được sử dụng, bỏ qua');
        return;
      }
      db.academicYears.splice(db.academicYears.indexOf(year), 1);
      logActivity('Hệ thống', 'xóa năm học', '2025 - 2026 (Học kỳ I, Học kỳ II)');
    },
  },
  {
    version: 9,
    name: 'home-classes',
    up() {
      // Tách 2 loại lớp: lớp cũ (DHCNTT21A…) thực chất là lớp chung của sinh viên cùng khóa.
      //  - Tạo lớp chung cùng mã, chuyển sinh viên + lịch sử lớp sang lớp chung
      //  - Lớp học phần đổi tên theo môn (vd "Lập trình Java-A") và tham gia bởi lớp chung tương ứng
      const sectionToHome = new Map<string, string>();
      for (const c of db.classes) {
        const code = c.name.trim().toUpperCase();
        let home = db.homeClasses.find((h) => h.code === code);
        if (!home) {
          home = { id: newId(), code, ...deriveHomeClass(code), advisorTeacherId: c.homeroomTeacherId ?? null };
          db.homeClasses.push(home);
        }
        sectionToHome.set(c.id, home.id);
        (c as ClassRoom & { homeClassIds?: string[] }).homeClassIds = [home.id];
      }

      // Sinh viên + lịch sử lớp: tham chiếu lớp chung
      const mapId = (id: string | null) => (id && sectionToHome.get(id)) || id;
      for (const st of db.students) st.classId = mapId(st.classId);
      for (const h of db.classHistory) {
        h.classId = mapId(h.classId);
        h.fromClassId = mapId(h.fromClassId);
      }

      // Đổi tên lớp học phần theo môn: <Tên môn>-A, -B… (theo từng năm học)
      const counter = new Map<string, number>();
      for (const c of [...db.classes].sort((a, b) => a.name.localeCompare(b.name))) {
        const subject = db.subjects.find((s) => s.id === c.subjectId);
        if (!subject) continue;
        const key = `${c.academicYearId}|${subject.id}`;
        const n = counter.get(key) ?? 0;
        counter.set(key, n + 1);
        c.name = `${subject.name}-${String.fromCharCode(65 + n)}`;
      }
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'tách lớp học chung và lớp học phần (schema v9)');
    },
  },
  {
    version: 10,
    name: 'home-classes-fix-cohort',
    up() {
      // v9 bản đầu suy ra sai hệ / ngành / khóa → tính lại theo mã lớp
      for (const h of db.homeClasses) Object.assign(h, deriveHomeClass(h.code));
    },
  },
  {
    version: 11,
    name: 'home-classes-fix-cohort-2',
    up() {
      // Tính lại hệ / ngành / khóa sau khi sửa regex nhận diện mã lớp (v9, v10 bản đầu bị sai)
      for (const h of db.homeClasses) Object.assign(h, deriveHomeClass(h.code));
    },
  },
  {
    version: 12,
    name: 'home-classes-remove-level',
    up() {
      // Không phân loại hệ đào tạo (Cao đẳng / Đại học) → xóa dữ liệu cột Hệ
      for (const h of db.homeClasses) delete (h as { level?: unknown }).level;
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'bỏ hệ đào tạo của lớp học chung (schema v12)');
    },
  },
  {
    version: 13,
    name: 'class-section-students',
    up() {
      // Lớp học phần: thay "lớp học chung tham gia" bằng danh sách sinh viên thêm / xóa trực tiếp.
      // Giữ nguyên sinh viên hiện đang học: lấy toàn bộ sinh viên (chưa xóa) của các lớp chung đã tham gia.
      for (const c of db.classes as (ClassRoom & { homeClassIds?: string[] })[]) {
        const homes = new Set(c.homeClassIds ?? []);
        c.studentIds = db.students.filter((st) => !st.deletedAt && st.classId && homes.has(st.classId)).map((st) => st.id);
        delete c.homeClassIds;
      }
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'lớp học phần quản lý sinh viên trực tiếp (schema v13)');
    },
  },
  {
    version: 14,
    name: 'grade-types-diligence-periodic',
    up() {
      // Bỏ cột điểm Miệng / 15 phút → Chuyên cần / Định kỳ (giữ điểm đã nhập, cùng hệ số ×1)
      const map: Record<string, string> = { oral: 'diligence', quiz: 'periodic' };
      for (const g of db.grades) if (map[g.type]) (g as { type: string }).type = map[g.type];
      logActivity('Hệ thống', 'nâng cấp dữ liệu', 'cột điểm Chuyên cần / Định kỳ thay cho Miệng / 15 phút (schema v14)');
    },
  },
  {
    version: 15,
    name: 'attendance-by-session',
    up() {
      // Điểm danh phải khớp buổi học thật của lớp học phần (đúng thứ, trong thời gian học, sinh viên thuộc lớp).
      // 1) Bỏ bản ghi không khớp buổi học nào / trùng (sinh viên + lớp + ngày)
      const today = localToday();
      const seen = new Set<string>();
      const before = db.attendance.length;
      db.attendance = db.attendance.filter((a) => {
        const cls = db.classes.find((c) => c.id === a.classId);
        const key = `${a.studentId}|${a.classId}|${a.date}`;
        const ok =
          !!cls &&
          a.date <= today &&
          cls.studentIds.includes(a.studentId) &&
          sessionsOnDate(db.timetable.filter((t) => t.classId === cls.id), cls, a.date).length > 0 &&
          !seen.has(key);
        seen.add(key);
        return ok;
      });
      // 2) Dữ liệu mẫu: các buổi đã diễn ra (trước hôm nay) mà lớp chưa điểm danh
      let generated = 0;
      for (const cls of db.classes) {
        const sessions = db.timetable.filter((t) => t.classId === cls.id);
        const dates = [...new Set(sessionDates(sessions, cls, today).map((x) => x.date))].filter((d) => d < today);
        const members = db.students.filter((st) => !st.deletedAt && st.status === 'studying' && cls.studentIds.includes(st.id));
        for (const date of dates) {
          if (db.attendance.some((a) => a.classId === cls.id && a.date === date)) continue;
          for (const st of members) {
            // Một số sinh viên hay vắng để có đủ các mức chuyên cần
            const risky = hash(st.id + cls.id) % 7 === 0;
            const r = hash(`${st.id}|${cls.id}|${date}`) % 100;
            const status: AttendanceStatus = risky
              ? r < 22 ? 'absent' : r < 30 ? 'excused' : r < 38 ? 'late' : 'present'
              : r < 3 ? 'absent' : r < 6 ? 'excused' : r < 11 ? 'late' : 'present';
            db.attendance.push({ id: newId(), studentId: st.id, classId: cls.id, date, status });
            generated++;
          }
        }
      }
      const removed = before - (db.attendance.length - generated);
      logActivity('Hệ thống', 'nâng cấp dữ liệu', `điểm danh theo buổi học: bỏ ${removed} bản ghi không khớp buổi học, tạo ${generated} bản ghi mẫu (schema v15)`);
    },
  },
  {
    version: 16,
    name: 'grades-by-section',
    up() {
      // Điểm số gắn với lớp học phần (môn + học kỳ lấy theo lớp).
      // Điểm khớp đúng 1 lớp học phần sinh viên đang học (cùng môn, cùng học kỳ) → gán lớp; còn lại là điểm của
      // môn sinh viên không học (dữ liệu mẫu cũ) → bỏ. Trùng (sinh viên + lớp + loại điểm) → giữ bản ghi đầu.
      const seen = new Set<string>();
      const before = db.grades.length;
      db.grades = db.grades.filter((g) => {
        const cls = db.classes.find((c) => c.subjectId === g.subjectId && c.termId === g.termId && c.studentIds.includes(g.studentId));
        if (!cls) return false;
        const key = `${g.studentId}|${cls.id}|${g.type}`;
        if (seen.has(key)) return false;
        seen.add(key);
        g.classId = cls.id;
        return true;
      });
      logActivity(
        'Hệ thống',
        'nâng cấp dữ liệu',
        `điểm số theo lớp học phần: giữ ${db.grades.length}, bỏ ${before - db.grades.length} điểm của môn sinh viên không học (schema v16)`,
      );
    },
  },
  {
    version: 17,
    name: 'demo-grades-by-section',
    up() {
      // Dữ liệu mẫu cho lớp học phần đã bắt đầu nhưng chưa có điểm (không đụng lớp đã có điểm):
      // Chuyên cần + Định kỳ; Giữa kỳ khi đã qua nửa thời gian học; Cuối kỳ khi lớp đã kết thúc.
      const today = localToday();
      const mid = (a: string, b: string) => new Date((Date.parse(a) + Date.parse(b)) / 2).toISOString().slice(0, 10);
      let generated = 0;
      for (const cls of db.classes) {
        if (!cls.subjectId || !cls.termId || !cls.startDate || today < cls.startDate) continue;
        if (db.grades.some((g) => g.classId === cls.id)) continue;
        const types: GradeType[] = ['diligence', 'periodic'];
        if (today >= mid(cls.startDate, cls.endDate)) types.push('midterm');
        if (today > cls.endDate) types.push('final');
        const members = db.students.filter((st) => !st.deletedAt && st.status === 'studying' && cls.studentIds.includes(st.id));
        for (const st of members) {
          for (const type of types) {
            const score = 4 + (hash(`${st.id}|${cls.id}|${type}`) % 25) / 4; // 4.00 – 10.00, bước 0.25
            db.grades.push({ id: newId(), studentId: st.id, classId: cls.id, subjectId: cls.subjectId, termId: cls.termId, type, score });
            generated++;
          }
        }
      }
      logActivity('Hệ thống', 'nâng cấp dữ liệu', `tạo ${generated} điểm mẫu cho lớp học phần đã bắt đầu (schema v17)`);
    },
  },
];

/** Chạy các migration chưa áp dụng. Trả về số migration đã chạy. */
export function runMigrations(): number {
  let count = 0;
  for (const m of migrations.sort((a, b) => a.version - b.version)) {
    if (m.version <= meta.schemaVersion) continue;
    console.log(`Migration v${m.version}: ${m.name}`);
    m.up();
    meta.schemaVersion = m.version;
    count++;
  }
  return count;
}
