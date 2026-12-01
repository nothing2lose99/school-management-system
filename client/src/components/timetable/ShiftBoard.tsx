import { useMemo } from 'react';
import { Box, Paper, Typography, alpha } from '@mui/material';
import { Plus } from 'lucide-react';
import {
  PERIOD_SHIFTS,
  TIMETABLE_DAYS,
  dayLabel,
  formatClock,
  periodRangeLabel,
  type TimetableViewEntry,
} from '@sm/shared';
import { addDays, isoDate, shortDate, sessionColor } from './timetableUtils';

interface Props {
  entries: TimetableViewEntry[];
  /** Thứ 2 của tuần đang xem — có thì hiển thị ngày cụ thể và chỉ hiện buổi học trong thời gian học của lớp */
  weekStart?: Date;
  onEntryClick?: (entry: TimetableViewEntry, date?: Date) => void;
  /** Thêm buổi học vào ô (thứ, tiết đầu của buổi) */
  onAdd?: (day: number, period: number) => void;
}

const DAY_MIN = 136;
const HEAD_W = 64;

/** Buổi học thuộc ca nào: theo tiết bắt đầu */
const shiftOf = (e: TimetableViewEntry) => PERIOD_SHIFTS.find((s) => e.startPeriod >= s.from && e.startPeriod <= s.to)!;

/** Buổi học có diễn ra vào ngày `iso` không (trong thời gian học của lớp học phần) */
const runsOn = (e: TimetableViewEntry, iso?: string) =>
  !iso || ((!e.classStartDate || e.classStartDate <= iso) && (!e.classEndDate || iso <= e.classEndDate));

/**
 * Bảng Tuần × Buổi cho Admin: hàng = Sáng / Chiều / Tối, cột = Thứ 2 → Chủ nhật (kèm ngày cụ thể).
 * Mỗi ô liệt kê các buổi học (xếp theo giờ), ô tự giãn chiều cao nên nhiều môn cùng giờ vẫn đọc rõ.
 */
