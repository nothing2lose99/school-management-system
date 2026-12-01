import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { TimetableViewEntry } from '@sm/shared';
import { useFetch } from '../../hooks';
import { useAuth } from '../../auth/AuthContext';
import { useLookups } from '../../lookups';
import PageHeader from '../../components/PageHeader';
import { ErrorState } from '../../components/States';
import TimetableGrid from '../../components/timetable/TimetableGrid';
import WeekNavigator from '../../components/timetable/WeekNavigator';
import SessionInfoDialog from '../../components/timetable/SessionInfoDialog';
import { mondayOf } from '../../components/timetable/timetableUtils';

/** Thời khóa biểu chỉ xem theo tuần — Giáo viên (lịch dạy) và Sinh viên (TKB lớp). Nhấn vào buổi học để xem chi tiết. */
export default function TimetableView() {
  const { user } = useAuth();
  const lk = useLookups();
  const isTeacher = user?.role === 'teacher';
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [selected, setSelected] = useState<{ entry: TimetableViewEntry; date?: Date } | null>(null);
  // Lấy toàn bộ buổi học trong phạm vi; lưới tự lọc theo thời gian diễn ra của từng lớp
  const { data, error, reload } = useFetch<TimetableViewEntry[]>('/timetable/view', []);

  return (
    <Box>
      <PageHeader
        title={isTeacher ? 'Lịch dạy' : 'Thời khóa biểu'}
        subtitle={lk.currentYear ? `Năm học ${lk.currentYear.name}${lk.currentTerm ? ` · ${lk.currentTerm.name}` : ''}` : undefined}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} mb={2}>
        <WeekNavigator weekStart={weekStart} onChange={setWeekStart} />
        <Typography fontSize={13.5} color="text.secondary">
          Nhấn vào buổi học để xem thông tin chi tiết
        </Typography>
      </Stack>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <TimetableGrid entries={data} weekStart={weekStart} onEntryClick={(entry, date) => setSelected({ entry, date })} />
      )}
      <SessionInfoDialog entry={selected?.entry ?? null} date={selected?.date} onClose={() => setSelected(null)} />
    </Box>
  );
}
