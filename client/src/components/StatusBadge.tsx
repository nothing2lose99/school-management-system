import { Box } from '@mui/material';

export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

const TONES: Record<BadgeTone, { fg: string; bg: string }> = {
  success: { fg: '#2b8a3e', bg: '#ebfbee' },
  warning: { fg: '#d9480f', bg: '#fff4e6' },
  error: { fg: '#c92a2a', bg: '#fff5f5' },
  info: { fg: '#1971c2', bg: '#e7f5ff' },
  primary: { fg: '#3b5bdb', bg: '#edf2ff' },
  neutral: { fg: '#495057', bg: '#f1f3f5' },
};

/** Badge trạng thái dạng pill có chấm màu */
export default function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const c = TONES[tone];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.1,
        py: 0.3,
        borderRadius: 999,
        fontSize: 12.5,
        fontWeight: 600,
        lineHeight: 1.5,
        color: c.fg,
        bgcolor: c.bg,
        whiteSpace: 'nowrap',
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: c.fg }} />
      {label}
    </Box>
  );
}
