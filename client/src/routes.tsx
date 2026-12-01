import type { ReactNode } from 'react';
import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  School,
  ShieldCheck,
  SquareUser,
  Users,
  Bell,
  NotebookPen,
  Award,
  type LucideIcon,
} from 'lucide-react';
import { PERMISSIONS as P, type Permission, type Role } from '@sm/shared';

import AdminDashboard from './pages/admin/AdminDashboard';
import StudentsPage from './pages/admin/students/StudentsPage';
import StudentDetailPage from './pages/admin/students/StudentDetailPage';
import TeachersPage from './pages/admin/teachers/TeachersPage';
import TeacherDetailPage from './pages/admin/teachers/TeacherDetailPage';
import ClassesPage from './pages/admin/ClassesPage';
import SubjectsPage from './pages/admin/SubjectsPage';
import TimetableManagePage from './pages/admin/TimetableManagePage';
import AccountsPage from './pages/admin/AccountsPage';
import AttendancePage from './pages/shared/AttendancePage';
import GradesPage from './pages/shared/GradesPage';
import TimetableView from './pages/shared/TimetableView';
import NotificationsPage from './pages/shared/NotificationsPage';
import TeacherDashboard from './pages/teacher/TeacherDashboard';
import StudentDashboard from './pages/student/StudentDashboard';
import MyAttendancePage from './pages/student/MyAttendancePage';
import MyGradesPage from './pages/student/MyGradesPage';

export interface NavItem {
  /** Đường dẫn tương đối so với prefix của role ('' = trang chủ role) */
  path: string;
  label: string;
  icon: LucideIcon;
  perms: Permission[];
  element: ReactNode;
  /** Trang con không hiện trên sidebar (vd: chi tiết), dùng chung quyền với mục cha */
  subRoutes?: { path: string; element: ReactNode }[];
}

export interface NavGroup {
  /** null = mục đứng riêng, không có tiêu đề nhóm */
  title: string | null;
  items: NavItem[];
}

/**
 * Cấu hình Sidebar + Routes theo role.
 * Sidebar và Router cùng đọc từ đây => luôn đồng bộ.
 */
export const NAVIGATION: Record<Role, NavGroup[]> = {
  admin: [
    {
      title: null,
      items: [{ path: '', label: 'Tổng quan', icon: LayoutDashboard, perms: [P.DASHBOARD_VIEW], element: <AdminDashboard /> }],
    },
    {
      title: 'Quản lý nhân sự',
      items: [
        {
          path: 'students',
          label: 'Sinh viên',
          icon: Users,
          perms: [P.STUDENTS_MANAGE],
          element: <StudentsPage />,
          subRoutes: [{ path: ':id', element: <StudentDetailPage /> }],
        },
        {
          path: 'teachers',
          label: 'Giáo viên',
          icon: SquareUser,
          perms: [P.TEACHERS_MANAGE],
          element: <TeachersPage />,
          subRoutes: [{ path: ':id', element: <TeacherDetailPage /> }],
        },
      ],
    },
    {
      title: 'Quản lý đào tạo',
      items: [
        { path: 'classes', label: 'Lớp học', icon: School, perms: [P.CLASSES_MANAGE], element: <ClassesPage /> },
        { path: 'subjects', label: 'Môn học', icon: BookOpen, perms: [P.SUBJECTS_MANAGE], element: <SubjectsPage /> },
        { path: 'timetable', label: 'Thời khóa biểu', icon: CalendarDays, perms: [P.TIMETABLE_MANAGE], element: <TimetableManagePage /> },
      ],
    },
    {
      title: 'Quản lý học tập',
      items: [
        { path: 'attendance', label: 'Điểm danh', icon: CalendarCheck, perms: [P.ATTENDANCE_MANAGE], element: <AttendancePage /> },
        { path: 'grades', label: 'Điểm số', icon: ClipboardList, perms: [P.GRADES_MANAGE], element: <GradesPage /> },
      ],
    },
    {
      title: 'Quản trị',
      items: [
        { path: 'accounts', label: 'Tài khoản & phân quyền', icon: ShieldCheck, perms: [P.ACCOUNTS_MANAGE], element: <AccountsPage /> },
      ],
    },
  ],

  teacher: [
    {
      title: null,
      items: [{ path: '', label: 'Tổng quan', icon: LayoutDashboard, perms: [P.DASHBOARD_VIEW], element: <TeacherDashboard /> }],
    },
    {
      title: 'Giảng dạy',
      items: [
        { path: 'timetable', label: 'Lịch dạy', icon: CalendarDays, perms: [P.TIMETABLE_VIEW], element: <TimetableView /> },
        { path: 'attendance', label: 'Điểm danh', icon: CalendarCheck, perms: [P.ATTENDANCE_TAKE], element: <AttendancePage /> },
        { path: 'grades', label: 'Nhập điểm', icon: NotebookPen, perms: [P.GRADES_ENTER], element: <GradesPage /> },
      ],
    },
    {
      title: 'Liên lạc',
      items: [{ path: 'notifications', label: 'Thông báo', icon: Bell, perms: [P.NOTIFICATIONS_VIEW], element: <NotificationsPage /> }],
    },
  ],

  student: [
    {
      title: null,
      items: [{ path: '', label: 'Tổng quan', icon: LayoutDashboard, perms: [P.DASHBOARD_VIEW], element: <StudentDashboard /> }],
    },
    {
      title: 'Học tập',
      items: [
        { path: 'timetable', label: 'Thời khóa biểu', icon: CalendarDays, perms: [P.TIMETABLE_VIEW], element: <TimetableView /> },
        { path: 'attendance', label: 'Chuyên cần', icon: CalendarCheck, perms: [P.ATTENDANCE_VIEW_OWN], element: <MyAttendancePage /> },
        { path: 'grades', label: 'Kết quả học tập', icon: Award, perms: [P.GRADES_VIEW_OWN], element: <MyGradesPage /> },
      ],
    },
    {
      title: 'Liên lạc',
      items: [{ path: 'notifications', label: 'Thông báo', icon: Bell, perms: [P.NOTIFICATIONS_VIEW], element: <NotificationsPage /> }],
    },
  ],
};
