import type { ReactNode } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, IconButton, Link, Stack, Typography, alpha } from '@mui/material';
import { CalendarDays, Clock, Hash, ListOrdered, Mail, Pencil, Trash2, UserRound, Users, X } from 'lucide-react';
import { dayLabel, formatClock, periodRangeLabel, type TimetableViewEntry } from '@sm/shared';
import { fullDate, isoToVn, sessionColor } from './timetableUtils';

interface Props {
  entry: TimetableViewEntry | null;
  /** Ngày cụ thể của buổi học (khi xem theo tuần) */
  date?: Date;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" py={0.9}>
      <Box sx={{ color: 'text.secondary', display: 'flex', width: 18 }}>{icon}</Box>
      <Typography fontSize={14} color="text.secondary" sx={{ width: 96, flexShrink: 0 }}>
        {label}
      </Typography>
      <Box sx={{ fontSize: 14, fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Box>
    </Stack>
  );
}

/** Popup thông tin buổi học — dùng cho mọi role; admin có thêm nút Sửa / Xóa */
export default function SessionInfoDialog({ entry, date, onClose, onEdit, onDelete }: Props) {
  const color = entry ? sessionColor(entry.subjectId) : undefined;
  return (
    <Dialog open={!!entry} onClose={onClose} fullWidth maxWidth="xs">
      {entry && (
        <>
          <Box sx={{ px: 3, pt: 2.5, pb: 2, bgcolor: alpha(color!, 0.1), borderTop: `4px solid ${color}`, position: 'relative' }}>
            <IconButton size="small" onClick={onClose} sx={{ position: 'absolute', top: 8, right: 8 }} aria-label="Đóng">
              <X size={18} />
            </IconButton>
            <Typography fontSize={19} fontWeight={700} sx={{ color, pr: 4 }}>
              {entry.subjectName}
            </Typography>
            <Typography fontSize={16} fontWeight={700} mt={0.25}>
              {entry.className}
            </Typography>
            {entry.subjectCode && (
              <Typography fontSize={12.5} color="text.secondary" mt={0.5}>
                Mã môn {entry.subjectCode}
                {entry.classStartDate && ` · Học từ ${isoToVn(entry.classStartDate)} đến ${isoToVn(entry.classEndDate)}`}
              </Typography>
            )}
          </Box>
          <DialogContent sx={{ pt: 1.5, pb: 1 }}>
            {entry.homeClassCodes.length > 0 && (
              <Row icon={<Users size={17} />} label="Lớp học chung">
                {entry.homeClassCodes.join(', ')}
              </Row>
            )}
            <Row icon={<CalendarDays size={17} />} label="Ngày học">
              {dayLabel(entry.dayOfWeek)}
              {date ? `, ${fullDate(date)}` : ' hằng tuần'}
            </Row>
            <Row icon={<Hash size={17} />} label="Số tiết">
              {entry.periodCount}
            </Row>
            <Row icon={<ListOrdered size={17} />} label="Tiết">
              {periodRangeLabel(entry)}
            </Row>
            <Row icon={<Clock size={17} />} label="Giờ bắt đầu">
              {formatClock(entry.startTime)}
            </Row>
            <Row icon={<UserRound size={17} />} label="GV">
              {entry.teacherName ? entry.teacherName.toLocaleUpperCase('vi-VN') : '—'}
            </Row>
            <Row icon={<Mail size={17} />} label="Email">
              {entry.teacherEmail ? (
                <Link href={`mailto:${entry.teacherEmail}`} underline="hover" fontWeight={600}>
                  {entry.teacherEmail}
                </Link>
              ) : (
                '—'
              )}
            </Row>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            {onDelete && (
              <Button color="error" startIcon={<Trash2 size={16} />} onClick={onDelete} sx={{ mr: 'auto' }}>
                Xóa
              </Button>
            )}
            <Button onClick={onClose}>Đóng</Button>
            {onEdit && (
              <Button variant="contained" startIcon={<Pencil size={16} />} onClick={onEdit}>
                Sửa
              </Button>
            )}
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
