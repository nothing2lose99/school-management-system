import { Box, Stack, Typography } from '@mui/material';
import UserAvatar from './UserAvatar';
import StatusBadge, { type BadgeTone } from './StatusBadge';

/** Thẻ nhỏ hiển thị người đang được thao tác trong dialog */
export default function PersonChip({
  name,
  avatar,
  subtitle,
  badge,
}: {
  name: string;
  avatar?: string | null;
  subtitle: string;
  badge?: { label: string; tone: BadgeTone };
}) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.5, borderRadius: 2, bgcolor: 'background.default', mb: 2 }}>
      <UserAvatar name={name} src={avatar} size={40} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={600} noWrap>
          {name}
        </Typography>
        <Typography variant="body2" color="text.secondary" noWrap>
          {subtitle}
        </Typography>
      </Box>
      {badge && <StatusBadge {...badge} />}
    </Stack>
  );
}
