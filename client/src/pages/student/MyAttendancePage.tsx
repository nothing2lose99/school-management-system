import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Grid2 as Grid,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  alpha,
} from '@mui/material';
import { AlarmClock, BookOpen, CalendarX2, ShieldAlert } from 'lucide-react';
import {
  ABSENCE_LEVEL_LABELS,
  ABSENCE_LIMIT_PERCENT,
  ABSENCE_WARNING_PERCENT,
  dayLabel,
  periodRangeLabel,
  type AbsenceLevel,
  type SectionAttendanceSummary,
  type StudentAttendanceReport,
} from '@sm/shared';
import { useFetch } from '../../hooks';
import { useLookups } from '../../lookups';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import StatusBadge, { type BadgeTone } from '../../components/StatusBadge';
import { ErrorState } from '../../components/States';
import { isoToVn } from '../../components/timetable/timetableUtils';

const LEVEL_TONE: Record<AbsenceLevel, BadgeTone> = { ok: 'success', warning: 'warning', banned: 'error' };
const LEVEL_COLOR: Record<AbsenceLevel, 'success' | 'warning' | 'error'> = { ok: 'success', warning: 'warning', banned: 'error' };

/** Ô "X" của cột Trễ / Vắng */
function Mark({ color, label }: { color: 'warning' | 'error' | 'info'; label?: string }) {
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 26,
        height: 24,
        px: 0.75,
        borderRadius: 1,
        fontSize: 12.5,
        fontWeight: 700,
        color: `${color}.main`,
        bgcolor: (t) => alpha(t.palette[color].main, 0.12),
      }}
    >
      {label ?? 'X'}
    </Box>
  );
}

