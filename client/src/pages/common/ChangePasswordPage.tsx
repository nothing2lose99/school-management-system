import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { KeyRound } from 'lucide-react';
import { STUDENT_PASSWORD_MIN, validatePassword, type FieldErrors, type User } from '@sm/shared';
import { api, ApiError } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toast';
import PasswordField from '../../components/PasswordField';

/** Đổi mật khẩu — bắt buộc ở lần đăng nhập đầu tiên với tài khoản được cấp */
export default function ChangePasswordPage({ forced = false }: { forced?: boolean }) {
  const { setUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};
    if (!form.currentPassword) errs.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
    const pwErr = validatePassword(form.newPassword);
    if (pwErr) errs.newPassword = pwErr;
    if (form.confirm !== form.newPassword) errs.confirm = 'Mật khẩu xác nhận không khớp';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    setError(null);
    try {
      const u = await api.post<User>('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setUser(u);
      toast('Đổi mật khẩu thành công');
    } catch (err) {
      const ae = err as ApiError;
      if (ae.fieldErrors) setErrors(ae.fieldErrors);
      else setError(ae.message);
    } finally {
      setSaving(false);
    }
  };

  const field = (name: keyof typeof form, label: string) => (
    <PasswordField
      label={label}
      fullWidth
      value={form[name]}
      onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
      error={!!errors[name]}
      helperText={errors[name] ?? (name === 'newPassword' ? `Tối thiểu ${STUDENT_PASSWORD_MIN} ký tự, gồm chữ và số` : undefined)}
    />
  );

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>
      <Paper component="form" onSubmit={submit} sx={{ p: { xs: 3, sm: 4 }, width: '100%', maxWidth: 440 }}>
        <Stack alignItems="center" spacing={1} mb={3} textAlign="center">
          <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: 'primary.light', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
            <KeyRound size={26} />
          </Box>
          <Typography variant="h5">Đổi mật khẩu</Typography>
          {forced && (
            <Typography variant="body2" color="text.secondary">
              Đây là lần đăng nhập đầu tiên hoặc mật khẩu vừa được đặt lại. Vui lòng đổi mật khẩu để tiếp tục.
            </Typography>
          )}
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2}>
          {field('currentPassword', 'Mật khẩu hiện tại')}
          {field('newPassword', 'Mật khẩu mới')}
          {field('confirm', 'Nhập lại mật khẩu mới')}
          <Button type="submit" variant="contained" size="large" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Đổi mật khẩu'}
          </Button>
          {forced && (
            <Button
              color="inherit"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
            >
              Đăng xuất
            </Button>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
