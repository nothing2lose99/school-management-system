import type { ReactNode } from 'react';
import { Box, Paper, Skeleton, Typography } from '@mui/material';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  color?: string;
  hint?: ReactNode;
  loading?: boolean;
}

export default function StatCard({ label, value, icon: Icon, color = '#3b5bdb', hint, loading }: StatCardProps) {
  return (
    <Paper
      sx={{
        p: { xs: 2, sm: 2.5 },
        height: '100%',
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        gap: { xs: 1.25, sm: 2 },
        alignItems: 'flex-start',
      }}
    >
      <Box
        sx={{
          width: { xs: 40, sm: 46 },
          height: { xs: 40, sm: 46 },
          borderRadius: 2.5,
          display: 'grid',
          placeItems: 'center',
          bgcolor: `${color}1a`,
          color,
          flexShrink: 0,
        }}
      >
        <Icon size={22} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h5" sx={{ mt: 0.5, lineHeight: 1.25 }}>
          {loading ? <Skeleton width={60} /> : value}
        </Typography>
        {hint && !loading && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
      </Box>
    </Paper>
  );
}
