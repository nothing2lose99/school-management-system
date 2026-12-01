import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { CalendarX2, CheckCheck, Save } from 'lucide-react';
import {
  dayLabel,
  dayOfWeekOfIso,
  formatClock,
  periodRangeLabel,
  sessionsOnDate,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassRoom,
  type Student,
  type TimetableViewEntry,
} from '@sm/shared';
import { api } from '../../api';
import { useFetch } from '../../hooks';
import { useLookups } from '../../lookups';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/PageHeader';
import { ATTENDANCE_LABELS, todayISO } from '../../constants';
import { isoToVn } from '../../components/timetable/timetableUtils';

const STATUSES = Object.keys(ATTENDANCE_LABELS) as AttendanceStatus[];

interface ClassOnDay {
  cls: ClassRoom;
  sessions: TimetableViewEntry[];
}

/**
 * Điểm danh theo buổi học — Admin (toàn trường) và Giáo viên (lớp mình dạy).
 * Chỉ điểm danh được lớp học phần có buổi học vào ngày đã chọn (đúng thứ, trong thời gian học, không phải ngày tương lai).
 */
export default function AttendancePage() {
  const { user } = useAuth();
  const lk = useLookups();
  const toast = useToast();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [classId, setClassId] = useState('');
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Lịch học trong phạm vi người dùng (admin: toàn trường, GV: lịch dạy của mình)
  const timetable = useFetch<TimetableViewEntry[]>('/timetable/view', []);

  /** Lớp học phần có buổi học vào ngày đã chọn */
  const classesOnDay = useMemo<ClassOnDay[]>(() => {
    if (!date || date > today) return [];
    return lk.classes
      .map((cls) => ({ cls, sessions: sessionsOnDate(timetable.data.filter((t) => t.classId === cls.id), cls, date) }))
      .filter((x) => x.sessions.length)
      .sort((a, b) => a.sessions[0].startPeriod - b.sessions[0].startPeriod || a.cls.name.localeCompare(b.cls.name));
  }, [lk.classes, timetable.data, date, today]);

  const current = classesOnDay.find((x) => x.cls.id === classId) ?? null;

  // Lớp đang chọn không học vào ngày mới → chọn lớp đầu tiên của ngày
  useEffect(() => {
    if (!classesOnDay.some((x) => x.cls.id === classId)) setClassId(classesOnDay[0]?.cls.id ?? '');
  }, [classesOnDay, classId]);

  const activeId = current?.cls.id ?? null;
  const students = useFetch<Student[]>(activeId ? `/classes/${activeId}/students` : null, []);
  const records = useFetch<AttendanceRecord[]>(activeId ? `/attendance?classId=${activeId}&date=${date}` : null, []);

  useEffect(() => {
    const m: Record<string, AttendanceStatus> = {};
    if (activeId) records.data.forEach((r) => r.classId === activeId && (m[r.studentId] = r.status));
    setMarks(m);
    setSaveError(null);
  }, [records.data, activeId]);

  const summary = useMemo(() => {
    const s: Record<AttendanceStatus, number> = { present: 0, late: 0, excused: 0, absent: 0 };
    Object.values(marks).forEach((v) => s[v]++);
    return s;
  }, [marks]);

  const roster = activeId ? students.data : [];
  const unmarked = roster.filter((s) => !marks[s.id]).length;
  const alreadyTaken = !!activeId && records.data.some((r) => r.classId === activeId);

  const save = async () => {
    if (!activeId) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.post('/attendance/bulk', {
        classId: activeId,
        date,
        records: Object.entries(marks).map(([studentId, status]) => ({ studentId, status })),
      });
      toast(`Đã lưu điểm danh lớp ${current?.cls.name} ngày ${isoToVn(date)}`);
      records.reload();
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const noClassReason =
    date > today
      ? 'Không thể điểm danh cho ngày chưa diễn ra.'
      : !lk.classes.length
        ? 'Bạn chưa được phân công lớp học phần nào.'
        : `Không có lớp học phần nào có buổi học vào ${dayLabel(dayOfWeekOfIso(date))}, ${isoToVn(date)}.`;

  return (
    <Box>
      <PageHeader
        title={user?.role === 'admin' ? 'Quản lý điểm danh' : 'Điểm danh'}
        subtitle="Chọn ngày, sau đó chọn lớp học phần có buổi học trong ngày để điểm danh"
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<CheckCheck size={18} />}
              onClick={() => setMarks(Object.fromEntries(roster.map((s) => [s.id, marks[s.id] ?? 'present'])))}
              disabled={!roster.length}
            >
              Có mặt tất cả
            </Button>
            <Button variant="contained" startIcon={<Save size={18} />} onClick={save} disabled={saving || !activeId || !Object.keys(marks).length}>
              {saving ? 'Đang lưu...' : 'Lưu điểm danh'}
            </Button>
          </>
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <TextField
            size="small"
            type="date"
            label="Ngày học"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            inputProps={{ max: today }}
            helperText={date ? dayLabel(dayOfWeekOfIso(date)) : ' '}
            sx={{ minWidth: 170 }}
          />
          <TextField
            select
            size="small"
            label="Lớp học phần"
            value={activeId ?? ''}
            onChange={(e) => setClassId(e.target.value)}
            disabled={!classesOnDay.length}
            helperText={classesOnDay.length ? `${classesOnDay.length} lớp có buổi học trong ngày` : 'Không có buổi học'}
            sx={{ minWidth: 300 }}
          >
            {classesOnDay.map(({ cls, sessions }) => (
              <MenuItem key={cls.id} value={cls.id}>
                {cls.name}
                <Typography component="span" fontSize={13} color="text.secondary" ml={1}>
                  Tiết {sessions.map(periodRangeLabel).join(', ')} · {formatClock(sessions[0].startTime)}
                </Typography>
              </MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ ml: { md: 'auto' }, alignSelf: { md: 'flex-start' }, pt: { md: 0.5 } }}>
            {STATUSES.map((s) => (
              <Chip key={s} size="small" color={ATTENDANCE_LABELS[s].color} variant="outlined" label={`${ATTENDANCE_LABELS[s].label}: ${summary[s]}`} />
            ))}
            {unmarked > 0 && <Chip size="small" label={`Chưa điểm danh: ${unmarked}`} />}
          </Stack>
        </Stack>
      </Paper>

      {(timetable.loading || lk.loading) && <LinearProgress sx={{ mb: 2 }} />}

      {!timetable.loading && !lk.loading && !current && (
        <Paper sx={{ py: 6, px: 2, textAlign: 'center' }}>
          <Box sx={{ color: 'text.disabled', mb: 1 }}>
            <CalendarX2 size={40} />
          </Box>
          <Typography fontWeight={600}>{noClassReason}</Typography>
          <Typography color="text.secondary" fontSize={14} mt={0.5}>
            Chỉ điểm danh được lớp học phần có lịch học trong thời khóa biểu vào ngày đã chọn.
          </Typography>
          {date !== today && (
            <Button sx={{ mt: 2 }} onClick={() => setDate(today)}>
              Về hôm nay
            </Button>
          )}
        </Paper>
      )}

      {current && (
        <>
          <Paper sx={{ p: 2, mb: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 4 }} flexWrap="wrap" useFlexGap>
              <Info label="Lớp học phần" value={current.cls.name} />
              <Info label="Môn học" value={lk.subjectName(current.cls.subjectId)} />
              <Info label="Buổi học" value={`${dayLabel(dayOfWeekOfIso(date))}, ${isoToVn(date)} · Tiết ${current.sessions.map(periodRangeLabel).join(', ')}`} />
              <Info label="Giáo viên" value={current.sessions[0].teacherName || '—'} />
              <Info label="Sĩ số" value={`${roster.length} sinh viên`} />
            </Stack>
            {alreadyTaken && (
              <Typography fontSize={13} color="success.main" mt={1}>
                Buổi học này đã được điểm danh — bạn có thể chỉnh sửa và lưu lại.
              </Typography>
            )}
          </Paper>

          {saveError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSaveError(null)}>
              {saveError}
            </Alert>
          )}

          <Paper>
            {(students.loading || records.loading) && <LinearProgress />}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 50 }}>#</TableCell>
                    <TableCell>Sinh viên</TableCell>
                    <TableCell align="right">Trạng thái</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {roster.map((s, i) => (
                    <TableRow key={s.id} hover>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        <Typography fontWeight={500} fontSize={14.5}>
                          {s.fullName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {s.code}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <ToggleButtonGroup
                          size="small"
                          exclusive
                          value={marks[s.id] ?? null}
                          onChange={(_, v: AttendanceStatus | null) => v && setMarks((m) => ({ ...m, [s.id]: v }))}
                          sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}
                        >
                          {STATUSES.map((st) => (
                            <ToggleButton key={st} value={st} color={ATTENDANCE_LABELS[st].color} sx={{ px: 1.25, py: 0.4, fontSize: 12.5 }}>
                              {ATTENDANCE_LABELS[st].label}
                            </ToggleButton>
                          ))}
                        </ToggleButtonGroup>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!students.loading && !roster.length && (
                    <TableRow>
                      <TableCell colSpan={3}>
                        <Typography color="text.secondary" align="center" py={3}>
                          Lớp chưa có sinh viên đang học — thêm sinh viên tại Quản lý lớp học
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}
    </Box>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography fontSize={12} color="text.secondary">
        {label}
      </Typography>
      <Typography fontSize={14} fontWeight={600}>
        {value}
      </Typography>
    </Box>
  );
}
