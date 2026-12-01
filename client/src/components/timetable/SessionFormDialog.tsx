import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Grid from '@mui/material/Grid2';
import {
  MAX_PERIOD,
  MAX_SESSION_PERIODS,
  TIMETABLE_DAYS,
  dayLabel,
  periodStartTime,
  validateTimetableInput,
  type ClassRoom,
  type FieldErrors,
  type Subject,
  type TeacherOption,
  type TimetableInput,
} from '@sm/shared';
import { ApiError, api } from '../../api';
import { isoToVn } from './timetableUtils';
import { useLookups } from '../../lookups';

interface Props {
  open: boolean;
  /** id có → sửa buổi học */
  id?: string;
  initial: TimetableInput;
  classes: ClassRoom[];
  subjects: Subject[];
  teachers: TeacherOption[];
  onClose: () => void;
  onSaved: (saved: TimetableInput) => void;
}

const PERIODS = Array.from({ length: MAX_PERIOD }, (_, i) => i + 1);

/** Form thêm / sửa buổi học: Lớp học → Môn học → Thứ, Tiết bắt đầu, Số tiết, Giờ bắt đầu → Giáo viên */
export default function SessionFormDialog({ open, id, initial, classes, subjects, teachers, onClose, onSaved }: Props) {
  const lk = useLookups();
  const [form, setForm] = useState<TimetableInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial);
      setErrors({});
      setError(null);
    }
  }, [open, initial]);

  const cls = classes.find((c) => c.id === form.classId);
  const teacherOptions = useMemo(
    () => teachers.filter((t) => (t.status === 'working' || t.id === form.teacherId) && (!form.subjectId || t.subjectIds.includes(form.subjectId))),
    [teachers, form.subjectId, form.teacherId],
  );

  const set = <K extends keyof TimetableInput>(key: K, value: TimetableInput[K], extra: Partial<TimetableInput> = {}) => {
    setForm((f) => ({ ...f, [key]: value, ...extra }));
    setErrors((e) => {
      const { [key]: _removed, ...rest } = e;
      return rest;
    });
  };

  const pickClass = (classId: string) => {
    const c = classes.find((x) => x.id === classId);
    // Môn học theo lớp học phần, GV mặc định là GV đứng lớp
    set('classId', classId, { subjectId: c?.subjectId ?? '', teacherId: c?.homeroomTeacherId ?? '' });
  };

  const pickStartPeriod = (p: number) => {
    // Giờ bắt đầu tự điền theo tiết; giới hạn số tiết để không vượt tiết 16
    set('startPeriod', p, { startTime: periodStartTime(p), periodCount: Math.min(form.periodCount, MAX_PERIOD - p + 1) });
  };

  const save = async () => {
    const fe = validateTimetableInput(form);
    if (Object.keys(fe).length) return setErrors(fe);
    setSaving(true);
    setError(null);
    try {
      if (id) await api.put(`/timetable/${id}`, form);
      else await api.post('/timetable', form);
      onSaved(form);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  const maxCount = Math.min(MAX_SESSION_PERIODS, MAX_PERIOD - form.startPeriod + 1);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{id ? 'Sửa buổi học' : 'Thêm buổi học'}</DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Grid container spacing={2} pt={1}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Lớp học *"
              value={form.classId}
              onChange={(e) => pickClass(e.target.value)}
              error={!!errors.classId}
              helperText={errors.classId ?? (cls ? `Học từ ${isoToVn(cls.startDate)} đến ${isoToVn(cls.endDate)}` : 'Chỉ hiện các lớp đang diễn ra')}
            >
              {classes.length === 0 && (
                <MenuItem disabled value="">
                  Không có lớp học đang diễn ra
                </MenuItem>
              )}
              {classes.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name}
                  <Typography component="span" color="text.secondary" fontSize={13} ml={1}>
                    {c.studentIds?.length ?? 0} SV
                  </Typography>
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Môn học *"
              value={form.subjectId}
              disabled
              error={!!errors.subjectId}
              helperText={errors.subjectId ?? (form.classId ? 'Theo môn của lớp học phần' : 'Chọn lớp học trước')}
            >
              {subjects.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.code} - {s.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Thứ *"
              value={form.dayOfWeek}
              onChange={(e) => set('dayOfWeek', Number(e.target.value))}
              error={!!errors.dayOfWeek}
              helperText={errors.dayOfWeek}
            >
              {TIMETABLE_DAYS.map((d) => (
                <MenuItem key={d} value={d}>
                  {dayLabel(d)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Tiết bắt đầu *"
              value={form.startPeriod}
              onChange={(e) => pickStartPeriod(Number(e.target.value))}
              error={!!errors.startPeriod}
              helperText={errors.startPeriod}
            >
              {PERIODS.map((p) => (
                <MenuItem key={p} value={p}>
                  Tiết {p} ({periodStartTime(p)})
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Số tiết *"
              value={form.periodCount}
              onChange={(e) => set('periodCount', Number(e.target.value))}
              error={!!errors.periodCount}
              helperText={errors.periodCount ?? `Tiết ${form.startPeriod} - ${form.startPeriod + form.periodCount - 1}`}
            >
              {Array.from({ length: maxCount }, (_, i) => i + 1).map((n) => (
                <MenuItem key={n} value={n}>
                  {n} tiết
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              size="small"
              type="time"
              label="Giờ bắt đầu *"
              value={form.startTime}
              onChange={(e) => set('startTime', e.target.value)}
              error={!!errors.startTime}
              helperText={errors.startTime ?? 'Tự điền theo tiết bắt đầu, có thể sửa'}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>

          <Grid size={12}>
            <TextField
              select
              fullWidth
              size="small"
              label="Giáo viên *"
              value={form.teacherId}
              onChange={(e) => set('teacherId', e.target.value)}
              disabled={!form.subjectId}
              error={!!errors.teacherId}
              helperText={errors.teacherId ?? (form.subjectId ? 'Giáo viên đang công tác và dạy môn này' : ' ')}
            >
              {teacherOptions.length === 0 && (
                <MenuItem disabled value="">
                  Không có giáo viên dạy môn này
                </MenuItem>
              )}
              {teacherOptions.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.fullName} ({t.code}){t.id === cls?.homeroomTeacherId ? ' · GV đứng lớp' : ''}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Hủy</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {id ? 'Lưu thay đổi' : 'Thêm buổi học'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
