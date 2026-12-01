import { Box, Chip, Paper, Stack, Typography, Grid2 as Grid } from '@mui/material';
import { ROLE_LABELS, ROLES, ROLE_PERMISSIONS, type Role, type User } from '@sm/shared';
import ResourcePage from '../../components/ResourcePage';
import { useAuth } from '../../auth/AuthContext';

const ROLE_COLORS: Record<Role, 'primary' | 'success' | 'warning'> = { admin: 'primary', teacher: 'success', student: 'warning' };

export default function AccountsPage() {
  const { user: me } = useAuth();

  return (
    <Box>
      <ResourcePage<User>
        title="Tài khoản & phân quyền"
        subtitle="Quản lý tài khoản đăng nhập và vai trò người dùng"
        endpoint="/accounts"
        entityLabel="tài khoản"
        searchText={(u) => `${u.username} ${u.fullName}`}
        filter={{ label: 'Vai trò', param: 'role', options: ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })), match: (u, v) => u.role === v }}
        emptyItem={{ username: '', fullName: '', role: 'teacher', password: '', active: 'true' }}
        toForm={(u) => ({ ...u, active: String(u.active), password: '' })}
        canDelete={(u) => u.id !== me?.id}
        toPayload={(f, editing) => {
          const p: Record<string, unknown> = { ...f, active: f.active === true || f.active === 'true' };
          if (editing && !f.password) delete p.password;
          return p;
        }}
        columns={[
          { key: 'username', label: 'Tên đăng nhập' },
          { key: 'fullName', label: 'Họ tên' },
          { key: 'role', label: 'Vai trò', render: (u) => <Chip size="small" color={ROLE_COLORS[u.role]} variant="outlined" label={ROLE_LABELS[u.role]} /> },
          {
            key: 'active',
            label: 'Trạng thái',
            render: (u) => <Chip size="small" color={u.active ? 'success' : 'default'} label={u.active ? 'Hoạt động' : 'Đã khóa'} />,
          },
        ]}
        fields={[
          { name: 'username', label: 'Tên đăng nhập', required: true, createOnly: true, half: true },
          { name: 'fullName', label: 'Họ tên', required: true, half: true },
          { name: 'role', label: 'Vai trò', type: 'select', required: true, half: true, options: ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })) },
          {
            name: 'active',
            label: 'Trạng thái',
            type: 'select',
            required: true,
            half: true,
            options: [
              { value: 'true', label: 'Hoạt động' },
              { value: 'false', label: 'Khóa' },
            ],
          },
          { name: 'password', label: 'Mật khẩu', type: 'password', helperText: 'Tối thiểu 6 ký tự. Khi sửa: để trống nếu không đổi.' },
        ]}
      />

      {/* Ma trận phân quyền (chỉ đọc, định nghĩa trong @sm/shared) */}
      <Typography variant="h6" mt={4} mb={2}>
        Quyền theo vai trò
      </Typography>
      <Grid container spacing={2}>
        {ROLES.map((r) => (
          <Grid key={r} size={{ xs: 12, md: 4 }}>
            <Paper sx={{ p: 2, height: '100%' }}>
              <Chip color={ROLE_COLORS[r]} label={ROLE_LABELS[r]} sx={{ mb: 1.5, fontWeight: 600 }} />
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {ROLE_PERMISSIONS[r].map((p) => (
                  <Chip key={p} size="small" variant="outlined" label={p} sx={{ fontFamily: 'monospace', fontSize: 12 }} />
                ))}
              </Stack>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
