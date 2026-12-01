import { Box, Typography } from '@mui/material';
import { ShieldX } from 'lucide-react';

export default function ForbiddenPage() {
  return (
    <Box sx={{ textAlign: 'center', py: 10, color: 'text.secondary' }}>
      <ShieldX size={56} />
      <Typography variant="h5" color="text.primary" mt={2}>
        Không có quyền truy cập
      </Typography>
      <Typography mt={1}>Tài khoản của bạn không được phép sử dụng chức năng này.</Typography>
    </Box>
  );
}
