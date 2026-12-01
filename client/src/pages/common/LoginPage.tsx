import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { ROLE_HOME } from '../../auth/guards';

const DEMO = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Giáo viên', username: 'teacher', password: 'teacher123' },
  { label: 'Sinh viên', username: 'student', password: 'student123' },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const u = await login(username, password);
      navigate(ROLE_HOME[u.role], { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>
      <Paper component="form" onSubmit={submit} sx={{ p: { xs: 3, sm: 4 }, width: '100%', maxWidth: 420 }}>
        <Stack alignItems="center" spacing={1} mb={3}>
          <Box sx={{ color: 'primary.main' }}>
            <GraduationCap size={44} />
          </Box>
          <Typography variant="h5">School Management</Typography>
          <Typography variant="body2" color="text.secondary">
            Đăng nhập để tiếp tục
          </Typography>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Stack spacing={2}>
          <TextField label="Tên đăng nhập" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus fullWidth />
          <TextField label="Mật khẩu" type="password" value={password} onChange={(e) => setPassword(e.target.value)} fullWidth />
          <Button type="submit" variant="contained" size="large" disabled={submitting || !username || !password}>
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </Button>
        </Stack>

        <Typography variant="caption" color="text.secondary" display="block" mt={3} mb={1}>
          Tài khoản demo:
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {DEMO.map((d) => (
            <Chip
              key={d.username}
              label={d.label}
              variant="outlined"
              onClick={() => {
                setUsername(d.username);
                setPassword(d.password);
              }}
            />
          ))}
        </Stack>
      </Paper>
    </Box>
  );
}