const head = { fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap' as const, bgcolor: 'background.default' };
const cellBorder = { borderRight: 1, borderColor: 'divider' };

/**
 * Chuyên cần của sinh viên theo lớp học phần:
 * mỗi lớp liệt kê các buổi đi trễ / vắng và tổng số tiết vắng, tỉ lệ vắng, điều kiện dự thi.
 */
export default function MyAttendancePage() {
  const lk = useLookups();
  const [yearId, setYearId] = useState('');
  const [termId, setTermId] = useState('');

  // Mặc định: năm học / học kỳ hiện tại
  useEffect(() => {
    if (!yearId && lk.currentYear) setYearId(lk.currentYear.id);
    if (!termId && lk.currentTerm) setTermId(lk.currentTerm.id);
  }, [lk.currentYear, lk.currentTerm, yearId, termId]);

  const terms = lk.years.find((y) => y.id === yearId)?.terms ?? [];
  const { data, loading, error, reload } = useFetch<StudentAttendanceReport | null>(termId ? `/attendance/report?termId=${termId}` : null, null);
  const sections = data?.sections ?? [];

  const totals = useMemo(
    () => ({
      absent: sections.reduce((s, x) => s + x.absentPeriods, 0),
      late: sections.reduce((s, x) => s + x.latePeriods, 0),
      warned: sections.filter((x) => x.level !== 'ok').length,
      banned: sections.filter((x) => x.level === 'banned').length,
    }),
    [sections],
  );

  return (
    <Box>
      <PageHeader
        title="Chuyên cần"
        subtitle={`Điểm danh theo lớp học phần · vắng quá ${ABSENCE_LIMIT_PERCENT}% số tiết sẽ không đủ điều kiện dự thi`}
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField
            select
            size="small"
            label="Năm học"
            value={yearId}
            onChange={(e) => {
              setYearId(e.target.value);
              setTermId(lk.years.find((y) => y.id === e.target.value)?.terms[0]?.id ?? '');
            }}
            sx={{ minWidth: 200 }}
          >
            {lk.years.map((y) => (
              <MenuItem key={y.id} value={y.id}>
                {y.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Học kỳ" value={termId} onChange={(e) => setTermId(e.target.value)} sx={{ minWidth: 260 }}>
            {terms.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.name} ({isoToVn(t.startDate)} - {isoToVn(t.endDate)})
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Paper>

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Lớp học phần" value={sections.length} icon={BookOpen} color="#3b5bdb" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Tổng tiết vắng" value={totals.absent} icon={CalendarX2} color="#e03131" loading={loading} hint="Có phép + không phép" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Tiết đi trễ" value={totals.late} icon={AlarmClock} color="#f08c00" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="Lớp cần chú ý"
            value={totals.warned}
            icon={ShieldAlert}
            color={totals.banned ? '#e03131' : '#f59f00'}
            loading={loading}
            hint={totals.banned ? `${totals.banned} lớp không đủ điều kiện dự thi` : `Vắng từ ${ABSENCE_WARNING_PERCENT}% số tiết`}
          />
        </Grid>
      </Grid>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <Paper>
          {loading && <LinearProgress />}
          <TableContainer>
            <Table size="small" sx={{ minWidth: 860, '& td, & th': { borderColor: 'divider' } }}>
              <TableHead>
                <TableRow>
                  <TableCell rowSpan={2} align="center" sx={{ ...head, ...cellBorder, width: 48 }}>
                    STT
                  </TableCell>
                  <TableCell rowSpan={2} sx={{ ...head, ...cellBorder }}>
                    Lớp học phần
                  </TableCell>
                  <TableCell rowSpan={2} align="center" sx={{ ...head, ...cellBorder, width: 72 }}>
                    Số tiết
                  </TableCell>
                  <TableCell colSpan={3} align="center" sx={{ ...head, ...cellBorder }}>
                    Thời gian học
                  </TableCell>
                  <TableCell colSpan={2} align="center" sx={head}>
                    Điểm danh
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell align="center" sx={{ ...head, ...cellBorder }}>
                    Ngày
                  </TableCell>
                  <TableCell align="center" sx={{ ...head, ...cellBorder }}>
                    Thứ
                  </TableCell>
                  <TableCell align="center" sx={{ ...head, ...cellBorder }}>
                    Tiết
                  </TableCell>
                  <TableCell align="center" sx={{ ...head, ...cellBorder, width: 70 }}>
                    Trễ
                  </TableCell>
                  <TableCell align="center" sx={{ ...head, width: 110 }}>
                    Vắng
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sections.map((s, i) => (
                  <SectionRows key={s.classId} index={i + 1} s={s} />
                ))}
                {!loading && !sections.length && (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography color="text.secondary" align="center" py={4}>
                        {termId ? 'Bạn chưa học lớp học phần nào trong học kỳ này' : 'Chọn học kỳ để xem chuyên cần'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
        Số tiết vắng gồm vắng có phép (P) và vắng không phép (KP); đi trễ không tính vào số tiết vắng. Tỉ lệ vắng = số tiết vắng / tổng số tiết của
        lớp học phần.
      </Alert>
    </Box>
  );
}

/** Nhóm dòng của một lớp học phần: các buổi trễ / vắng + dòng tổng kết */
function SectionRows({ index, s }: { index: number; s: SectionAttendanceSummary }) {
  const span = Math.max(1, s.rows.length) + 1;
  const left = (
    <>
      <TableCell rowSpan={span} align="center" sx={{ ...cellBorder, verticalAlign: 'top', pt: 1.5, fontWeight: 600 }}>
        {index}
      </TableCell>
      <TableCell rowSpan={span} sx={{ ...cellBorder, verticalAlign: 'top', pt: 1.5, minWidth: 220 }}>
        <Typography fontSize={14} fontWeight={700} color="primary.main">
          {s.className}
        </Typography>
        <Typography fontSize={12.5} color="text.secondary">
          {s.subjectCode} · {s.subjectName}
        </Typography>
        {s.teacherName && (
          <Typography fontSize={12.5} color="text.secondary">
            GV: {s.teacherName}
          </Typography>
        )}
        <Typography fontSize={12} color="text.disabled" mt={0.5}>
          {isoToVn(s.startDate)} - {isoToVn(s.endDate)}
        </Typography>
      </TableCell>
      <TableCell rowSpan={span} align="center" sx={{ ...cellBorder, verticalAlign: 'top', pt: 1.5 }}>
        <Typography fontSize={15} fontWeight={700}>
          {s.totalPeriods}
        </Typography>
        <Typography fontSize={11.5} color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {s.totalSessions} buổi
        </Typography>
      </TableCell>
    </>
  );

  return (
    <>
      {s.rows.length ? (
        s.rows.map((r, i) => (
          <TableRow key={`${r.date}-${i}`} hover>
            {i === 0 && left}
            <TableCell align="center" sx={{ ...cellBorder, whiteSpace: 'nowrap' }}>
              {isoToVn(r.date)}
            </TableCell>
            <TableCell align="center" sx={{ ...cellBorder, whiteSpace: 'nowrap' }}>
              {dayLabel(r.dayOfWeek)}
            </TableCell>
            <TableCell align="center" sx={cellBorder}>
              {periodRangeLabel(r)}
            </TableCell>
            <TableCell align="center" sx={cellBorder}>
              {r.status === 'late' && <Mark color="warning" />}
            </TableCell>
            <TableCell align="center">
              {r.status === 'absent' && <Mark color="error" label="KP" />}
              {r.status === 'excused' && <Mark color="info" label="P" />}
            </TableCell>
          </TableRow>
        ))
      ) : (
        <TableRow>
          {left}
          <TableCell colSpan={5} align="center">
            <Typography fontSize={13.5} color="success.main" py={0.5}>
              Không có buổi đi trễ hoặc vắng
            </Typography>
          </TableCell>
        </TableRow>
      )}
      <Fragment>
        <TableRow sx={{ bgcolor: (t) => alpha(t.palette[LEVEL_COLOR[s.level]].main, 0.05) }}>
          <TableCell colSpan={5} sx={{ borderBottom: 2, borderColor: 'divider !important' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} alignItems={{ sm: 'center' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontSize={13.5}>
                  Số tiết vắng: <b>{s.absentPeriods}</b>/{s.totalPeriods} · Tỉ lệ: <b>{s.absentPercent.toFixed(2)}%</b>
                  {s.latePeriods > 0 && (
                    <Typography component="span" fontSize={13} color="text.secondary">
                      {' '}
                      · Đi trễ: {s.latePeriods} tiết
                    </Typography>
                  )}
                </Typography>
                <Box sx={{ position: 'relative', mt: 0.75, maxWidth: 360 }}>
                  <LinearProgress
                    variant="determinate"
                    color={LEVEL_COLOR[s.level]}
                    value={Math.min(100, (s.absentPercent / ABSENCE_LIMIT_PERCENT) * 100)}
                    sx={{ height: 6, borderRadius: 3 }}
                  />
                </Box>
                <Typography fontSize={11.5} color="text.secondary" mt={0.5}>
                  Đã học {s.heldSessions}/{s.totalSessions} buổi · đã điểm danh {s.recordedSessions} buổi · giới hạn vắng {ABSENCE_LIMIT_PERCENT}% (
                  {Math.floor((s.totalPeriods * ABSENCE_LIMIT_PERCENT) / 100)} tiết)
                </Typography>
              </Box>
              <StatusBadge label={ABSENCE_LEVEL_LABELS[s.level]} tone={LEVEL_TONE[s.level]} />
            </Stack>
          </TableCell>
        </TableRow>
      </Fragment>
    </>
  );
}
