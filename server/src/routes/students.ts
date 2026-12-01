import express, { Router } from 'express';
import { PERMISSIONS as P, type StudentQuery } from '@sm/shared';
import { requirePermission, type AuthedRequest } from '../auth';
import { handle } from '../errors';
import * as svc from '../services/studentService';
import { exportStudentsXlsx, importStudentsXlsx, importTemplateXlsx } from '../services/studentExcel';

/**
 * Module Quản lý sinh viên — chỉ Admin (quyền students.manage).
 */
export const studentsRouter = Router();
studentsRouter.use(requirePermission(P.STUDENTS_MANAGE));

const actor = (req: AuthedRequest) => req.user!.fullName;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sendXlsx(res: express.Response, buffer: Buffer, filename: string) {
  res.setHeader('Content-Type', XLSX);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

/* ---------- Đọc ---------- */
studentsRouter.get('/', handle((req, res) => res.json(svc.listStudents(req.query as StudentQuery))));
studentsRouter.get('/stats', handle((_req, res) => res.json(svc.getStats())));
studentsRouter.get('/next-code', handle((_req, res) => res.json({ code: svc.nextStudentCode() })));

/* ---------- Excel ---------- */
studentsRouter.get(
  '/export',
  handle(async (req, res) => {
    const items = svc.queryStudents(req.query as StudentQuery);
    const stamp = new Date().toISOString().slice(0, 10);
    sendXlsx(res, await exportStudentsXlsx(items), `danh-sach-sinh-vien-${stamp}.xlsx`);
  }),
);
studentsRouter.get(
  '/import-template',
  handle(async (_req, res) => sendXlsx(res, await importTemplateXlsx(), 'mau-import-sinh-vien.xlsx')),
);
studentsRouter.post(
  '/import',
  express.raw({ type: () => true, limit: '10mb' }),
  handle(async (req: AuthedRequest, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ message: 'Vui lòng chọn file Excel' });
    res.json(await importStudentsXlsx(req.body, actor(req)));
  }),
);

/* ---------- Thao tác hàng loạt ---------- */
studentsRouter.post('/bulk', handle((req: AuthedRequest, res) => res.json(svc.bulkAction(req.body, actor(req)))));

/* ---------- CRUD ---------- */
studentsRouter.post('/', handle((req: AuthedRequest, res) => res.status(201).json(svc.createStudent(req.body, actor(req)))));
studentsRouter.get('/:id', handle((req, res) => res.json(svc.getDetail(req.params.id))));
studentsRouter.put('/:id', handle((req: AuthedRequest, res) => res.json(svc.updateStudent(req.params.id, req.body, actor(req)))));
studentsRouter.delete(
  '/:id',
  handle((req: AuthedRequest, res) => {
    svc.softDelete(req.params.id, actor(req));
    res.status(204).end();
  }),
);

/* ---------- Nghiệp vụ ---------- */
studentsRouter.get('/:id/class-history', handle((req, res) => res.json(svc.getClassHistory(req.params.id))));
studentsRouter.post('/:id/class', handle((req: AuthedRequest, res) => res.json(svc.changeClass(req.params.id, req.body, actor(req)))));
studentsRouter.post('/:id/status', handle((req: AuthedRequest, res) => res.json(svc.changeStatus(req.params.id, req.body, actor(req)))));
studentsRouter.post('/:id/reset-password', handle((req: AuthedRequest, res) => res.json(svc.resetPassword(req.params.id, actor(req)))));
studentsRouter.post(
  '/:id/account-status',
  handle((req: AuthedRequest, res) => res.json(svc.setAccountActive(req.params.id, req.body?.active === true, actor(req)))),
);
