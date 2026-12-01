import { Button, IconButton, Paper, Stack, Typography } from '@mui/material';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, fullDate, mondayOf } from './timetableUtils';

/** Chọn tuần: ‹ 30/11/2026 - 06/12/2026 › [Tuần này] */
export default function WeekNavigator({ weekStart, onChange }: { weekStart: Date; onChange: (d: Date) => void }) {
  const isThisWeek = mondayOf(new Date()).getTime() === weekStart.getTime();
  return (
    <Paper sx={{ px: 1, py: 0.75, display: 'inline-flex' }}>
      <Stack direction="row" alignItems="center" spacing={0.5}>
        <IconButton size="small" onClick={() => onChange(addDays(weekStart, -7))} aria-label="Tuần trước">
          <ChevronLeft size={18} />
        </IconButton>
        <Typography fontSize={14} fontWeight={600} sx={{ minWidth: 170, textAlign: 'center' }}>
          {fullDate(weekStart)} - {fullDate(addDays(weekStart, 6))}
        </Typography>
        <IconButton size="small" onClick={() => onChange(addDays(weekStart, 7))} aria-label="Tuần sau">
          <ChevronRight size={18} />
        </IconButton>
        <Button size="small" disabled={isThisWeek} onClick={() => onChange(mondayOf(new Date()))}>
          Tuần này
        </Button>
      </Stack>
    </Paper>
  );
}
