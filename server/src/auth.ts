import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { hasAnyPermission, type Permission, type Role } from '@sm/shared';
import { db, type UserRecord } from './db';

const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-secret-change-me';

export interface AuthedRequest extends Request {
  user?: UserRecord;
}

export function signToken(user: UserRecord) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '8h' });
}

export function authenticate(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Chưa đăng nhập' });
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; role: Role };
    const user = db.users.find((u) => u.id === payload.sub && u.active);
    if (!user) return res.status(401).json({ message: 'Tài khoản không hợp lệ' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Phiên đăng nhập hết hạn' });
  }
}

/** Chặn mọi API nghiệp vụ cho tới khi người dùng đổi mật khẩu được cấp */
export function requirePasswordChanged(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({ message: 'Vui lòng đổi mật khẩu trước khi tiếp tục', code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  next();
}

/** Cho phép nếu role có ÍT NHẤT MỘT trong các quyền được liệt kê */
export function requirePermission(...perms: Permission[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!hasAnyPermission(req.user?.role, ...perms)) {
      return res.status(403).json({ message: 'Bạn không có quyền truy cập chức năng này' });
    }
    next();
  };
}

export const can = (req: AuthedRequest, ...perms: Permission[]) => hasAnyPermission(req.user?.role, ...perms);

export function toPublicUser(u: UserRecord) {
  const { passwordHash: _omit, ...rest } = u;
  return rest;
}
