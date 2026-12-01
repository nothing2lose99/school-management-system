import { GRADE_TYPE_LABELS, GRADE_WEIGHTS, weightedAverage, type AttendanceStatus } from '@sm/shared';

/* Cột điểm, hệ số, cách tính trung bình: định nghĩa ở @sm/shared (dùng chung với server) */
export { GRADE_TYPE_LABELS, GRADE_WEIGHTS, weightedAverage };

export const ATTENDANCE_LABELS: Record<AttendanceStatus, { label: string; color: 'success' | 'error' | 'warning' | 'info' }> = {
  present: { label: 'Có mặt', color: 'success' },
  late: { label: 'Đi muộn', color: 'warning' },
  excused: { label: 'Vắng có phép', color: 'info' },
  absent: { label: 'Vắng không phép', color: 'error' },
};

export const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
