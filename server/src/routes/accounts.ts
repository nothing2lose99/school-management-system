import { Router } from 'express';
import { PERMISSIONS as P, ROLES, ROLE_PERMISSIONS, type Role } from '@sm/shared';
import { db, hashPassword, logActivity, newId } from '../db';
import { requirePermission, toPublicUser, type AuthedRequest } from '../auth';

/** Quản lý tài khoản & phân quyền (chỉ Admin) */
export const accountsRouter = Router();
accountsRouter.use(requirePermission(P.ACCOUNTS_MANAGE));

accountsRouter.get('/roles', (_req, res) => {
  res.json(ROLES.map((r) => ({ role: r, permissions: ROLE_PERMISSIONS[r] })));
});

accountsRouter.get('/', (_req, res) => {
  res.json(db.users.map(toPublicUser));
});

accountsRouter.post('/', (req: AuthedRequest, res) => {
  const { username, fullName, role, password, profileId } = req.body as {
    username?: string;
    fullName?: string;
    role?: Role;
    password?: string;
    profileId?: string;
  };
  if (!username || !fullName || !role || !password) return res.status(400).json({ message: 'Vui lòng nhập đủ thông tin' });
  if (!ROLES.includes(role)) return res.status(400).json({ message: 'Vai trò không hợp lệ' });
  if (password.length < 6) return res.status(400).json({ message: 'Mật khẩu tối thiểu 6 ký tự' });
  if (db.users.some((u) => u.username === username)) return res.status(400).json({ message: 'Tên đăng nhập đã tồn tại' });

  const user = {
    id: newId(),
    username,
    fullName,
    role,
    active: true,
    profileId: profileId || undefined,
    passwordHash: hashPassword(password),
  };
  db.users.push(user);
  logActivity(req.user!.fullName, 'tạo tài khoản', `${username} (${role})`);
  res.status(201).json(toPublicUser(user));
});

accountsRouter.put('/:id', (req: AuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
  const { fullName, role, active, password, profileId } = req.body as {
    fullName?: string;
    role?: Role;
    active?: boolean;
    password?: string;
    profileId?: string;
  };
  const isSelf = user.id === req.user!.id;
  if (isSelf && (role && role !== user.role)) return res.status(400).json({ message: 'Không thể tự đổi vai trò của mình' });
  if (isSelf && active === false) return res.status(400).json({ message: 'Không thể tự khóa tài khoản của mình' });
  if (role && !ROLES.includes(role)) return res.status(400).json({ message: 'Vai trò không hợp lệ' });
  if (password && password.length < 6) return res.status(400).json({ message: 'Mật khẩu tối thiểu 6 ký tự' });

  if (fullName) user.fullName = fullName;
  if (role) user.role = role;
  if (typeof active === 'boolean') user.active = active;
  if (password) user.passwordHash = hashPassword(password);
  if (profileId !== undefined) user.profileId = profileId || undefined;
  logActivity(req.user!.fullName, 'cập nhật tài khoản', user.username);
  res.json(toPublicUser(user));
});

accountsRouter.delete('/:id', (req: AuthedRequest, res) => {
  const idx = db.users.findIndex((u) => u.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
  if (db.users[idx].id === req.user!.id) return res.status(400).json({ message: 'Không thể xóa tài khoản đang đăng nhập' });
  const [removed] = db.users.splice(idx, 1);
  logActivity(req.user!.fullName, 'xóa tài khoản', removed.username);
  res.status(204).end();
});
