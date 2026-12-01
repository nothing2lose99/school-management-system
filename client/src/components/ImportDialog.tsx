import { useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../api';
import { useToast } from './Toast';

interface ImportResult {
  total: number;
  created: number;
  failed: { row: number; name: string; errors: string[] }[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
  /** Ví dụ: '/students' → dùng '/students/import' và '/students/import-template' */
  endpoint: string;
  /** Ví dụ: 'sinh viên' */
  entityLabel: string;
  templateFileName: string;
  hint?: string;
}

/** Dialog import Excel dùng chung cho các module */
export default function ImportDialog({ open, onClose, onImported, endpoint, entityLabel, templateFileName, hint }: Props) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const reset = () => {
    setFile(null);
    setError(null);
    setResult(null);
  };
  const close = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const choose = (f?: File) => {
    if (!f) return;
    setResult(null);
    if (!/\.xlsx$/i.test(f.name)) return setError('Chỉ hỗ trợ file Excel .xlsx');
    if (f.size > 10 * 1024 * 1024) return setError('File tối đa 10 MB');
    setError(null);
    setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.upload<ImportResult>(`${endpoint}/import`, file);
      setResult(r);
      if (r.created) {
        toast(`Đã import ${r.created}/${r.total} ${entityLabel}`);
        onImported();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>Import {entityLabel} từ Excel</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert
            severity="info"
            action={
              <Button
                size="small"
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                startIcon={<Download size={15} />}
                onClick={() => api.download(`${endpoint}/import-template`, templateFileName).catch((e: Error) => toast(e.message, 'error'))}
              >
                Tải file mẫu
              </Button>
            }
          >
            {hint ?? 'Dùng file mẫu để đúng định dạng cột. Mã, tên đăng nhập và mật khẩu có thể để trống để hệ thống tự sinh.'}
          </Alert>

          <Box
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              choose(e.dataTransfer.files[0]);
            }}
            sx={{
              border: '2px dashed',
              borderColor: dragOver ? 'primary.main' : 'divider',
              bgcolor: dragOver ? 'primary.light' : 'background.default',
              borderRadius: 3,
              p: 4,
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all .15s',
            }}
          >
            <Box sx={{ color: file ? 'success.main' : 'text.secondary' }}>{file ? <FileSpreadsheet size={36} /> : <Upload size={36} />}</Box>
            <Typography fontWeight={600} mt={1}>
              {file ? file.name : 'Kéo thả file vào đây hoặc bấm để chọn'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {file ? `${(file.size / 1024).toFixed(1)} KB` : 'File .xlsx, tối đa 10 MB, 1000 dòng'}
            </Typography>
            <input
              ref={input}
              type="file"
              hidden
              accept=".xlsx"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </Box>

          {busy && <LinearProgress />}
          {error && <Alert severity="error">{error}</Alert>}

          {result && (
            <>
              <Alert severity={result.failed.length ? (result.created ? 'warning' : 'error') : 'success'}>
                Thành công <b>{result.created}</b>/{result.total} dòng
                {result.failed.length > 0 && <> · Lỗi <b>{result.failed.length}</b> dòng</>}
              </Alert>
              {result.failed.length > 0 && (
                <Box sx={{ maxHeight: 260, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 2 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ width: 60 }}>Dòng</TableCell>
                        <TableCell>Họ tên</TableCell>
                        <TableCell>Lỗi</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {result.failed.map((f) => (
                        <TableRow key={f.row}>
                          <TableCell>{f.row}</TableCell>
                          <TableCell>{f.name || '—'}</TableCell>
                          <TableCell sx={{ color: 'error.main', fontSize: 13 }}>
                            {f.errors.map((e) => (
                              <div key={e}>{e}</div>
                            ))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={busy}>
          {result ? 'Đóng' : 'Hủy'}
        </Button>
        {!result ? (
          <Button variant="contained" startIcon={<Upload size={17} />} onClick={submit} disabled={!file || busy}>
            Import
          </Button>
        ) : (
          <Button variant="outlined" onClick={reset}>
            Import file khác
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
