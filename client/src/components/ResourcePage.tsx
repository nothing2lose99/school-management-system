import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { patchParams, slugify } from '../urlFilters';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  ListItemText,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
  Alert,
  LinearProgress,
} from '@mui/material';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useFetch } from '../hooks';
import { useToast } from './Toast';
import ConfirmDialog from './ConfirmDialog';
import PageHeader from './PageHeader';

export interface Option {
  value: string | number;
  label: string;
  /** Giá trị hiển thị trên URL khi dùng làm bộ lọc (mặc định = value) */
  param?: string;
}

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'email' | 'select' | 'multiselect' | 'password';
  /** Danh sách lựa chọn, có thể phụ thuộc giá trị form hiện tại */
  options?: Option[] | ((form: Record<string, unknown>) => Option[]);
  required?: boolean;
  /** Chỉ hiển thị khi tạo mới */
  createOnly?: boolean;
  half?: boolean;
  helperText?: string | ((form: Record<string, unknown>) => string | undefined);
  /** Khi trường này đổi giá trị thì xóa giá trị các trường phụ thuộc */
  resets?: string[];
  disabledWhen?: (form: Record<string, unknown>) => boolean;
}

export interface FilterDef<T> {
  label: string;
  /** Tên param trên URL (mặc định: slug của label) */
  param?: string;
  options: Option[];
  match: (row: T, value: string) => boolean;
  minWidth?: number;
}

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  hideOnMobile?: boolean;
  align?: 'left' | 'right' | 'center';
}

interface Props<T extends { id: string }> {
  title: string;
  subtitle?: string;
  endpoint: string;
  entityLabel: string;
  columns: Column<T>[];
  fields: FieldDef[];
  emptyItem: Record<string, unknown>;
  searchText: (row: T) => string;
  /** Bộ lọc bổ sung */
  filter?: FilterDef<T>;
  /** Nhiều bộ lọc */
  filters?: FilterDef<T>[];
  /** Chuyển dữ liệu dòng sang giá trị form khi sửa */
  toForm?: (row: T) => Record<string, unknown>;
  /** Chuẩn hóa dữ liệu form trước khi gửi */
  toPayload?: (form: Record<string, unknown>, editing: T | null) => Record<string, unknown>;
  rowActions?: (row: T, reload: () => void) => ReactNode;
  canDelete?: (row: T) => boolean;
  /** Nội dung chèn dưới tiêu đề trang (vd: Tabs) */
  tabs?: ReactNode;
  /** Gọi sau khi thêm / sửa / xóa thành công (vd: tải lại dữ liệu tra cứu) */
  onChanged?: () => void;
}

