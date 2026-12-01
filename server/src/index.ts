import express from 'express';
import cors from 'cors';
import { validatePassword } from '@sm/shared';
import { db, hashPassword, initDatabase, isLegacyHash, logActivity, saveDatabaseNow, scheduleSave, verifyPassword } from './db';
import { runMigrations } from './migrations';
import { authenticate, requirePasswordChanged, signToken, toPublicUser, type AuthedRequest } from './auth';
import { academicYearsRouter, classesRouter, homeClassesRouter, subjectsRouter, timetableRouter } from './routes/resources';
import { teachersRouter } from './routes/teachers';
import { studentsRouter } from './routes/students';
import { attendanceRouter, gradesRouter } from './routes/learning';
import { accountsRouter } from './routes/accounts';
import { notificationsRouter } from './routes/notifications';
import { dashboardRouter } from './routes/dashboard';

initDatabase(runMigrations);

const app = express();
// CORS_ORIGIN: danh sách origin cho phép, cách nhau bởi dấu phẩy (vd. https://nothing2lose99.github.io). Bỏ trống = cho phép tất cả.
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
    exposedHeaders: ['Content-Disposition'], // để client đọc được tên file khi tải xuống (khác domain)
  }),
);
app.use(express.json({ limit: '5mb' })); // đủ cho ảnh đại diện (đã thu nhỏ ở client)

// Tự lưu dữ liệu ra file local sau mỗi thao tác ghi thành công
app.use((req, res, next) => {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 400) scheduleSave();
    });
  }
  next();
});

/* ---------- Auth ---------- */
/** Đăng nhập bằng tên đăng nhập hoặc email */
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const login = (username ?? '').trim().toLowerCase();
  const user = db.users.find((u) => u.username.toLowerCase() === login || (!!u.email && u.email.toLowerCase() === login));
  if (!user || !verifyPassword(password ?? '', user.passwordHash)) {
    return res.status(401).json({ message: 'Sai tên đăng nhập hoặc mật khẩu' });
  }
  if (!user.active) return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
  // Nâng cấp hash cũ (sha256) sang scrypt khi đăng nhập thành công
  if (isLegacyHash(user.passwordHash)) user.passwordHash = hashPassword(password!);
  user.lastLoginAt = new Date().toISOString();
  res.json({ token: signToken(user), user: toPublicUser(user) });
});

app.get('/api/auth/me', authenticate, (req: AuthedRequest, res) => {
  res.json(toPublicUser(req.user!));
});

/** Đổi mật khẩu (bắt buộc ở lần đăng nhập đầu với tài khoản được cấp) */
app.post('/api/auth/change-password', authenticate, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  const user = req.user!;
  if (!verifyPassword(currentPassword ?? '', user.passwordHash)) {
    return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng', fieldErrors: { currentPassword: 'Mật khẩu hiện tại không đúng' } });
  }
  const err = validatePassword(newPassword ?? '');
  if (err) return res.status(400).json({ message: err, fieldErrors: { newPassword: err } });
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: 'Mật khẩu mới phải khác mật khẩu hiện tại', fieldErrors: { newPassword: 'Phải khác mật khẩu hiện tại' } });
  }
  user.passwordHash = hashPassword(newPassword!);
  user.mustChangePassword = false;
  logActivity(user.fullName, 'đổi mật khẩu', user.username);
  res.json(toPublicUser(user));
});

/* ---------- Protected API ---------- */
const api = express.Router();
api.use(authenticate, requirePasswordChanged);

api.use('/dashboard', dashboardRouter);

// Quản lý nhân sự
api.use('/students', studentsRouter);
api.use('/teachers', teachersRouter);

// Quản lý đào tạo
api.use('/classes', classesRouter);
api.use('/subjects', subjectsRouter);
api.use('/academic-years', academicYearsRouter);
api.use('/timetable', timetableRouter);
api.use('/home-classes', homeClassesRouter);

// Quản lý học tập
api.use('/attendance', attendanceRouter);
api.use('/grades', gradesRouter);

// Quản trị
api.use('/accounts', accountsRouter);

// Thông báo GV <-> SV (dùng chung cho Teacher & Student, Admin không có quyền)
api.use('/notifications', notificationsRouter);

app.use('/api', api);

app.use('/api', (_req, res) => res.status(404).json({ message: 'API không tồn tại' }));

const PORT = Number(process.env.PORT ?? 4000);
app.listen(PORT, () => {
  console.log(`API server: http://localhost:${PORT}`);
});

// Lưu lần cuối khi tắt server
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    try {
      saveDatabaseNow();
    } finally {
      process.exit(0);
    }
  });
}
