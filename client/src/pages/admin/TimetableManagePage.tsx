import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { Plus } from 'lucide-react';
import { classStatus, emptyTimetableInput, type TimetableInput, type TimetableViewEntry } from '@sm/shared';
import { todayISO } from '../../constants';
import { api } from '../../api';
import { useFetch } from '../../hooks';
import { useLookups } from '../../lookups';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/PageHeader';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ErrorState } from '../../components/States';
import ShiftBoard from '../../components/timetable/ShiftBoard';
import SessionInfoDialog from '../../components/timetable/SessionInfoDialog';
import SessionFormDialog from '../../components/timetable/SessionFormDialog';
import WeekNavigator from '../../components/timetable/WeekNavigator';
import { addDays, entriesInWeek, isoDate, isoToVn, mondayOf, parseIso } from '../../components/timetable/timetableUtils';
import { classFromParam, classToParam, patchParams, teacherFromParam, teacherToParam, termFromParam, termToParam } from '../../urlFilters';

interface FormState {
  id?: string;
  initial: TimetableInput;
}

export default function TimetableManagePage() {
  const lk = useLookups();
  const toast = useToast();
  // Bộ lọc lưu trên URL bằng giá trị dễ đọc: ?term=hoc-ky-i-2026-2027&class=DHCNTT21A&teacher=GV001
  const [params, setParams] = useSearchParams();
  const termId = termFromParam(lk.allTerms, params.get('term')) || (params.get('term') ? '' : lk.currentTerm?.id ?? '');
  const termClasses = useMemo(
    () => lk.classes.filter((c) => c.termId === termId).sort((a, b) => a.name.localeCompare(b.name)),
    [lk.classes, termId],
  );
  const classId = classFromParam(termClasses, params.get('class')) || classFromParam(lk.classes, params.get('class'));
  const teacherId = teacherFromParam(lk.teachers, params.get('teacher'));
  const waitingLookups = lk.loading && ((!!params.get('class') && !classId) || (!!params.get('teacher') && !teacherId));

  const setFilter = (patch: Record<string, string | null>) => setParams((prev) => patchParams(prev, patch), { replace: true });
  // Đổi học kỳ → về tuần mặc định của học kỳ mới
  const setTermId = (id: string) => setFilter({ term: termToParam(lk.allTerms, id) || null, week: null });

  // Tuần đang xem (?week=2026-11-30): mặc định tuần hiện tại nếu hôm nay thuộc học kỳ, ngược lại tuần đầu học kỳ
  const term = lk.allTerms.find((t) => t.id === termId);
  const weekParam = params.get('week');
  const weekStart = useMemo(() => {
    if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) return mondayOf(parseIso(weekParam));
    const today = todayISO();
    if (term && (today < term.startDate || today > term.endDate)) return mondayOf(parseIso(term.startDate));
    return mondayOf(new Date());
  }, [weekParam, term]);
  const setWeekStart = (d: Date) => setFilter({ week: isoDate(d) });
  const weekEndIso = isoDate(addDays(weekStart, 6));
  const outsideTerm = !!term && (weekEndIso < term.startDate || isoDate(weekStart) > term.endDate);
  const setClassId = (id: string) => setFilter({ class: classToParam(lk.classes, id) || null });
  const setTeacherId = (id: string) => setFilter({ teacher: teacherToParam(lk.teachers, id) || null });

  // Form thêm buổi học: chỉ các lớp đang diễn ra (khi sửa vẫn giữ lớp hiện tại của buổi học)
  const [form, setForm] = useState<FormState | null>(null);
  const formClasses = useMemo(() => {
    const today = todayISO();
    return lk.classes
      .filter((c) => classStatus(c, today) === 'ongoing' || (!!form?.id && c.id === form.initial.classId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [lk.classes, form]);

  const query = new URLSearchParams({ termId, ...(classId && { classId }), ...(teacherId && { teacherId }) });
  const { data: entries, error, reload } = useFetch<TimetableViewEntry[]>(termId && !waitingLookups ? `/timetable/view?${query}` : null, []);
  const weekEntries = useMemo(() => entriesInWeek(entries, weekStart), [entries, weekStart]);
  const totalPeriods = weekEntries.reduce((s, e) => s + e.periodCount, 0);

  const [viewing, setViewing] = useState<{ entry: TimetableViewEntry; date?: Date } | null>(null);
  const [deleting, setDeleting] = useState<TimetableViewEntry | null>(null);

  const openCreate = (day = 2, period = 1) => {
    const initial = emptyTimetableInput(day, period);
    const cls = formClasses.find((c) => c.id === classId);
    if (cls) Object.assign(initial, { classId: cls.id, subjectId: cls.subjectId ?? '', teacherId: cls.homeroomTeacherId ?? '' });
    setForm({ initial });
  };

  const openEdit = (e: TimetableViewEntry) => {
    const { classId, subjectId, teacherId, dayOfWeek, startPeriod, periodCount, startTime } = e;
    setViewing(null);
    setForm({ id: e.id, initial: { classId, subjectId, teacherId, dayOfWeek, startPeriod, periodCount, startTime } });
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await api.delete(`/timetable/${deleting.id}`);
      toast('Đã xóa buổi học');
      reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
    setDeleting(null);
  };

  // Lớp đang chọn không thuộc học kỳ mới → bỏ lọc
  useEffect(() => {
    if (classId && termId && !termClasses.some((c) => c.id === classId)) setClassId('');
  }, [termClasses, classId, termId]);

  return (
    <Box>
      <PageHeader
        title="Thời khóa biểu"
        subtitle="Xem theo tuần (kèm ngày cụ thể) và buổi Sáng / Chiều / Tối · nhấn vào buổi học để xem chi tiết, sửa hoặc xóa"
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => openCreate()} disabled={!termId}>
            Thêm buổi học
          </Button>
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <TextField select size="small" label="Học kỳ" value={termId} onChange={(e) => setTermId(e.target.value)} sx={{ minWidth: 240 }}>
            {lk.allTerms.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.name} ({t.yearName})
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Lớp học" value={classId} onChange={(e) => setClassId(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">Tất cả lớp</MenuItem>
            {termClasses.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name} · {lk.subjectName(c.subjectId)}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Giáo viên" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} sx={{ minWidth: 220 }}>
            <MenuItem value="">Tất cả giáo viên</MenuItem>
            {lk.teachers.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.fullName} ({t.code})
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Paper>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} mb={2}>
        <WeekNavigator weekStart={weekStart} onChange={setWeekStart} />
        <Typography color="text.secondary" fontSize={14}>
          <b>{weekEntries.length}</b> buổi học · <b>{totalPeriods}</b> tiết trong tuần
        </Typography>
      </Stack>
      {outsideTerm && term && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => setWeekStart(mondayOf(parseIso(term.startDate)))}>
              Về tuần đầu học kỳ
            </Button>
          }
        >
          Tuần đang xem nằm ngoài {term.name} ({isoToVn(term.startDate)} - {isoToVn(term.endDate)}).
        </Alert>
      )}

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <ShiftBoard entries={entries} weekStart={weekStart} onEntryClick={(entry, date) => setViewing({ entry, date })} onAdd={(d, p) => openCreate(d, p)} />
      )}

      <SessionInfoDialog
        entry={viewing?.entry ?? null}
        date={viewing?.date}
        onClose={() => setViewing(null)}
        onEdit={() => viewing && openEdit(viewing.entry)}
        onDelete={() => {
          setDeleting(viewing?.entry ?? null);
          setViewing(null);
        }}
      />

      <SessionFormDialog
        open={!!form}
        id={form?.id}
        initial={form?.initial ?? emptyTimetableInput()}
        classes={formClasses}
        subjects={lk.subjects}
        teachers={lk.teachers}
        onClose={() => setForm(null)}
        onSaved={(saved) => {
          toast(form?.id ? 'Đã cập nhật buổi học' : 'Đã thêm buổi học');
          setForm(null);
          // Lớp thuộc học kỳ khác → chuyển bảng sang học kỳ đó để thấy buổi vừa lưu
          const termOfClass = lk.classes.find((c) => c.id === saved.classId)?.termId;
          if (termOfClass && termOfClass !== termId) setTermId(termOfClass);
          reload();
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Xóa buổi học"
        message={deleting ? `Xóa buổi học ${deleting.subjectName} - ${deleting.className}?` : ''}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </Box>
  );
}
