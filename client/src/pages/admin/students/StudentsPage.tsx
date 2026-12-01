import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { encodePatch, hasUnresolved, homeClassFromParam, homeClassToParam, patchParams, readFilters, yearFromParam, yearToParam, type ParamCodec } from '../../../urlFilters';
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
  ArrowRightLeft,
  Download,
  Eye,
  Filter,
  FilterX,
  GraduationCap,
  KeyRound,
  MoreVertical,
  PauseCircle,
  Pencil,
  Plus,
  RefreshCcw,
  School,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  GENDER_LABELS,
  STUDENT_STATUSES,
  STUDENT_STATUS_LABELS,
  type Paginated,
  type StudentListItem,
  type StudentStats,
  type StudentStatus,
} from '@sm/shared';
import { api, toQuery } from '../../../api';
import { useDebounce, useFetch, useLocalStorage } from '../../../hooks';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import PageHeader from '../../../components/PageHeader';
import StatCard from '../../../components/StatCard';
import DataTable, { ColumnVisibilityButton, type DataColumn, type SortState } from '../../../components/DataTable';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';
import ConfirmDialog from '../../../components/ConfirmDialog';
import { EmptyState } from '../../../components/States';
import ImportDialog from '../../../components/ImportDialog';
import { useStudentActions, type StudentAction } from './useStudentActions';
import { DEFAULT_HIDDEN_COLUMNS, formatDate, statusBadge } from './studentUi';

const FILTER_KEYS = ['status', 'gender', 'academicYearId', 'classId', 'enrolledFrom', 'enrolledTo'] as const;

