import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import type { Permission, Role } from '@sm/shared';
import { useAuth } from './AuthContext';
import ForbiddenPage from '../pages/common/ForbiddenPage';
import ChangePasswordPage from '../pages/common/ChangePasswordPage';

export const ROLE_HOME: Record<Role, string> = {
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
};

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.mustChangePassword) return <ChangePasswordPage forced />;
  return <>{children}</>;
}

/** Chặn route theo role và/hoặc permission */
export function Guard({ role, perms, children }: { role?: Role; perms?: Permission[]; children: ReactNode }) {
  const { user, can } = useAuth();
  if (!user) return null;
  if (role && user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  if (perms && perms.length && !can(...perms)) return <ForbiddenPage />;
  return <>{children}</>;
}
