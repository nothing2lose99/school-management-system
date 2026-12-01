import { Router } from 'express';
import { PERMISSIONS as P } from '@sm/shared';
import { db, newId } from '../db';
import { requirePermission, type AuthedRequest } from '../auth';
import { currentStudent, currentTeacherId, sectionIdsOfStudent, teacherClassIds } from '../scope';

/**
 * Thông báo giữa Giáo viên -> Sinh viên.
 * Admin không có quyền NOTIFICATIONS_* nên bị chặn 403 ở đây.
 */
export const notificationsRouter = Router();

notificationsRouter.get('/', requirePermission(P.NOTIFICATIONS_VIEW), (req: AuthedRequest, res) => {
  const tid = currentTeacherId(req);
  const st = currentStudent(req);
  let rows = db.notifications;
  if (tid) rows = rows.filter((n) => n.senderId === req.user!.id || teacherClassIds(tid).has(n.classId));
  else if (st) {
    // Thông báo gửi tới các lớp học phần sinh viên đang học
    const sections = sectionIdsOfStudent(st.id);
    rows = rows.filter((n) => sections.has(n.classId));
  }
  else rows = [];

  const withSender = rows
    .map((n) => ({
      ...n,
      senderName: db.users.find((u) => u.id === n.senderId)?.fullName ?? 'Không rõ',
      className: db.classes.find((c) => c.id === n.classId)?.name ?? '',
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(withSender);
});

notificationsRouter.post('/', requirePermission(P.NOTIFICATIONS_SEND), (req: AuthedRequest, res) => {
  const { classId, title, content } = req.body as { classId?: string; title?: string; content?: string };
  if (!classId || !title?.trim() || !content?.trim()) return res.status(400).json({ message: 'Vui lòng nhập đủ thông tin' });
  const tid = currentTeacherId(req);
  if (!tid || !teacherClassIds(tid).has(classId)) return res.status(403).json({ message: 'Bạn không dạy lớp này' });
  const n = { id: newId(), senderId: req.user!.id, classId, title: title.trim(), content: content.trim(), createdAt: new Date().toISOString() };
  db.notifications.push(n);
  res.status(201).json(n);
});
