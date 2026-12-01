import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { encodePatch, hasUnresolved, listCodec, patchParams, readFilters, subjectFromParam, subjectToParam, type ParamCodec } from '../../../urlFilters';
import {
  Badge,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Download,
  Eye,
  Filter,
  FilterX,
  KeyRound,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCcw,
  School,
  Search,
  SquareUser,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEGREES,
  DEPARTMENTS,
  GENDER_LABELS,
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  type Paginated,
  type TeacherListItem,
  type TeacherStatus,
} from '@sm/shared';
import { api, toQuery } from '../../../api';
import { useDebounce, useFetch, useLocalStorage } from '../../../hooks';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import PageHeader from '../../../components/PageHeader';
import DataTable, { ColumnVisibilityButton, type DataColumn, type SortState } from '../../../components/DataTable';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';
import ConfirmDialog from '../../../components/ConfirmDialog';
import ImportDialog from '../../../components/ImportDialog';
import { EmptyState } from '../../../components/States';
import { useTeacherActions, type TeacherAction } from './useTeacherActions';
import { DEFAULT_HIDDEN_TEACHER_COLUMNS, formatDate, teacherStatusBadge } from './teacherUi';

const FILTER_KEYS = ['status', 'gender', 'department', 'degree', 'subjectId', 'homeroom', 'startFrom', 'startTo'] as const;

