import { Box, Typography } from '@mui/material';
import { FileQuestion } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <Box sx={{ textAlign: 'center', py: 10, color: 'text.secondary' }}>
      <FileQuestion size={56} />
      <Typography variant="h5" color="text.primary" mt={2}>
        Không tìm thấy trang
      </Typography>
      <Typography mt={1}>Trang bạn truy cập không tồn tại hoặc đã bị gỡ bỏ.</Typography>
    </Box>
  );
}
