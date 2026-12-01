import { Fragment } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Tooltip,
  Typography,
} from '@mui/material';
import { GraduationCap, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { Role } from '@sm/shared';
import { useAuth } from '../auth/AuthContext';
import { ROLE_HOME } from '../auth/guards';
import { NAVIGATION } from '../routes';

const PORTAL_LABEL: Record<Role, string> = {
  admin: 'Admin Portal',
  teacher: 'Teacher Portal',
  student: 'Student Portal',
};

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export default function Sidebar({ collapsed, onToggleCollapse, onNavigate }: SidebarProps) {
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const base = ROLE_HOME[user.role];
  const groups = NAVIGATION[user.role]
    .map((g) => ({ ...g, items: g.items.filter((i) => can(...i.perms)) }))
    .filter((g) => g.items.length > 0);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const itemSx = {
    borderRadius: 2,
    mb: 0.25,
    minHeight: 42,
    px: collapsed ? 0 : 1.5,
    justifyContent: collapsed ? 'center' : 'flex-start',
    color: 'text.primary',
    '& .MuiListItemIcon-root': { color: 'text.secondary', minWidth: collapsed ? 0 : 36, justifyContent: 'center' },
    '&.active': {
      bgcolor: 'primary.light',
      color: 'primary.main',
      '& .MuiListItemIcon-root': { color: 'primary.main' },
      '& .MuiListItemText-primary': { fontWeight: 600 },
    },
  } as const;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 1.5, overflowX: 'hidden' }}>
      {/* Brand */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: collapsed ? 0 : 1, py: 1, justifyContent: collapsed ? 'center' : 'flex-start' }}>
        <Box sx={{ color: 'primary.main', display: 'flex', flexShrink: 0 }}>
          <GraduationCap size={30} />
        </Box>
        {!collapsed && (
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={700} noWrap>
              School Management
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {PORTAL_LABEL[user.role]}
            </Typography>
          </Box>
        )}
      </Box>

      <Divider sx={{ my: 1.5 }} />

      {/* Navigation */}
      <Box component="nav" sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        {groups.map((group, gi) => (
          <List
            key={group.title ?? `g${gi}`}
            dense
            disablePadding
            subheader={
              group.title ? (
                collapsed ? (
                  <Divider sx={{ my: 1 }} />
                ) : (
                  <ListSubheader
                    disableSticky
                    sx={{ bgcolor: 'transparent', px: 1, lineHeight: '32px', mt: 1, fontSize: 12.5, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'text.secondary' }}
                  >
                    {group.title}
                  </ListSubheader>
                )
              ) : undefined
            }
          >
            {group.items.map((item) => {
              const Icon = item.icon;
              const to = item.path ? `${base}/${item.path}` : base;
              const button = (
                <ListItemButton component={NavLink} to={to} end={item.path === ''} onClick={onNavigate} sx={itemSx}>
                  <ListItemIcon>
                    <Icon size={19} strokeWidth={1.8} />
                  </ListItemIcon>
                  {!collapsed && <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 14.5, noWrap: true }} />}
                </ListItemButton>
              );
              return (
                <Fragment key={item.path || 'home'}>
                  {collapsed ? (
                    <Tooltip title={item.label} placement="right">
                      {button}
                    </Tooltip>
                  ) : (
                    button
                  )}
                </Fragment>
              );
            })}
          </List>
        ))}
      </Box>

      <Divider sx={{ my: 1.5 }} />

      {/* Footer */}
      <List dense disablePadding>
        <Tooltip title={collapsed ? 'Đăng xuất' : ''} placement="right">
          <ListItemButton onClick={handleLogout} sx={itemSx}>
            <ListItemIcon>
              <LogOut size={19} strokeWidth={1.8} />
            </ListItemIcon>
            {!collapsed && <ListItemText primary="Đăng xuất" primaryTypographyProps={{ fontSize: 14.5 }} />}
          </ListItemButton>
        </Tooltip>
      </List>

      {onToggleCollapse && (
        <Box sx={{ display: 'flex', justifyContent: collapsed ? 'center' : 'flex-end', mt: 1 }}>
          <Tooltip title={collapsed ? 'Mở rộng' : 'Thu gọn'} placement="right">
            <IconButton size="small" onClick={onToggleCollapse} aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}>
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}
