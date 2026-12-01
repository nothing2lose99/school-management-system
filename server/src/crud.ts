import { Router, type Response } from 'express';
import type { Permission } from '@sm/shared';
import { db, logActivity, newId, type Collections } from './db';
import { requirePermission, type AuthedRequest } from './auth';

type Item = { id: string };

interface CrudOptions<T extends Item> {
  collection: keyof Collections;
  label: string;
  read: Permission[];
  write: Permission[];
  /** Trả về thông báo lỗi nếu dữ liệu không hợp lệ */
  validate?: (data: Partial<T>, existing?: T) => string | null;
  describe: (item: T) => string;
  /** Lọc danh sách theo người dùng (vd: sinh viên chỉ thấy dữ liệu của mình) */
  scope?: (req: AuthedRequest, items: T[]) => T[];
  /** Xử lý trước khi lưu */
  transform?: (data: Partial<T>, existing?: T) => Partial<T>;
  /** Kiểm tra ràng buộc trước khi xóa */
  beforeDelete?: (item: T) => string | null;
}

export function createCrudRouter<T extends Item>(opts: CrudOptions<T>) {
  const router = Router();
  const list = () => db[opts.collection] as unknown as T[];
  const actor = (req: AuthedRequest) => req.user?.fullName ?? 'unknown';
  const fail = (res: Response, status: number, message: string) => res.status(status).json({ message });

  router.get('/', requirePermission(...opts.read), (req: AuthedRequest, res) => {
    const items = opts.scope ? opts.scope(req, list()) : list();
    res.json(items);
  });

  router.get('/:id', requirePermission(...opts.read), (req: AuthedRequest, res) => {
    const pool = opts.scope ? opts.scope(req, list()) : list();
    const item = pool.find((x) => x.id === req.params.id);
    if (!item) return fail(res, 404, `Không tìm thấy ${opts.label}`);
    res.json(item);
  });

  router.post('/', requirePermission(...opts.write), (req: AuthedRequest, res) => {
    let data = req.body as Partial<T>;
    const err = opts.validate?.(data);
    if (err) return fail(res, 400, err);
    if (opts.transform) data = opts.transform(data);
    const item = { ...data, id: newId() } as T;
    list().push(item);
    logActivity(actor(req), `thêm ${opts.label}`, opts.describe(item));
    res.status(201).json(item);
  });

  router.put('/:id', requirePermission(...opts.write), (req: AuthedRequest, res) => {
    const items = list();
    const idx = items.findIndex((x) => x.id === req.params.id);
    if (idx < 0) return fail(res, 404, `Không tìm thấy ${opts.label}`);
    let data = req.body as Partial<T>;
    const err = opts.validate?.(data, items[idx]);
    if (err) return fail(res, 400, err);
    if (opts.transform) data = opts.transform(data, items[idx]);
    items[idx] = { ...items[idx], ...data, id: items[idx].id };
    logActivity(actor(req), `cập nhật ${opts.label}`, opts.describe(items[idx]));
    res.json(items[idx]);
  });

  router.delete('/:id', requirePermission(...opts.write), (req: AuthedRequest, res) => {
    const items = list();
    const idx = items.findIndex((x) => x.id === req.params.id);
    if (idx < 0) return fail(res, 404, `Không tìm thấy ${opts.label}`);
    const err = opts.beforeDelete?.(items[idx]);
    if (err) return fail(res, 409, err);
    const [removed] = items.splice(idx, 1);
    logActivity(actor(req), `xóa ${opts.label}`, opts.describe(removed));
    res.status(204).end();
  });

  return router;
}
