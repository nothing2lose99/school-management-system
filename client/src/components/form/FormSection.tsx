import type { ReactNode } from 'react';
import { Box, Divider, Grid2 as Grid, Typography } from '@mui/material';
import type { LucideIcon } from 'lucide-react';

/** Nhóm trường trong form: tiêu đề + lưới 2 cột (1 cột trên mobile) */
export default function FormSection({
  title,
  icon: Icon,
  children,
  divider = true,
}: {
  title: string;
  icon?: LucideIcon;
  children: ReactNode;
  divider?: boolean;
}) {
  return (
    <Box component="section">
      {divider && <Divider sx={{ my: 2.5 }} />}
      <Typography fontWeight={700} fontSize={15} mb={2} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {Icon && <Icon size={18} />}
        {title}
      </Typography>
      <Grid container columnSpacing={2} rowSpacing={2}>
        {children}
      </Grid>
    </Box>
  );
}

/** Ô trong lưới form */
export function FormItem({ children, full = false }: { children: ReactNode; full?: boolean }) {
  return <Grid size={{ xs: 12, sm: full ? 12 : 6 }}>{children}</Grid>;
}