/* ------------------------------------------------------------------ */
/* Menu thao tác trên mỗi dòng                                         */
/* ------------------------------------------------------------------ */
function RowActions({ row, onAction, onView }: { row: StudentListItem; onAction: (a: StudentAction) => void; onView: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const item = (icon: React.ReactNode, label: string, fn: () => void, color?: string) => (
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
  const canClass = row.status === 'studying';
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
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} onClick={(e) => e.stopPropagation()} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {item(<Eye size={17} />, 'Xem chi tiết', onView)}
        {item(<Pencil size={17} />, 'Chỉnh sửa', () => onAction('edit'))}
        {canClass && !row.classId && item(<School size={17} />, 'Phân lớp', () => onAction('assign'))}
        {canClass && row.classId && item(<ArrowRightLeft size={17} />, 'Chuyển lớp', () => onAction('transfer'))}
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
export default function StudentsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const [params, setParams] = useSearchParams();

  // Trạng thái lưu trên URL để giữ bộ lọc khi quay lại từ trang chi tiết
  const page = Math.max(0, Number(params.get('page') ?? 1) - 1);
  const pageSize = Number(params.get('pageSize') ?? 10);
  const sort: SortState = { by: params.get('sort') ?? 'code', order: (params.get('order') as 'asc' | 'desc') ?? 'asc' };
  // URL dùng giá trị dễ đọc: ?year=2026-2027&class=DHCNTT21A (API vẫn nhận ID)
  const codecs = useMemo<Partial<Record<(typeof FILTER_KEYS)[number], ParamCodec>>>(
    () => ({
      academicYearId: { param: 'year', toUrl: (id) => yearToParam(lk.years, id), fromUrl: (v) => yearFromParam(lk.years, v) },
      // Lớp của sinh viên = lớp học chung (mã lớp); 'none' = chưa phân lớp
      classId: {
        param: 'class',
        toUrl: (id) => (id === 'none' ? 'none' : homeClassToParam(lk.homeClasses, id)),
        fromUrl: (v) => (v === 'none' ? 'none' : homeClassFromParam(lk.homeClasses, v)),
      },
    }),
    [lk.years, lk.homeClasses],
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
  const [hidden, setHidden] = useLocalStorage<string[]>('sm_students_hidden_cols', DEFAULT_HIDDEN_COLUMNS);
  const [selected, setSelected] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkMenu, setBulkMenu] = useState<HTMLElement | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);

  const query = toQuery({
    q: params.get('q'),
    ...filters,
    sort: sort.by,
    order: sort.order,
    page: page + 1,
    pageSize,
  });
  const list = useFetch<Paginated<StudentListItem> | null>(waitingLookups ? null : `/students${query}`, null);
  const stats = useFetch<StudentStats | null>('/students/stats', null);
  const reload = () => {
    list.reload();
    stats.reload();
  };

  const actions = useStudentActions(() => reload());

  /* ---------- Cột ---------- */
  const columns: DataColumn<StudentListItem>[] = useMemo(
    () => [
      { id: 'stt', label: 'STT', render: (_r, i) => i + 1, width: 56, hideable: false },
      {
        id: 'code',
        label: 'Mã SV',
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
      {
        id: 'className',
        label: 'Lớp',
        sortKey: 'className',
        render: (r) => (r.className ? <Chip size="small" label={r.className} /> : <Typography fontSize={13} color="text.disabled">Chưa phân lớp</Typography>),
      },
      { id: 'status', label: 'Trạng thái', sortKey: 'status', render: (r) => <StatusBadge {...statusBadge(r.status)} /> },
      { id: 'email', label: 'Email', sortKey: 'email', render: (r) => r.email || '—' },
      { id: 'phone', label: 'Số điện thoại', render: (r) => r.phone || '—' },
      { id: 'enrollmentDate', label: 'Ngày nhập học', sortKey: 'enrollmentDate', render: (r) => formatDate(r.enrollmentDate) },
      { id: 'academicYear', label: 'Năm học', sortKey: 'academicYearName', render: (r) => r.academicYearName || '—' },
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
  const classOptions = lk.homeClasses;
  const statusSet = new Set(filters.status ? filters.status.split(',') : []);
  const toggleStatus = (s: StudentStatus) => {
    const next = new Set(statusSet);
    next.has(s) ? next.delete(s) : next.add(s);
    updateParams({ status: [...next].join(',') });
  };
  const clearFilters = () => {
    updateParams(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])));
  };

  /* ---------- Thao tác hàng loạt ---------- */
  const bulk = async (body: { action: 'delete' | 'status'; status?: StudentStatus }) => {
    try {
      const r = await api.post<{ affected: number }>('/students/bulk', { ids: selected, ...body });
      toast(`Đã cập nhật ${r.affected} sinh viên`);
      setSelected([]);
      reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const exportExcel = (onlySelected = false) => {
    const q = onlySelected ? toQuery({ ids: selected.join(','), sort: sort.by, order: sort.order }) : toQuery({ q: params.get('q'), ...filters, sort: sort.by, order: sort.order });
    api
      .download(`/students/export${q}`, 'danh-sach-sinh-vien.xlsx')
      .then(() => toast('Đã xuất file Excel', 'info'))
      .catch((e: Error) => toast(e.message, 'error'));
  };

  const s = stats.data;
  const statCards = [
    { label: 'Tổng sinh viên', value: s?.total, icon: Users, color: '#3b5bdb', status: '' },
    { label: 'Đang học', value: s?.studying, icon: UserCheck, color: '#2b8a3e', status: 'studying' },
    { label: 'Bảo lưu', value: s?.reserved, icon: PauseCircle, color: '#e8590c', status: 'reserved' },
    { label: 'Thôi học', value: s?.dropped, icon: UserX, color: '#c92a2a', status: 'dropped' },
  ];

  const hasQuery = !!params.get('q') || activeFilterCount > 0;

  return (
    <Box>
      <PageHeader
        title="Quản lý sinh viên"
        subtitle="Hồ sơ, phân lớp và tài khoản sinh viên toàn trường"
        actions={
          <>
            {/* <Button variant="outlined" startIcon={<Upload size={17} />} onClick={() => setImportOpen(true)}>
              Import Excel
            </Button> */}
            {/* <Button variant="outlined" startIcon={<Download size={17} />} onClick={() => exportExcel(false)}>
              Export Excel
            </Button> */}
            <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => actions.run('create')}>
              Thêm sinh viên
            </Button>
          </>
        }
      />

      {/* Thống kê */}
      <Grid container spacing={2} mb={2.5}>
        {statCards.map((c) => (
          <Grid key={c.label} size={{ xs: 6, lg: 3 }}>
            <Box
              onClick={() => updateParams({ status: c.status || null })}
              sx={{ cursor: 'pointer', height: '100%', borderRadius: 2.5, outline: (c.status ? filters.status === c.status : !filters.status) ? '2px solid' : 'none', outlineColor: c.color }}
            >
              <StatCard
                label={c.label}
                value={c.value ?? 0}
                icon={c.icon}
                color={c.color}
                loading={stats.loading && !s}
                hint={c.status === '' && s ? `${s.unassigned} sinh viên đang học chưa phân lớp` : s && c.value !== undefined && s.total ? `${Math.round(((c.value ?? 0) / s.total) * 100)}% tổng số` : undefined}
              />
            </Box>
          </Grid>
        ))}
      </Grid>

      <Paper>
        {/* Thanh công cụ */}
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ p: 2 }} alignItems={{ md: 'center' }}>
          <TextField
            size="small"
            placeholder="Tìm theo mã, họ tên, email, SĐT, tên đăng nhập..."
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
            <ColumnVisibilityButton columns={columns} hidden={hidden} onChange={setHidden} defaultHidden={DEFAULT_HIDDEN_COLUMNS} />
          </Stack>
        </Stack>

        {/* Bộ lọc nâng cao */}
        <Collapse in={showFilters} unmountOnExit>
          <Box sx={{ px: 2, pb: 2 }}>
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.default' }}>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField select fullWidth size="small" label="Năm học" value={filters.academicYearId} onChange={(e) => updateParams({ academicYearId: e.target.value })}>
                    <MenuItem value="">Tất cả</MenuItem>
                    {lk.years.map((y) => (
                      <MenuItem key={y.id} value={y.id}>
                        {y.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField select fullWidth size="small" label="Lớp" value={filters.classId} onChange={(e) => updateParams({ classId: e.target.value })}>
                    <MenuItem value="">Tất cả</MenuItem>
                    <MenuItem value="none">
                      <em>Chưa phân lớp</em>
                    </MenuItem>
                    {classOptions.map((c) => (
                      <MenuItem key={c.id} value={c.id}>
                        {c.code}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                  <TextField select fullWidth size="small" label="Giới tính" value={filters.gender} onChange={(e) => updateParams({ gender: e.target.value })}>
                    <MenuItem value="">Tất cả</MenuItem>
                    {Object.entries(GENDER_LABELS).map(([v, l]) => (
                      <MenuItem key={v} value={v}>
                        {l}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                  <TextField fullWidth size="small" type="date" label="Nhập học từ" InputLabelProps={{ shrink: true }} value={filters.enrolledFrom} onChange={(e) => updateParams({ enrolledFrom: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 3, md: 2 }}>
                  <TextField fullWidth size="small" type="date" label="đến" InputLabelProps={{ shrink: true }} value={filters.enrolledTo} onChange={(e) => updateParams({ enrolledTo: e.target.value })} />
                </Grid>
                <Grid size={12}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="body2" color="text.secondary" mr={0.5}>
                      Trạng thái:
                    </Typography>
                    {STUDENT_STATUSES.map((st) => (
                      <Chip
                        key={st}
                        size="small"
                        label={STUDENT_STATUS_LABELS[st]}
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

        {/* Thanh thao tác hàng loạt */}
        {selected.length > 0 && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2, py: 1, bgcolor: 'primary.light', borderTop: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Typography fontWeight={600} fontSize={14} color="primary.main" mr={1}>
              Đã chọn {selected.length} sinh viên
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
              {STUDENT_STATUSES.map((st) => (
                <MenuItem
                  key={st}
                  onClick={() => {
                    setBulkMenu(null);
                    bulk({ action: 'status', status: st });
                  }}
                >
                  <StatusBadge {...statusBadge(st)} />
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
                title="Không tìm thấy sinh viên phù hợp"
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
                icon={GraduationCap}
                title="Chưa có sinh viên nào"
                description="Thêm sinh viên mới hoặc import từ file Excel."
                action={
                  <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={() => actions.run('create')}>
                    Thêm sinh viên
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
        onImported={reload}
        endpoint="/students"
        entityLabel="sinh viên"
        templateFileName="mau-import-sinh-vien.xlsx"
        hint="Dùng file mẫu để đúng định dạng cột. Mã SV, tên đăng nhập và mật khẩu có thể để trống để hệ thống tự sinh."
      />
      <ConfirmDialog
        open={bulkDelete}
        title="Xóa sinh viên đã chọn"
        message={`Xóa ${selected.length} sinh viên? Hồ sơ sẽ bị ẩn và tài khoản bị khóa; điểm số, điểm danh vẫn được lưu giữ.`}
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => {
          setBulkDelete(false);
          bulk({ action: 'delete' });
        }}
      />
    </Box>
  );
}
