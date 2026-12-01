import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { BellOff, Send } from 'lucide-react';
import { PERMISSIONS as P, type NotificationView } from '@sm/shared';
import { api } from '../../api';
import { useFetch } from '../../hooks';
import { useAuth } from '../../auth/AuthContext';
import { useLookups } from '../../lookups';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/PageHeader';
import { formatDateTime } from '../../constants';

/** Thông báo giữa Giáo viên và Sinh viên (Admin không truy cập) */
export default function NotificationsPage() {
  const { can } = useAuth();
  const canSend = can(P.NOTIFICATIONS_SEND);
  const lk = useLookups();
  const toast = useToast();
  const { data, reload } = useFetch<NotificationView[]>('/notifications', []);
  const [form, setForm] = useState<{ classId: string; title: string; content: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!form) return;
    try {
      await api.post('/notifications', form);
      toast('Đã gửi thông báo');
      setForm(null);
      reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Thông báo"
        subtitle={canSend ? 'Gửi thông báo tới sinh viên các lớp bạn phụ trách' : 'Thông báo từ giáo viên'}
        actions={
          canSend && (
            <Button
              variant="contained"
              startIcon={<Send size={18} />}
              onClick={() => {
                setError(null);
                setForm({ classId: lk.classes[0]?.id ?? '', title: '', content: '' });
              }}
            >
              Gửi thông báo
            </Button>
          )
        }
      />

      <Stack spacing={1.5}>
        {data.map((n) => (
          <Paper key={n.id} sx={{ p: 2.25 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography fontWeight={600}>{n.title}</Typography>
              <Chip size="small" label={`Lớp ${n.className}`} />
            </Stack>
            <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-line' }}>
              {n.content}
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" mt={1}>
              {n.senderName} · {formatDateTime(n.createdAt)}
            </Typography>
          </Paper>
        ))}
        {!data.length && (
          <Box sx={{ textAlign: 'center', py: 8, color: 'text.secondary' }}>
            <BellOff size={40} />
            <Typography mt={1}>Chưa có thông báo nào</Typography>
          </Box>
        )}
      </Stack>

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>Gửi thông báo</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} pt={1}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField select size="small" label="Lớp nhận" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                {lk.classes.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField size="small" label="Tiêu đề" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <TextField label="Nội dung" multiline minRows={4} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setForm(null)}>Hủy</Button>
          <Button variant="contained" onClick={send} disabled={!form?.classId || !form.title.trim() || !form.content.trim()}>
            Gửi
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
