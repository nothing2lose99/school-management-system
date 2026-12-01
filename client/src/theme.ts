import { createTheme } from '@mui/material/styles';

export const SIDEBAR_WIDTH = 272;
export const SIDEBAR_COLLAPSED_WIDTH = 76;

export const theme = createTheme({
  palette: {
    primary: { main: '#3b5bdb', light: '#e8edff' },
    background: { default: '#f5f7fb', paper: '#ffffff' },
    text: { primary: '#1f2937', secondary: '#6b7280' },
    divider: '#e5e7eb',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Roboto, sans-serif',
    h5: { fontWeight: 700 },
    h6: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { border: '1px solid #e5e7eb' } },
    },
    MuiAppBar: { defaultProps: { elevation: 0 }, styleOverrides: { root: { border: 'none' } } },
    MuiDrawer: { styleOverrides: { paper: { border: 'none' } } },
    MuiDialog: { styleOverrides: { paper: { border: 'none' } } },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb' },
      },
    },
  },
});
