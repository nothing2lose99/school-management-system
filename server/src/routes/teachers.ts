import express, { Router } from 'express';
import { PERMISSIONS as P, type TeacherQuery } from '@sm/shared';
import { requirePermission, type AuthedRequest } from '../auth';
import { handle } from '../errors';
import * as svc from '../services/teacherService';
import { exportTeachersXlsx, importTeachersXlsx, teacherTemplateXlsx } from '../services/teacherExcel';

/**
 * Module Quản lý giáo viên — chỉ Admin (quyền teachers.manage).
 */
export const teachersRouter = Router();
teachersRouter.use(requirePermission(P.TEACHERS_MANAGE));

const actor = (req: AuthedRequest) => req.user!.fullName;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sendXlsx(res: express.Response, buffer: Buffer, filename: string) {
  res.setHeader('Content-Type', XLSX);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

/* ---------- Đọc ---------- */
teachersRouter.get('/', handle((req, res) => res.json(svc.listTeachers(req.query as TeacherQuery))));
teachersRouter.get('/options', handle((_req, res) => res.json(svc.teacherOptions())));
teachersRouter.get('/next-code', handle((_req, res) => res.json({ code: svc.nextTeacherCode() })));

/* ---------- Excel ---------- */
teachersRouter.get(
  '/export',
  handle(async (req, res) => {
    const stamp = new Date().toISOString().slice(0, 10);
    sendXlsx(res, await exportTeachersXlsx(svc.queryTeachers(req.query as TeacherQuery)), `danh-sach-giao-vien-${stamp}.xlsx`);
  }),
);
teachersRouter.get('/import-template', handle(async (_req, res) => sendXlsx(res, await teacherTemplateXlsx(), 'mau-import-giao-vien.xlsx')));
teachersRouter.post(
  '/import',
  express.raw({ type: () => true, limit: '10mb' }),
  handle(async (req: AuthedRequest, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ message: 'Vui lòng chọn file Excel' });
    res.json(await importTeachersXlsx(req.body, actor(req)));
  }),
);

/* ---------- Hàng loạt ---------- */
teachersRouter.post('/bulk', handle((req: AuthedRequest, res) => res.json(svc.bulkAction(req.body, actor(req)))));

/* ---------- CRUD ---------- */
teachersRouter.post('/', handle((req: AuthedRequest, res) => res.status(201).json(svc.createTeacher(req.body, actor(req)))));
teachersRouter.get('/:id', handle((req, res) => res.json(svc.getDetail(req.params.id))));
teachersRouter.put('/:id', handle((req: AuthedRequest, res) => res.json(svc.updateTeacher(req.params.id, req.body, actor(req)))));
teachersRouter.delete(
  '/:id',
  handle((req: AuthedRequest, res) => {
    svc.softDelete(req.params.id, actor(req));
    res.status(204).end();
  }),
);

/* ---------- Nghiệp vụ ---------- */
teachersRouter.get('/:id/classes', handle((req, res) => res.json(svc.getClassLoads(req.params.id))));
teachersRouter.put('/:id/homeroom', handle((req: AuthedRequest, res) => res.json(svc.setHomeroom(req.params.id, req.body, actor(req)))));
teachersRouter.post('/:id/status', handle((req: AuthedRequest, res) => res.json(svc.changeStatus(req.params.id, req.body, actor(req)))));
teachersRouter.post('/:id/reset-password', handle((req: AuthedRequest, res) => res.json(svc.resetPassword(req.params.id, actor(req)))));
teachersRouter.post(
  '/:id/account-status',
  handle((req: AuthedRequest, res) => res.json(svc.setAccountActive(req.params.id, req.body?.active === true, actor(req)))),
);
