/** Tiện ích ngày/tuần cho thời khóa biểu (tính theo giờ địa phương) */

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Thứ 2 của tuần chứa ngày `d` */
export const mondayOf = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (x.getDay() + 6) % 7; // CN=6, T2=0
  return addDays(x, -offset);
};

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const shortDate = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
export const fullDate = (d: Date) => `${shortDate(d)}/${d.getFullYear()}`;
export const isoToVn = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');

/** "2026-11-30" → Date (giờ địa phương) */
export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Buổi học diễn ra trong tuần bắt đầu từ `weekStart` (theo thời gian học của lớp học phần) */
export function entriesInWeek<T extends { dayOfWeek: number; classStartDate: string; classEndDate: string }>(entries: T[], weekStart: Date): T[] {
  return entries.filter((e) => {
    const iso = isoDate(addDays(weekStart, e.dayOfWeek - 2));
    return (!e.classStartDate || e.classStartDate <= iso) && (!e.classEndDate || iso <= e.classEndDate);
  });
}

const COLORS = ['#3b5bdb', '#0c8599', '#2b8a3e', '#e67700', '#c2255c', '#7048e8', '#1971c2', '#5f3dc4', '#d9480f', '#087f5b'];

/** Màu cố định theo môn học */
export function sessionColor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}
