import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { Copy } from 'lucide-react';
import { api } from '../api';
import { useToast } from './Toast';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Endpoint reset, vd: /teachers/:id/reset-password. Bỏ trống nếu chỉ hiển thị mật khẩu có sẵn. */
  endpoint?: string;
  /** Mật khẩu tạm đã có (vd: vừa tạo tài khoản khi cập nhật hồ sơ) */
  initialPassword?: string | null;
  header?: ReactNode;
  subjectLabel: string; // 'sinh viên' | 'giáo viên'
}

/** Xác nhận reset mật khẩu và hiển thị mật khẩu tạm đúng một lần */
export default function ResetPasswordDialog({ open, onClose, endpoint, initialPassword, header, subjectLabel }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPassword(initialPassword ?? null);
      setError(null);
    }
  }, [open, initialPassword]);

  const submit = async () => {
    if (!endpoint) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ tempPassword: string }>(endpoint);
      setPassword(r.tempPassword);
      toast('Đã reset mật khẩu');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{password ? 'Mật khẩu tạm thời' : 'Reset mật khẩu'}</DialogTitle>
      <DialogContent>
        {header}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {password ? (
          <>
            <TextField
              fullWidth
              label="Mật khẩu tạm thời"
              value={password}
              InputProps={{
                readOnly: true,
                sx: { fontFamily: 'monospace', fontSize: 18, letterSpacing: 1 },
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Sao chép">
                      <IconButton
                        onClick={() => {
                          navigator.clipboard?.writeText(password);
                          toast('Đã sao chép mật khẩu', 'info');
                        }}
                      >
                        <Copy size={17} />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                ),
              }}
            />
            <Alert severity="warning" sx={{ mt: 2 }}>
              Mật khẩu chỉ hiển thị <b>một lần</b>. Hãy gửi cho {subjectLabel}; {subjectLabel} sẽ phải đổi mật khẩu khi đăng nhập.
            </Alert>
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Hệ thống sẽ tạo mật khẩu tạm thời mới. Mật khẩu cũ sẽ không còn hiệu lực và {subjectLabel} phải đổi mật khẩu ở lần đăng nhập tiếp theo.
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {password ? (
          <Button variant="contained" onClick={onClose}>
            Đã lưu lại, đóng
          </Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button variant="contained" color="warning" onClick={submit} disabled={busy}>
              Reset mật khẩu
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
