import type { ReactNode } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { AlertTriangle, Inbox, RotateCw, type LucideIcon } from 'lucide-react';

interface EmptyProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Trạng thái rỗng */
export function EmptyState({ icon: Icon = Inbox, title, description, action }: EmptyProps) {
  return (
    <Box sx={{ textAlign: 'center', py: 7, px: 2 }}>
      <Box sx={{ width: 64, height: 64, mx: 'auto', borderRadius: '50%', bgcolor: 'background.default', display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
        <Icon size={28} strokeWidth={1.6} />
      </Box>
      <Typography fontWeight={600} mt={2}>
        {title}
      </Typography>
      {description && (
        <Typography variant="body2" color="text.secondary" mt={0.5} maxWidth={380} mx="auto">
          {description}
        </Typography>
      )}
      {action && <Box mt={2}>{action}</Box>}
    </Box>
  );
}

/** Trạng thái lỗi có nút thử lại */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Box sx={{ textAlign: 'center', py: 7, px: 2 }}>
      <Box sx={{ width: 64, height: 64, mx: 'auto', borderRadius: '50%', bgcolor: '#fff5f5', display: 'grid', placeItems: 'center', color: 'error.main' }}>
        <AlertTriangle size={28} strokeWidth={1.6} />
      </Box>
      <Typography fontWeight={600} mt={2}>
        Không tải được dữ liệu
      </Typography>
      <Typography variant="body2" color="text.secondary" mt={0.5}>
        {message}
      </Typography>
      {onRetry && (
        <Button variant="outlined" size="small" startIcon={<RotateCw size={15} />} onClick={onRetry} sx={{ mt: 2 }}>
          Thử lại
        </Button>
      )}
    </Box>
  );
}