export default function ResourcePage<T extends { id: string }>(props: Props<T>) {
  const { title, subtitle, endpoint, entityLabel, columns, fields, emptyItem, searchText, filter, filters: filterList, toForm, toPayload, rowActions, canDelete, tabs, onChanged } = props;
  const allFilters = useMemo(() => [...(filter ? [filter] : []), ...(filterList ?? [])], [filter, filterList]);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const toast = useToast();
  const { data, loading, error, reload } = useFetch<T[]>(endpoint, []);

  // Bộ lọc + tìm kiếm lưu trên URL bằng giá trị dễ đọc (vd: ?subject=INT2301&status=ongoing)
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const paramOf = (f: FilterDef<T>) => f.param ?? slugify(f.label);
  const urlValueOf = (o: Option) => o.param ?? String(o.value);
  const filterValues = useMemo(
    () =>
      Object.fromEntries(
        allFilters.map((f, i) => {
          const v = params.get(f.param ?? slugify(f.label));
          const opt = v ? f.options.find((o) => (o.param ?? String(o.value)).toLowerCase() === v.toLowerCase()) : undefined;
          return [i, opt ? String(opt.value) : ''];
        }),
      ) as Record<number, string>,
    [allFilters, params],
  );
  const setQuery = (q: string) => setParams(patchParams(params, { q: q.trim() ? q : null }), { replace: true });
  const setFilter = (f: FilterDef<T>, value: string) => {
    const opt = f.options.find((o) => String(o.value) === value);
    setParams(patchParams(params, { [paramOf(f)]: opt ? urlValueOf(opt) : null }), { replace: true });
  };
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [editing, setEditing] = useState<T | null>(null);
  const [form, setForm] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter(
      (r) => (!q || searchText(r).toLowerCase().includes(q)) && allFilters.every((f, i) => !filterValues[i] || f.match(r, filterValues[i])),
    );
  }, [data, query, filterValues, allFilters, searchText]);

  const visibleColumns = columns.filter((c) => !(isMobile && c.hideOnMobile));

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyItem });
    setFormError(null);
  };
  const openEdit = (row: T) => {
    setEditing(row);
    setForm(toForm ? toForm(row) : { ...(row as unknown as Record<string, unknown>) });
    setFormError(null);
  };
  const close = () => setForm(null);

  const save = async () => {
    if (!form) return;
    for (const f of fields) {
      if (f.required && !(f.createOnly && editing) && (form[f.name] === undefined || form[f.name] === '')) {
        return setFormError(`Vui lòng nhập ${f.label.toLowerCase()}`);
      }
    }
    setSaving(true);
    try {
      const payload = toPayload ? toPayload(form, editing) : form;
      if (editing) await api.put(`${endpoint}/${editing.id}`, payload);
      else await api.post(endpoint, payload);
      toast(editing ? `Đã cập nhật ${entityLabel}` : `Đã thêm ${entityLabel}`);
      close();
      reload();
      onChanged?.();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await api.delete(`${endpoint}/${deleting.id}`);
      toast(`Đã xóa ${entityLabel}`);
      reload();
      onChanged?.();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setDeleting(null);
    }
  };

  const renderField = (f: FieldDef) => {
    if (f.createOnly && editing) return null;
    const value = form?.[f.name];
    const current = form ?? {};
    const set = (v: unknown) =>
      setForm((prev) => ({ ...prev, [f.name]: v, ...Object.fromEntries((f.resets ?? []).map((k) => [k, ''])) }));
    const options = typeof f.options === 'function' ? f.options(current) : f.options;
    const helperText = typeof f.helperText === 'function' ? f.helperText(current) : f.helperText;
    const common = {
      fullWidth: true,
      label: f.label,
      required: f.required,
      helperText,
      size: 'small' as const,
      disabled: f.disabledWhen?.(current) ?? false,
    };

    let input: ReactNode;
    if (f.type === 'select') {
      input = (
        <TextField select {...common} value={value ?? ''} onChange={(e) => set(e.target.value)}>
          {!f.required && (
            <MenuItem value="">
              <em>— Không chọn —</em>
            </MenuItem>
          )}
          {options?.map((o) => (
            <MenuItem key={o.value} value={o.value}>
              {o.label}
            </MenuItem>
          ))}
        </TextField>
      );
    } else if (f.type === 'multiselect') {
      const arr = (value as (string | number)[]) ?? [];
      input = (
        <TextField
          select
          {...common}
          value={arr}
          onChange={(e) => set(e.target.value)}
          SelectProps={{
            multiple: true,
            renderValue: (sel) =>
              (sel as (string | number)[]).map((v) => options?.find((o) => o.value === v)?.label ?? v).join(', '),
          }}
        >
          {options?.map((o) => (
            <MenuItem key={o.value} value={o.value}>
              <Checkbox size="small" checked={arr.includes(o.value)} />
              <ListItemText primary={o.label} />
            </MenuItem>
          ))}
        </TextField>
      );
    } else {
      input = (
        <TextField
          {...common}
          type={f.type ?? 'text'}
          value={value ?? ''}
          onChange={(e) => set(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
          InputLabelProps={f.type === 'date' ? { shrink: true } : undefined}
        />
      );
    }
    return (
      <Grid key={f.name} size={{ xs: 12, sm: f.half ? 6 : 12 }}>
        {input}
      </Grid>
    );
  };

  return (
    <Box>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={openCreate}>
            Thêm {entityLabel}
          </Button>
        }
      />
      {tabs}

      <Paper>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', flexDirection: { xs: 'column', sm: 'row' } }}>
          <TextField
            size="small"
            placeholder="Tìm kiếm..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            sx={{ flex: 1, maxWidth: { sm: 360 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={17} />
                </InputAdornment>
              ),
            }}
          />
          {allFilters.map((f, i) => (
            <TextField
              key={f.label}
              select
              size="small"
              label={f.label}
              value={filterValues[i] ?? ''}
              onChange={(e) => {
                setFilter(f, e.target.value);
                setPage(0);
              }}
              sx={{ minWidth: f.minWidth ?? 170 }}
            >
              <MenuItem value="">Tất cả</MenuItem>
              {f.options.map((o) => (
                <MenuItem key={o.value} value={String(o.value)}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          ))}
        </Box>

        {loading && <LinearProgress />}
        {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {visibleColumns.map((c) => (
                  <TableCell key={c.key} align={c.align} sx={{ whiteSpace: 'nowrap' }}>
                    {c.label}
                  </TableCell>
                ))}
                <TableCell align="right" sx={{ width: 120 }}>
                  Thao tác
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((row) => (
                <TableRow key={row.id} hover>
                  {visibleColumns.map((c) => (
                    <TableCell key={c.key} align={c.align}>
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '')}
                    </TableCell>
                  ))}
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {rowActions?.(row, reload)}
                    <Tooltip title="Sửa">
                      <IconButton size="small" onClick={() => openEdit(row)}>
                        <Pencil size={16} />
                      </IconButton>
                    </Tooltip>
                    {(!canDelete || canDelete(row)) && (
                      <Tooltip title="Xóa">
                        <IconButton size="small" color="error" onClick={() => setDeleting(row)}>
                          <Trash2 size={16} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!loading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={visibleColumns.length + 1}>
                    <Typography color="text.secondary" align="center" py={3}>
                      Không có dữ liệu
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={rows.length}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
          labelRowsPerPage="Số dòng"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`}
        />
      </Paper>

      <Dialog open={!!form} onClose={close} fullWidth maxWidth="sm" fullScreen={isMobile}>
        <DialogTitle>{editing ? `Cập nhật ${entityLabel}` : `Thêm ${entityLabel}`}</DialogTitle>
        <DialogContent>
          {formError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formError}
            </Alert>
          )}
          <Grid container spacing={2} sx={{ pt: 1 }}>
            {fields.map(renderField)}
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close}>Hủy</Button>
          <Button variant="contained" onClick={save} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        title={`Xóa ${entityLabel}`}
        message={`Bạn có chắc muốn xóa ${entityLabel} này? Thao tác không thể hoàn tác.`}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </Box>
  );
}
