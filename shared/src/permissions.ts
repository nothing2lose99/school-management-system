/**
 * Single source of truth for roles & permissions.
 * Used by the server (route guards) and the client (sidebar, route guards).
 */

export const ROLES = ['admin', 'teacher', 'student'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',

  // Quản lý nhân sự
  STUDENTS_MANAGE: 'students.manage',
  TEACHERS_MANAGE: 'teachers.manage',

  // Quản lý đào tạo
  CLASSES_MANAGE: 'classes.manage',
  CLASSES_VIEW: 'classes.view',
  SUBJECTS_MANAGE: 'subjects.manage',
  SUBJECTS_VIEW: 'subjects.view',
  ACADEMIC_VIEW: 'academic.view',
  TIMETABLE_MANAGE: 'timetable.manage',
  TIMETABLE_VIEW: 'timetable.view',

  // Quản lý học tập
  ATTENDANCE_MANAGE: 'attendance.manage', // admin: toàn trường
  ATTENDANCE_TAKE: 'attendance.take', // teacher: điểm danh lớp mình dạy
  ATTENDANCE_VIEW_OWN: 'attendance.view_own', // student
  GRADES_MANAGE: 'grades.manage', // admin: toàn trường
  GRADES_ENTER: 'grades.enter', // teacher
  GRADES_VIEW_OWN: 'grades.view_own', // student

  // Quản trị
  ACCOUNTS_MANAGE: 'accounts.manage',

  // Thông báo giữa giáo viên & sinh viên (Admin KHÔNG có quyền)
  NOTIFICATIONS_SEND: 'notifications.send',
  NOTIFICATIONS_VIEW: 'notifications.view',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: [
    P.DASHBOARD_VIEW,
    P.STUDENTS_MANAGE,
    P.TEACHERS_MANAGE,
    P.CLASSES_MANAGE,
    P.CLASSES_VIEW,
    P.SUBJECTS_MANAGE,
    P.SUBJECTS_VIEW,
    P.ACADEMIC_VIEW,
    P.TIMETABLE_MANAGE,
    P.TIMETABLE_VIEW,
    P.ATTENDANCE_MANAGE,
    P.GRADES_MANAGE,
    P.ACCOUNTS_MANAGE,
    // Đã loại bỏ: notifications, reports & analytics, system settings
  ],
  teacher: [
    P.DASHBOARD_VIEW,
    P.CLASSES_VIEW,
    P.SUBJECTS_VIEW,
    P.ACADEMIC_VIEW,
    P.TIMETABLE_VIEW,
    P.ATTENDANCE_TAKE,
    P.GRADES_ENTER,
    P.NOTIFICATIONS_SEND,
    P.NOTIFICATIONS_VIEW,
  ],
  student: [
    P.DASHBOARD_VIEW,
    P.ACADEMIC_VIEW,
    P.TIMETABLE_VIEW,
    P.ATTENDANCE_VIEW_OWN,
    P.GRADES_VIEW_OWN,
    P.NOTIFICATIONS_VIEW,
  ],
};

export function hasPermission(role: Role | undefined | null, ...required: Permission[]): boolean {
  if (!role) return false;
  const granted = ROLE_PERMISSIONS[role];
  return required.every((p) => granted.includes(p));
}

export function hasAnyPermission(role: Role | undefined | null, ...required: Permission[]): boolean {
  if (!role) return false;
  const granted = ROLE_PERMISSIONS[role];
  return required.some((p) => granted.includes(p));
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Quản trị viên',
  teacher: 'Giáo viên',
  student: 'Sinh viên',
};