/* ------------------------------------------------------------------ */
/* Menu thao tác trên mỗi dòng                                         */
/* ------------------------------------------------------------------ */
function RowActions({ row, onAction, onView }: { row: TeacherListItem; onAction: (a: TeacherAction) => void; onView: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const item = (icon: ReactNode, label: string, fn: () => void, color?: string) => (
    <MenuItem
      onClick={() => {
        setAnchor(null);
        fn();
      }}
      sx={{ color }}
    >
      <ListItemIcon sx={{ color: color ?? 'text.secondary' }}>{icon}</ListItemIcon>
      <ListItemText primaryTypographyProps={{ fontSize: 14 }}>{label}</ListItemText>
    </MenuItem>
  );
  return (
    <>
      <Tooltip title="Thao tác">
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            setAnchor(e.currentTarget);
          }}
          aria-label={`Thao tác cho ${row.fullName}`}
        >
          <MoreVertical size={18} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {item(<Eye size={17} />, 'Xem chi tiết', onView)}
        {item(<Pencil size={17} />, 'Chỉnh sửa', () => onAction('edit'))}
        {row.status === 'working' && item(<School size={17} />, 'Phân công đứng lớp', () => onAction('homeroom'))}
        {item(<RefreshCcw size={17} />, 'Thay đổi trạng thái', () => onAction('status'))}
        {item(<KeyRound size={17} />, 'Reset mật khẩu', () => onAction('reset-password'))}
        <Divider />
        {item(<Trash2 size={17} />, 'Xóa', () => onAction('delete'), '#c92a2a')}
      </Menu>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Trang danh sách                                                     */
/* ------------------------------------------------------------------ */
export default function TeachersPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const [params, setParams] = useSearchParams();

  const page = Math.max(0, Number(params.get('page') ?? 1) - 1);
  const pageSize = Number(params.get('pageSize') ?? 10);
  const sort: SortState = { by: params.get('sort') ?? 'code', order: (params.get('order') as 'asc' | 'desc') ?? 'asc' };
  // URL dùng giá trị dễ đọc: ?subject=INT2301&department=khoa-cong-nghe-thong-tin&degree=thac-si (API vẫn nhận ID)
  const codecs = useMemo<Partial<Record<(typeof FILTER_KEYS)[number], ParamCodec>>>(
    () => ({
      subjectId: { param: 'subject', toUrl: (id) => subjectToParam(lk.subjects, id), fromUrl: (v) => subjectFromParam(lk.subjects, v) },
      department: listCodec('department', DEPARTMENTS),
      degree: listCodec('degree', DEGREES),
    }),
    [lk.subjects],
  );
  const filters = readFilters(params, FILTER_KEYS, codecs);
  const waitingLookups = lk.loading && hasUnresolved(params, filters, codecs);
  const activeFilterCount = FILTER_KEYS.filter((k) => filters[k]).length;

  const updateParams = (patch: Record<string, string | number | null>, resetPage = true) => {
    const next = patchParams(params, encodePatch(patch, codecs));
    if (resetPage) next.delete('page');
    setParams(next, { replace: true });
  };

  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebounce(search);
  useEffect(() => {
    if ((params.get('q') ?? '') !== debounced) updateParams({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const [showFilters, setShowFilters] = useState(activeFilterCount > 0);
  const [hidden, setHidden] = useLocalStorage<string[]>('sm_teachers_hidden_cols', DEFAULT_HIDDEN_TEACHER_COLUMNS);
  const [selected, setSelected] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkMenu, setBulkMenu] = useState<HTMLElement | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);

  const query = toQuery({ q: params.get('q'), ...filters, sort: sort.by, order: sort.order, page: page + 1, pageSize });
  const list = useFetch<Paginated<TeacherListItem> | null>(waitingLookups ? null : `/teachers${query}`, null);
  const actions = useTeacherActions(() => list.reload());

  /* ---------- Cột ---------- */
  const columns: DataColumn<TeacherListItem>[] = useMemo(
    () => [
      { id: 'stt', label: 'STT', render: (_r, i) => i + 1, width: 56, hideable: false },
      {
        id: 'code',
        label: 'Mã GV',
        sortKey: 'code',
        render: (r) => (
          <Typography fontSize={14} fontWeight={600} color="primary.main">
            {r.code}
          </Typography>
        ),
      },
      { id: 'avatar', label: 'Avatar', render: (r) => <UserAvatar name={r.fullName} src={r.avatar} size={34} />, width: 64 },
      {
        id: 'fullName',
        label: 'Họ và tên',
        sortKey: 'fullName',
        hideable: false,
        minWidth: 180,
        render: (r) => (
          <Typography fontSize={14} fontWeight={500}>
            {r.fullName}
          </Typography>
        ),
      },
      { id: 'gender', label: 'Giới tính', sortKey: 'gender', render: (r) => GENDER_LABELS[r.gender] },
      { id: 'dateOfBirth', label: 'Ngày sinh', sortKey: 'dateOfBirth', render: (r) => formatDate(r.dateOfBirth) },
      { id: 'department', label: 'Khoa / Bộ môn', sortKey: 'department', render: (r) => r.department || '—' },
      { id: 'degree', label: 'Học vị', sortKey: 'degree', render: (r) => r.degree || '—' },
      { id: 'status', label: 'Trạng thái', sortKey: 'status', render: (r) => <StatusBadge {...teacherStatusBadge(r.status)} /> },
      { id: 'position', label: 'Chức vụ', sortKey: 'position', render: (r) => r.position || '—' },
      {
        id: 'subjects',
        label: 'Môn giảng dạy',
        render: (r) =>
          r.subjectNames.length ? (
            <Stack direction="row" spacing={0.5}>
              {r.subjectNames.slice(0, 2).map((n) => (
                <Chip key={n} size="small" label={n} />
              ))}
              {r.subjectNames.length > 2 && <Chip size="small" variant="outlined" label={`+${r.subjectNames.length - 2}`} />}
            </Stack>
          ) : (
            <Typography fontSize={13} color="text.disabled">
              Chưa phân công
            </Typography>
          ),
      },
      {
        id: 'homeroom',
        label: 'Lớp đứng lớp',
        render: (r) =>
          r.homeroomClasses.length ? (
            <Stack direction="row" spacing={0.5}>
              {r.homeroomClasses.map((c) => (
                <Chip key={c.id} size="small" color="primary" variant="outlined" label={c.name} />
              ))}
            </Stack>
          ) : (
            '—'
          ),
      },
      { id: 'periods', label: 'Tiết/tuần', sortKey: 'periodsPerWeek', align: 'center', render: (r) => r.periodsPerWeek || '—' },
      { id: 'email', label: 'Email', sortKey: 'email', render: (r) => r.email || '—' },
      { id: 'phone', label: 'Số điện thoại', render: (r) => r.phone || '—' },
      { id: 'startDate', label: 'Ngày vào làm', sortKey: 'startDate', render: (r) => formatDate(r.startDate) },
      {
        id: 'actions',
        label: 'Thao tác',
        align: 'right',
        hideable: false,
        sticky: 'right',
        width: 80,
        render: (r) => <RowActions row={r} onAction={(a) => actions.run(a, r)} onView={() => navigate(r.id)} />,
      },
    ],
    [navigate, actions],
  );

  /* ---------- Bộ lọc ---------- */
  const statusSet = new Set(filters.status ? filters.status.split(',') : []);
  const toggleStatus = (s: TeacherStatus) => {
    const next = new Set(statusSet);
    next.has(s) ? next.delete(s) : next.add(s);
    updateParams({ status: [...next].join(',') });
  };
  const clearFilters = () => updateParams(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])));

  const filterSelect = (key: (typeof FILTER_KEYS)[number], label: string, options: { value: string; label: string }[]) => (
    <TextField select fullWidth size="small" label={label} value={filters[key]} onChange={(e) => updateParams({ [key]: e.target.value })}>
      <MenuItem value="">Tất cả</MenuItem>
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
  const asOptions = (arr: readonly string[]) => arr.map((v) => ({ value: v, label: v }));

  /* ---------- Hàng loạt ---------- */
  const bulk = async (body: { action: 'delete' | 'status'; status?: TeacherStatus }) => {
    try {
      const r = await api.post<{ affected: number; skipped: { code: string; reason: string }[] }>('/teachers/bulk', { ids: selected, ...body });
      if (r.skipped.length) {
        toast(`Đã cập nhật ${r.affected} giáo viên. Bỏ qua ${r.skipped.length}: ${r.skipped.map((s) => `${s.code} (${s.reason})`).join('; ')}`, r.affected ? 'info' : 'error');
      } else toast(`Đã cập nhật ${r.affected} giáo viên`);
      setSelected([]);
      list.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const exportExcel = (onlySelected = false) => {
    const q = onlySelected ? toQuery({ ids: selected.join(','), sort: sort.by, order: sort.order }) : toQuery({ q: params.get('q'), ...filters, sort: sort.by, order: sort.order });
    api
      .download(`/teachers/export${q}`, 'danh-sach-giao-vien.xlsx')
      .then(() => toast('Đã xuất file Excel', 'info'))
      .catch((e: Error) => toast(e.message, 'error'));
  };

  const hasQuery = !!params.get('q') || activeFilterCount > 0;

  return (
    <Box>
      <PageHeader
        title="Quản lý giáo viên"
        subtitle="Hồ sơ, chuyên môn, phân công và tài khoản giáo viên"
        actions={
          <>
            {/* <Button variant="outlined" startIcon={<Upload size={17} />} onClick={() => setImportOpen(true)}>
              Import Excel
            </Button> */}
            {/* <Button variant="outlined" startIcon={<Download size={17} />} onClick={() => exportExcel(false)}>
              Export Excel
            </Button> */}
            <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => actions.run('create')}>
              Thêm giáo viên
            </Button>
          </>
        }
      />

      <Paper>
        {/* Thanh công cụ */}
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ p: 2 }} alignItems={{ md: 'center' }}>
          <TextField
            size="small"
            placeholder="Tìm theo mã, họ tên, email, SĐT, chuyên ngành..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flex: 1, maxWidth: { md: 440 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={17} />
                </InputAdornment>
              ),
              endAdornment: search && (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setSearch('')} aria-label="Xóa tìm kiếm">
                    <X size={15} />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Stack direction="row" spacing={1} sx={{ ml: { md: 'auto' } }}>
            <Badge badgeContent={activeFilterCount} color="primary">
              <Button
                variant={showFilters ? 'contained' : 'outlined'}
                color={showFilters ? 'primary' : 'inherit'}
                startIcon={<Filter size={17} />}
                onClick={() => setShowFilters((v) => !v)}
                sx={{ borderColor: 'divider' }}
              >
                Bộ lọc
              </Button>
            </Badge>
            <ColumnVisibilityButton columns={columns} hidden={hidden} onChange={setHidden} defaultHidden={DEFAULT_HIDDEN_TEACHER_COLUMNS} />
          </Stack>
        </Stack>

        {/* Bộ lọc nâng cao */}
        <Collapse in={showFilters} unmountOnExit>
          <Box sx={{ px: 2, pb: 2 }}>
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.default' }}>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>{filterSelect('department', 'Khoa / Bộ môn', asOptions(DEPARTMENTS))}</Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>{filterSelect('degree', 'Học vị', asOptions(DEGREES))}</Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2.5 }}>{filterSelect('subjectId', 'Môn giảng dạy', lk.subjects.map((s) => ({ value: s.id, label: s.name })))}</Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2.5 }}>
                  {filterSelect('homeroom', 'Đứng lớp', [
                    { value: 'yes', label: 'Đang đứng lớp' },
                    { value: 'no', label: 'Chưa đứng lớp' },
                  ])}
                </Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>{filterSelect('gender', 'Giới tính', Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label })))}</Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                  <TextField fullWidth size="small" type="date" label="Vào làm từ" InputLabelProps={{ shrink: true }} value={filters.startFrom} onChange={(e) => updateParams({ startFrom: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                  <TextField fullWidth size="small" type="date" label="đến" InputLabelProps={{ shrink: true }} value={filters.startTo} onChange={(e) => updateParams({ startTo: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 12, md: 8 }}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ height: '100%' }}>
                    <Typography variant="body2" color="text.secondary" mr={0.5}>
                      Trạng thái:
                    </Typography>
                    {TEACHER_STATUSES.map((st) => (
                      <Chip
                        key={st}
                        size="small"
                        label={TEACHER_STATUS_LABELS[st]}
                        onClick={() => toggleStatus(st)}
                        color={statusSet.has(st) ? 'primary' : 'default'}
                        variant={statusSet.has(st) ? 'filled' : 'outlined'}
                      />
                    ))}
                    <Box sx={{ flex: 1 }} />
                    <Button size="small" startIcon={<FilterX size={15} />} onClick={clearFilters} disabled={!activeFilterCount}>
                      Xóa bộ lọc
                    </Button>
                  </Stack>
                </Grid>
              </Grid>
            </Box>
          </Box>
        </Collapse>

        {/* Thao tác hàng loạt */}
        {selected.length > 0 && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2, py: 1, bgcolor: 'primary.light', borderTop: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Typography fontWeight={600} fontSize={14} color="primary.main" mr={1}>
              Đã chọn {selected.length} giáo viên
            </Typography>
            <Button size="small" startIcon={<RefreshCcw size={15} />} onClick={(e) => setBulkMenu(e.currentTarget)}>
              Đổi trạng thái
            </Button>
            <Button size="small" startIcon={<Download size={15} />} onClick={() => exportExcel(true)}>
              Export đã chọn
            </Button>
            <Button size="small" color="error" startIcon={<Trash2 size={15} />} onClick={() => setBulkDelete(true)}>
              Xóa
            </Button>
            <Box sx={{ flex: 1 }} />
            <Button size="small" color="inherit" onClick={() => setSelected([])}>
              Bỏ chọn
            </Button>
            <Menu anchorEl={bulkMenu} open={!!bulkMenu} onClose={() => setBulkMenu(null)}>
              {TEACHER_STATUSES.map((st) => (
                <MenuItem
                  key={st}
                  onClick={() => {
                    setBulkMenu(null);
                    bulk({ action: 'status', status: st });
                  }}
                >
                  <StatusBadge {...teacherStatusBadge(st)} />
                </MenuItem>
              ))}
            </Menu>
          </Stack>
        )}

        <DataTable
          columns={columns}
          rows={list.data?.items ?? []}
          rowKey={(r) => r.id}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          hiddenColumns={hidden}
          sort={sort}
          onSortChange={(s2) => updateParams({ sort: s2.by, order: s2.order })}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          page={page}
          pageSize={pageSize}
          total={list.data?.total ?? 0}
          onPageChange={(p) => updateParams({ page: p + 1 }, false)}
          onPageSizeChange={(n) => updateParams({ pageSize: n })}
          onRowClick={(r) => navigate(r.id)}
          empty={
            hasQuery ? (
              <EmptyState
                icon={Search}
                title="Không tìm thấy giáo viên phù hợp"
                description="Thử thay đổi từ khóa hoặc bộ lọc."
                action={
                  <Button
                    size="small"
                    onClick={() => {
                      setSearch('');
                      updateParams({ q: null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])) });
                    }}
                  >
                    Xóa tìm kiếm & bộ lọc
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={SquareUser}
                title="Chưa có giáo viên nào"
                description="Thêm giáo viên mới hoặc import từ file Excel."
                action={
                  <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={() => actions.run('create')}>
                    Thêm giáo viên
                  </Button>
                }
              />
            )
          }
        />
      </Paper>

      {actions.element}
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={list.reload}
        endpoint="/teachers"
        entityLabel="giáo viên"
        templateFileName="mau-import-giao-vien.xlsx"
        hint="Dùng file mẫu để đúng định dạng cột. Mã GV, tên đăng nhập và mật khẩu có thể để trống để hệ thống tự sinh."
      />
      <ConfirmDialog
        open={bulkDelete}
        title="Xóa giáo viên đã chọn"
        message={`Xóa ${selected.length} giáo viên? Giáo viên còn lịch dạy trong học kỳ hiện tại hoặc đang đứng lớp sẽ được bỏ qua.`}
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => {
          setBulkDelete(false);
          bulk({ action: 'delete' });
        }}
      />
    </Box>
  );
}