export default function ShiftBoard({ entries, weekStart, onEntryClick, onAdd }: Props) {
  const today = isoDate(new Date());
  const days = useMemo(
    () =>
      TIMETABLE_DAYS.map((d, i) => {
        const date = weekStart ? addDays(weekStart, i) : undefined;
        return { day: d, date, iso: date ? isoDate(date) : undefined };
      }),
    [weekStart],
  );

  const cells = useMemo(() => {
    const map = new Map<string, TimetableViewEntry[]>();
    for (const e of entries) {
      const iso = days.find((x) => x.day === e.dayOfWeek)?.iso;
      if (!runsOn(e, iso)) continue;
      const key = `${shiftOf(e).key}-${e.dayOfWeek}`;
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startPeriod - b.startPeriod || a.startTime.localeCompare(b.startTime) || a.className.localeCompare(b.className));
    }
    return map;
  }, [entries, days]);

  const countOn = (day: number) => PERIOD_SHIFTS.reduce((n, s) => n + (cells.get(`${s.key}-${day}`)?.length ?? 0), 0);
  const columns = `${HEAD_W}px repeat(${TIMETABLE_DAYS.length}, minmax(${DAY_MIN}px, 1fr))`;

  return (
    <Paper sx={{ overflowX: 'auto' }}>
      <Box sx={{ minWidth: HEAD_W + DAY_MIN * TIMETABLE_DAYS.length, display: 'grid', gridTemplateColumns: columns }}>
        {/* Header: Thứ + ngày */}
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }} />
        {days.map(({ day: d, date, iso }) => {
          const count = countOn(d);
          const isToday = iso === today;
          return (
            <Box
              key={d}
              sx={{ py: 1, textAlign: 'center', borderBottom: 1, borderLeft: 1, borderColor: 'divider', bgcolor: isToday ? 'primary.light' : undefined }}
            >
              <Typography fontSize={14} fontWeight={700} color={isToday ? 'primary.main' : 'text.primary'}>
                {dayLabel(d)}
                {date && (
                  <Typography component="span" fontSize={13} fontWeight={600} color={isToday ? 'primary.main' : 'text.secondary'} ml={0.75}>
                    {shortDate(date)}
                  </Typography>
                )}
              </Typography>
              <Typography fontSize={11.5} color={isToday ? 'primary.main' : 'text.secondary'}>
                {isToday ? 'Hôm nay · ' : ''}
                {count ? `${count} buổi học` : 'Không có buổi học'}
              </Typography>
            </Box>
          );
        })}

        {PERIOD_SHIFTS.map((s, si) => {
          const last = si === PERIOD_SHIFTS.length - 1;
          return [
            <Box
              key={`h-${s.key}`}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.25,
                px: 0.5,
                py: 1.5,
                borderBottom: last ? 0 : 1,
                borderColor: 'divider',
                bgcolor: (t) => alpha(t.palette.primary.main, s.key === 'morning' ? 0.05 : s.key === 'afternoon' ? 0.09 : 0.14),
              }}
            >
              <Typography fontSize={13} fontWeight={700} color="primary.main">
                {s.label}
              </Typography>
              <Typography fontSize={11} color="text.secondary" textAlign="center" lineHeight={1.3}>
                Tiết {s.from}-{s.to}
              </Typography>
            </Box>,
            ...days.map(({ day: d, date, iso }) => {
              const list = cells.get(`${s.key}-${d}`) ?? [];
              return (
                <Box
                  key={`${s.key}-${d}`}
                  sx={{
                    p: 0.75,
                    minHeight: 64,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.75,
                    borderLeft: 1,
                    borderBottom: last ? 0 : 1,
                    borderColor: 'divider',
                    bgcolor: iso === today ? (t) => alpha(t.palette.primary.main, 0.03) : undefined,
                    '&:hover .add-btn': { opacity: 1 },
                  }}
                >
                  {list.map((e) => (
                    <SessionCard key={e.id} entry={e} onClick={onEntryClick ? (x) => onEntryClick(x, date) : undefined} />
                  ))}
                  {onAdd && (
                    <Box
                      component="button"
                      type="button"
                      className="add-btn"
                      onClick={() => onAdd(d, s.from)}
                      aria-label={`Thêm buổi học ${dayLabel(d)} buổi ${s.label.toLowerCase()}`}
                      sx={{
                        mt: 'auto',
                        flexGrow: list.length ? 0 : 1,
                        minHeight: 28,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.5,
                        border: '1px dashed',
                        borderColor: 'divider',
                        borderRadius: 1.5,
                        bgcolor: 'transparent',
                        color: 'text.secondary',
                        fontSize: 12.5,
                        fontFamily: 'inherit',
                        cursor: 'pointer',
                        opacity: { xs: 1, md: 0 },
                        transition: 'opacity .15s, background-color .15s',
                        '&:hover': { bgcolor: 'action.hover', color: 'primary.main', borderColor: 'primary.main' },
                        '&:focus-visible': { opacity: 1, outline: '2px solid', outlineColor: 'primary.main' },
                      }}
                    >
                      <Plus size={14} /> Thêm
                    </Box>
                  )}
                </Box>
              );
            }),
          ];
        })}
      </Box>
    </Paper>
  );
}

function SessionCard({ entry: e, onClick }: { entry: TimetableViewEntry; onClick?: (e: TimetableViewEntry) => void }) {
  const color = sessionColor(e.subjectId);
  return (
    <Box
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick ? () => onClick(e) : undefined}
      onKeyDown={onClick ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && onClick(e) : undefined}
      title={`${e.className} · ${e.homeClassCodes.join(', ')} · ${formatClock(e.startTime)}, tiết ${periodRangeLabel(e)} · ${e.teacherName}`}
      sx={{
        bgcolor: alpha(color, 0.1),
        borderRadius: 1.5,
        px: 1,
        py: 0.6,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'box-shadow .15s, background-color .15s',
        '&:hover': onClick ? { boxShadow: 2, bgcolor: alpha(color, 0.17) } : undefined,
        '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: 1 },
      }}
    >
      <Typography
        fontSize={13}
        fontWeight={700}
        lineHeight={1.3}
        sx={{ color, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {e.className}
      </Typography>
      <Typography
        fontSize={12}
        color="text.secondary"
        lineHeight={1.3}
        sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {e.homeClassCodes.length ? e.homeClassCodes.join(', ') : e.subjectName}
      </Typography>
    </Box>
  );
}
