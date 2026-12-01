import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppBar, Avatar, Box, Breadcrumbs, Chip, Drawer, IconButton, Toolbar, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ChevronRight, Menu } from 'lucide-react';
import { ROLE_LABELS } from '@sm/shared';
import { useAuth } from '../auth/AuthContext';
import { ROLE_HOME } from '../auth/guards';
import { NAVIGATION } from '../routes';
import { useLocalStorage } from '../hooks';
import { SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_WIDTH } from '../theme';
import Sidebar from './Sidebar';

export default function AppLayout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [collapsed, setCollapsed] = useLocalStorage('sm_sidebar_collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();

  const width = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  // Tiêu đề trang lấy từ cấu hình điều hướng
  const base = user ? ROLE_HOME[user.role] : '';
  const sub = location.pathname.slice(base.length).replace(/^\//, '').split('/')[0];
  const group = user ? NAVIGATION[user.role].find((g) => g.items.some((i) => i.path === sub)) : undefined;
  const current = group?.items.find((i) => i.path === sub);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      {isDesktop ? (
        <Drawer
          variant="permanent"
          sx={{
            width,
            flexShrink: 0,
            transition: theme.transitions.create('width'),
            '& .MuiDrawer-paper': {
              width,
              transition: theme.transitions.create('width'),
              borderRight: `1px solid ${theme.palette.divider}`,
              overflowX: 'hidden',
            },
          }}
        >
          <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)} />
        </Drawer>
      ) : (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH } }}
        >
          <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </Drawer>
      )}

      {/* Main */}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar position="sticky" color="inherit" sx={{ bgcolor: 'background.paper', borderBottom: `1px solid ${theme.palette.divider}` }}>
          <Toolbar sx={{ gap: 1.5 }}>
            {!isDesktop && (
              <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
                <Menu size={22} />
              </IconButton>
            )}
            {/* Breadcrumb: Nhóm nghiệp vụ › Trang hiện tại */}
            <Breadcrumbs separator={<ChevronRight size={15} />} sx={{ flex: 1, minWidth: 0, '& ol': { flexWrap: 'nowrap' } }}>
              {group?.title && isDesktop && (
                <Typography variant="body2" color="text.secondary" noWrap>
                  {group.title}
                </Typography>
              )}
              <Typography variant="body2" fontWeight={600} color="text.primary" noWrap>
                {current?.label ?? ''}
              </Typography>
            </Breadcrumbs>
            {user && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <Chip size="small" label={ROLE_LABELS[user.role]} color="primary" variant="outlined" sx={{ display: { xs: 'none', sm: 'flex' } }} />
                <Typography variant="body2" fontWeight={600} sx={{ display: { xs: 'none', sm: 'block' } }}>
                  {user.fullName}
                </Typography>
                <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 15 }}>
                  {user.fullName.split(' ').pop()?.[0]?.toUpperCase() ?? '?'}
                </Avatar>
              </Box>
            )}
          </Toolbar>
        </AppBar>

        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3 } }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
