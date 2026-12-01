import { useMemo } from 'react';
import { Box, Paper, Typography, alpha } from '@mui/material';
import {
  MAX_PERIOD,
  PERIOD_SHIFTS,
  TIMETABLE_DAYS,
  dayLabel,
  formatClock,
  periodRangeLabel,
  periodStartTime,
  sessionEndPeriod,
  type TimetableViewEntry,
} from '@sm/shared';
import { addDays, isoDate, shortDate, sessionColor } from './timetableUtils';

const ROW_H = 34;
const BODY_H = ROW_H * MAX_PERIOD;

interface Props {
  entries: TimetableViewEntry[];
  /** Thứ 2 của tuần đang xem — có thì hiển thị ngày và chỉ hiện buổi học trong thời gian của lớp */
  weekStart?: Date;
  onEntryClick?: (entry: TimetableViewEntry, date?: Date) => void;
  /** Click vào ô trống (admin thêm buổi học) */
  onSlotClick?: (day: number, period: number) => void;
}

interface Placed {
  entry: TimetableViewEntry;
  lane: number;
  lanes: number;
}

/** Xếp các buổi học chồng giờ cạnh nhau (theo cụm giao nhau) */
function layoutDay(entries: TimetableViewEntry[]): Placed[] {
  const sorted = [...entries].sort((a, b) => a.startPeriod - b.startPeriod || b.periodCount - a.periodCount);
  const result: Placed[] = [];
  let cluster: Placed[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;
  const flush = () => {
    cluster.forEach((p) => (p.lanes = laneEnds.length));
    result.push(...cluster);
    cluster = [];
    laneEnds = [];
  };
  for (const e of sorted) {
    if (cluster.length && e.startPeriod > clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end < e.startPeriod);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = sessionEndPeriod(e);
    clusterEnd = Math.max(cluster.length ? clusterEnd : 0, sessionEndPeriod(e));
    cluster.push({ entry: e, lane, lanes: 1 });
  }
  flush();
  return result;
}

export default function TimetableGrid({ entries, weekStart, onEntryClick, onSlotClick }: Props) {
  const today = isoDate(new Date());
  const days = useMemo(
    () =>
      TIMETABLE_DAYS.map((d, i) => {
        const date = weekStart ? addDays(weekStart, i) : undefined;
        const iso = date ? isoDate(date) : undefined;
        const list = entries.filter(
          (e) => e.dayOfWeek === d && (!iso || ((!e.classStartDate || e.classStartDate <= iso) && (!e.classEndDate || iso <= e.classEndDate))),
        );
        return { day: d, date, iso, placed: layoutDay(list) };
      }),
    [entries, weekStart],
  );

  const columns = `78px repeat(${TIMETABLE_DAYS.length}, minmax(112px, 1fr))`;
  const lineColor = 'divider';

  return (
    <Paper sx={{ overflowX: 'auto' }}>
      <Box sx={{ minWidth: 78 + 112 * TIMETABLE_DAYS.length }}>
        {/* Header */}
        <Box sx={{ display: 'grid', gridTemplateColumns: columns, borderBottom: 1, borderColor: lineColor, position: 'sticky', top: 0 }}>
          <Box sx={{ p: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Typography fontSize={12.5} fontWeight={600} color="text.secondary">
              Tiết
            </Typography>
          </Box>
          {days.map(({ day, date, iso }) => {
            const isToday = iso === today;
            return (
              <Box key={day} sx={{ py: 1, px: 0.5, textAlign: 'center', borderLeft: 1, borderColor: lineColor, bgcolor: isToday ? 'primary.light' : undefined }}>
                <Typography fontSize={13.5} fontWeight={700} color={isToday ? 'primary.main' : 'text.primary'}>
                  {dayLabel(day)}
                </Typography>
                {date && (
                  <Typography fontSize={12} color={isToday ? 'primary.main' : 'text.secondary'}>
                    {shortDate(date)}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Box>

        {/* Body */}
        <Box sx={{ display: 'grid', gridTemplateColumns: columns }}>
          {/* Cột tiết: buổi (Sáng/Chiều/Tối) + số tiết + giờ */}
          <Box sx={{ position: 'relative', height: BODY_H }}>
            {PERIOD_SHIFTS.map((s) => (
              <Box
                key={s.key}
                sx={{
                  position: 'absolute',
                  top: (s.from - 1) * ROW_H,
                  height: (s.to - s.from + 1) * ROW_H,
                  left: 0,
                  width: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderBottom: 1,
                  borderColor: lineColor,
                  bgcolor: (t) => alpha(t.palette.primary.main, s.key === 'morning' ? 0.04 : s.key === 'afternoon' ? 0.08 : 0.13),
                }}
              >
                <Typography fontSize={11.5} fontWeight={700} color="primary.main" sx={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', letterSpacing: 1 }}>
                  {s.label.toUpperCase()}
                </Typography>
              </Box>
            ))}
            {Array.from({ length: MAX_PERIOD }, (_, i) => i + 1).map((p) => (
              <Box
                key={p}
                sx={{
                  position: 'absolute',
                  top: (p - 1) * ROW_H,
                  height: ROW_H,
                  left: 22,
                  right: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderBottom: 1,
                  borderColor: lineColor,
                  lineHeight: 1.1,
                }}
              >
                <Typography fontSize={12.5} fontWeight={700} lineHeight={1.1}>
                  {p}
                </Typography>
                <Typography fontSize={10.5} color="text.secondary" lineHeight={1.1}>
                  {periodStartTime(p)}
                </Typography>
              </Box>
            ))}
          </Box>

          {days.map(({ day, date, iso, placed }) => (
            <Box
              key={day}
              sx={{
                position: 'relative',
                height: BODY_H,
                borderLeft: 1,
                borderColor: lineColor,
                bgcolor: iso === today ? (t) => alpha(t.palette.primary.main, 0.03) : undefined,
              }}
            >
              {/* Ô trống theo tiết */}
              {Array.from({ length: MAX_PERIOD }, (_, i) => i + 1).map((p) => {
                const shiftEnd = PERIOD_SHIFTS.some((s) => s.to === p);
                return (
                  <Box
                    key={p}
                    onClick={onSlotClick ? () => onSlotClick(day, p) : undefined}
                    sx={{
                      position: 'absolute',
                      top: (p - 1) * ROW_H,
                      height: ROW_H,
                      left: 0,
                      right: 0,
                      borderBottom: shiftEnd ? 2 : 1,
                      borderColor: shiftEnd ? 'grey.300' : lineColor,
                      ...(onSlotClick && {
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'action.hover' },
                        '&:hover::after': { content: '"+"', position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'text.disabled', fontSize: 16 },
                      }),
                    }}
                  />
                );
              })}

              {/* Buổi học */}
              {placed.map(({ entry: e, lane, lanes }) => {
                const color = sessionColor(e.subjectId);
                return (
                  <Box
                    key={e.id}
                    role={onEntryClick ? 'button' : undefined}
                    tabIndex={onEntryClick ? 0 : undefined}
                    onClick={onEntryClick ? () => onEntryClick(e, date) : undefined}
                    onKeyDown={onEntryClick ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && onEntryClick(e, date) : undefined}
                    title={`${e.subjectName} · ${e.className} · Tiết ${periodRangeLabel(e)}`}
                    sx={{
                      position: 'absolute',
                      top: (e.startPeriod - 1) * ROW_H + 2,
                      height: e.periodCount * ROW_H - 4,
                      left: `calc(${(lane / lanes) * 100}% + 3px)`,
                      width: `calc(${100 / lanes}% - 6px)`,
                      bgcolor: alpha(color, 0.13),
                      borderLeft: `3px solid ${color}`,
                      borderRadius: 1.5,
                      px: 0.75,
                      py: 0.5,
                      overflow: 'hidden',
                      cursor: onEntryClick ? 'pointer' : 'default',
                      transition: 'box-shadow .15s, transform .15s',
                      '&:hover': onEntryClick ? { boxShadow: 3, bgcolor: alpha(color, 0.2) } : undefined,
                      '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: 1 },
                    }}
                  >
                    <Typography
                      fontSize={12.5}
                      fontWeight={700}
                      lineHeight={1.25}
                      sx={{ color, display: '-webkit-box', WebkitLineClamp: e.periodCount > 2 ? 2 : 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                    >
                      {e.subjectName}
                    </Typography>
                    <Typography fontSize={12} fontWeight={600} color="text.primary" noWrap lineHeight={1.4}>
                      {e.className}
                    </Typography>
                    {e.periodCount >= 3 && (
                      <Typography fontSize={11} color="text.secondary" noWrap>
                        Tiết {periodRangeLabel(e)} · {formatClock(e.startTime)}
                      </Typography>
                    )}
                  </Box>
                );
              })}
            </Box>
          ))}
        </Box>
      </Box>
    </Paper>
  );
}
