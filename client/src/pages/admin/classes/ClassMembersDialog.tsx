import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Stack,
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
} from '@mui/material';
import { Search, UserMinus, UserPlus } from 'lucide-react';
import type { ClassMembersInput, Paginated, StudentListItem } from '@sm/shared';
import { api, toQuery } from '../../../api';
import { useDebounce, useFetch } from '../../../hooks';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import ConfirmDialog from '../../../components/ConfirmDialog';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';
import { statusBadge } from '../students/studentUi';

/**
 * Xem / thêm / xóa sinh viên của một lớp — dùng chung cho 2 loại lớp:
 *  - Lớp học phần (section): sinh viên thêm trực tiếp vào lớp; một sinh viên học nhiều lớp học phần
 *  - Lớp học chung (home): mỗi sinh viên thuộc 1 lớp → thêm = phân lớp / chuyển lớp, xóa = rút khỏi lớp
 */
export interface MembersTarget {
  kind: 'section' | 'home';
  id: string;
  /** Tên lớp: "Lập trình Java-A" / "DHCNTT21A" */
  name: string;
  /** Dòng mô tả dưới tiêu đề */
  description: string;
  /** Lý do không được thêm sinh viên (vd lớp chung đã kết thúc khóa) — vẫn xem / xóa được */
  addBlockedReason?: string | null;
}

const endpointOf = (t: MembersTarget) => (t.kind === 'section' ? `/classes/${t.id}` : `/home-classes/${t.id}`);

/** Bỏ dấu để tìm kiếm tiếng Việt */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const unassigned = <Typography component="span" fontSize={13} color="text.disabled">Chưa phân lớp</Typography>;

function StudentCell({ s }: { s: StudentListItem }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center">
      <UserAvatar name={s.fullName} src={s.avatar} size={30} />
      <Typography fontSize={14} fontWeight={500} noWrap>
        {s.fullName}
      </Typography>
    </Stack>
  );
}

/* ================================================================== */
/* Danh sách sinh viên của lớp                                         */
/* ================================================================== */
interface Props {
  target: MembersTarget | null;
  onClose: () => void;
  /** Gọi sau khi thêm / xóa sinh viên (vd: tải lại sĩ số trên danh sách lớp) */
  onChanged: () => void;
}

export default function ClassMembersDialog({ target, onClose, onChanged }: Props) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const toast = useToast();
  const isSection = target?.kind === 'section';
  const { data, loading, error, reload } = useFetch<StudentListItem[]>(target ? `${endpointOf(target)}/members` : null, []);

  const [query, setQuery] = useState('');
  const [homeFilter, setHomeFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<StudentListItem[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Mở lớp khác → đặt lại trạng thái
  useEffect(() => {
    setQuery('');
    setHomeFilter('');
    setSelected(new Set());
    setPage(0);
  }, [target?.kind, target?.id]);

  const homeCodes = useMemo(() => [...new Set(data.map((s) => s.className).filter(Boolean))].sort(), [data]);
  const rows = useMemo(() => {
    const q = fold(query.trim());
    return data.filter((s) => (!q || fold(`${s.code} ${s.fullName} ${s.email} ${s.className}`).includes(q)) && (!homeFilter || s.className === homeFilter));
  }, [data, query, homeFilter]);
  const pageRows = rows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  const allOnPage = pageRows.length > 0 && pageRows.every((s) => selected.has(s.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      pageRows.forEach((s) => (allOnPage ? next.delete(s.id) : next.add(s.id)));
      return next;
    });

  const changed = () => {
    reload();
    onChanged();
  };

  const confirmRemove = async () => {
    if (!target || !removing) return;
    try {
      const body: ClassMembersInput = { studentIds: removing.map((s) => s.id) };
      const r = await api.post<{ removed: number }>(`${endpointOf(target)}/members/remove`, body);
      toast(`Đã xóa ${r.removed} sinh viên khỏi lớp ${target.name}`);
      setSelected((prev) => new Set([...prev].filter((id) => !body.studentIds.includes(id))));
      changed();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setRemoving(null);
    }
  };

  const who = removing?.length === 1 ? `${removing[0].fullName} (${removing[0].code})` : `${removing?.length ?? 0} sinh viên đã chọn`;
  const removeNote = isSection
    ? 'Điểm danh và điểm số đã có vẫn được giữ lại.'
    : 'Sinh viên sẽ ở trạng thái chưa phân lớp; thao tác được ghi vào lịch sử lớp.';

  return (
    <>
      <Dialog open={!!target} onClose={onClose} fullWidth maxWidth="md" fullScreen={isMobile}>
        <DialogTitle sx={{ pb: 1 }}>
          Sinh viên lớp {target?.name}
          <Typography variant="body2" color="text.secondary">
            {target?.description} · {data.length} sinh viên
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5, pt: 1 }} alignItems={{ sm: 'center' }}>
            <TextField
              size="small"
              placeholder="Tìm mã, tên, email..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              sx={{ flex: 1 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={17} />
                  </InputAdornment>
                ),
              }}
            />
            {isSection && (
              <TextField
                select
                size="small"
                label="Lớp học chung"
                value={homeFilter}
                onChange={(e) => {
                  setHomeFilter(e.target.value);
                  setPage(0);
                }}
                sx={{ minWidth: 160 }}
              >
                <MenuItem value="">Tất cả</MenuItem>
                {homeCodes.map((c) => (
                  <MenuItem key={c} value={c}>
                    {c}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {selected.size > 0 ? (
              <Button
                color="error"
                variant="outlined"
                startIcon={<UserMinus size={17} />}
                onClick={() => setRemoving(data.filter((s) => selected.has(s.id)))}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Xóa khỏi lớp ({selected.size})
              </Button>
            ) : (
              <Tooltip title={target?.addBlockedReason ?? ''}>
                <span>
                  <Button
                    variant="contained"
                    startIcon={<UserPlus size={17} />}
                    onClick={() => setAdding(true)}
                    disabled={!!target?.addBlockedReason}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    Thêm sinh viên
                  </Button>
                </span>
              </Tooltip>
            )}
          </Stack>

          {target?.addBlockedReason && (
            <Alert severity="info" sx={{ mb: 1.5 }}>
              {target.addBlockedReason}. Bạn vẫn có thể xem và xóa sinh viên khỏi lớp.
            </Alert>
          )}
          {loading && <LinearProgress />}
          {error && <Alert severity="error">{error}</Alert>}

          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      checked={allOnPage}
                      indeterminate={!allOnPage && pageRows.some((s) => selected.has(s.id))}
                      onChange={togglePage}
                      disabled={!pageRows.length}
                    />
                  </TableCell>
                  <TableCell sx={{ width: 50 }}>STT</TableCell>
                  <TableCell>Mã SV</TableCell>
                  <TableCell>Họ và tên</TableCell>
                  {/* Lớp học phần: sinh viên đến từ nhiều lớp chung · Lớp chung: hiện email */}
                  {isSection ? <TableCell>Lớp học chung</TableCell> : !isMobile && <TableCell>Email</TableCell>}
                  {!isMobile && <TableCell>Trạng thái</TableCell>}
                  <TableCell align="right" sx={{ width: 60 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((s, i) => (
                  <TableRow key={s.id} hover selected={selected.has(s.id)}>
                    <TableCell padding="checkbox">
                      <Checkbox size="small" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                    </TableCell>
                    <TableCell>{page * rowsPerPage + i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: 'primary.main' }}>{s.code}</TableCell>
                    <TableCell>
                      <StudentCell s={s} />
                    </TableCell>
                    {isSection ? (
                      <TableCell>{s.className || unassigned}</TableCell>
                    ) : (
                      !isMobile && (
                        <TableCell>
                          <Typography fontSize={13} color="text.secondary" noWrap>
                            {s.email}
                          </Typography>
                        </TableCell>
                      )
                    )}
                    {!isMobile && (
                      <TableCell>
                        <StatusBadge {...statusBadge(s.status)} />
                      </TableCell>
                    )}
                    <TableCell align="right">
                      <Tooltip title="Xóa khỏi lớp">
                        <IconButton size="small" color="error" onClick={() => setRemoving([s])}>
                          <UserMinus size={16} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography color="text.secondary" align="center" py={3}>
                        {data.length ? 'Không có sinh viên phù hợp' : 'Lớp chưa có sinh viên — bấm "Thêm sinh viên" để thêm'}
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
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Đóng</Button>
        </DialogActions>
      </Dialog>

      <AddStudentsDialog
        target={adding ? target : null}
        memberIds={new Set(data.map((s) => s.id))}
        onClose={() => setAdding(false)}
        onAdded={() => {
          setAdding(false);
          changed();
        }}
      />

      <ConfirmDialog
        open={!!removing}
        title="Xóa sinh viên khỏi lớp"
        message={`Xóa ${who} khỏi lớp ${target?.name}? ${removeNote}`}
        confirmText="Xóa khỏi lớp"
        onCancel={() => setRemoving(null)}
        onConfirm={confirmRemove}
      />
    </>
  );
}

/* ================================================================== */
/* Thêm sinh viên vào lớp                                              */
/* ================================================================== */
function AddStudentsDialog({
  target,
  memberIds,
  onClose,
  onAdded,
}: {
  target: MembersTarget | null;
  memberIds: Set<string>;
  onClose: () => void;
  onAdded: () => void;
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const toast = useToast();
  const lk = useLookups();
  const isHome = target?.kind === 'home';
  const [query, setQuery] = useState('');
  const q = useDebounce(query);
  const [homeClassId, setHomeClassId] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [selected, setSelected] = useState<Map<string, StudentListItem>>(new Map());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setQuery('');
    // Lớp học chung: mặc định gợi ý sinh viên chưa phân lớp
    setHomeClassId(target.kind === 'home' ? 'none' : '');
    setPage(0);
    setSelected(new Map());
    setErr(null);
  }, [target]);

  // Chỉ sinh viên đang học mới được thêm vào lớp
  const url = target
    ? `/students${toQuery({ status: 'studying', q: q.trim(), classId: homeClassId, page: page + 1, pageSize: rowsPerPage, sort: 'code' })}`
    : null;
  const { data, loading, error } = useFetch<Paginated<StudentListItem>>(url, { items: [], total: 0, page: 1, pageSize: rowsPerPage });

  const selectable = data.items.filter((s) => !memberIds.has(s.id));
  const allOnPage = selectable.length > 0 && selectable.every((s) => selected.has(s.id));
  const toggle = (s: StudentListItem) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(s.id)) next.delete(s.id);
      else next.set(s.id, s);
      return next;
    });
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Map(prev);
      selectable.forEach((s) => (allOnPage ? next.delete(s.id) : next.set(s.id, s)));
      return next;
    });

  /** Lớp chung: sinh viên đang thuộc lớp khác sẽ bị chuyển lớp */
  const transferCount = isHome ? [...selected.values()].filter((s) => s.classId).length : 0;

  const save = async () => {
    if (!target || !selected.size) return;
    setSaving(true);
    setErr(null);
    try {
      const body: ClassMembersInput = { studentIds: [...selected.keys()] };
      const r = await api.post<{ added: number; transferred?: number }>(`${endpointOf(target)}/members`, body);
      toast(`Đã thêm ${r.added} sinh viên vào lớp ${target.name}${r.transferred ? ` (${r.transferred} sinh viên chuyển lớp)` : ''}`);
      onAdded();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!target} onClose={onClose} fullWidth maxWidth="md" fullScreen={isMobile}>
      <DialogTitle sx={{ pb: 1 }}>
        Thêm sinh viên vào lớp {target?.name}
        <Typography variant="body2" color="text.secondary">
          {isHome
            ? 'Chỉ hiển thị sinh viên đang học. Mỗi sinh viên thuộc 1 lớp học chung — chọn sinh viên ở lớp khác sẽ chuyển sang lớp này.'
            : 'Chỉ hiển thị sinh viên đang học. Lọc theo lớp học chung để chọn nhanh cả lớp.'}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {err && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {err}
          </Alert>
        )}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5, pt: 1 }}>
          <TextField
            size="small"
            placeholder="Tìm mã, tên, email sinh viên..."
            value={query}
            autoFocus
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            sx={{ flex: 1 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={17} />
                </InputAdornment>
              ),
            }}
          />
          <TextField
            select
            size="small"
            label="Lớp học chung"
            value={homeClassId}
            onChange={(e) => {
              setHomeClassId(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="none">Chưa phân lớp</MenuItem>
            {lk.homeClasses
              .filter((h) => !(isHome && h.id === target?.id))
              .map((h) => (
                <MenuItem key={h.id} value={h.id}>
                  {h.code}
                </MenuItem>
              ))}
          </TextField>
        </Stack>

        {loading && <LinearProgress />}
        {error && <Alert severity="error">{error}</Alert>}

        <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={allOnPage}
                    indeterminate={!allOnPage && selectable.some((s) => selected.has(s.id))}
                    onChange={togglePage}
                    disabled={!selectable.length}
                  />
                </TableCell>
                <TableCell>Mã SV</TableCell>
                <TableCell>Họ và tên</TableCell>
                <TableCell>Lớp học chung</TableCell>
                {!isMobile && <TableCell>Email</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((s) => {
                const member = memberIds.has(s.id);
                const willTransfer = isHome && !member && !!s.classId;
                return (
                  <TableRow
                    key={s.id}
                    hover={!member}
                    selected={selected.has(s.id)}
                    onClick={() => !member && toggle(s)}
                    sx={{ cursor: member ? 'default' : 'pointer', opacity: member ? 0.6 : 1 }}
                  >
                    <TableCell padding="checkbox">
                      <Checkbox size="small" checked={member || selected.has(s.id)} disabled={member} />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, color: 'primary.main' }}>{s.code}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <StudentCell s={s} />
                        {member && <Chip size="small" label="Đã trong lớp" />}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      {willTransfer ? (
                        <Tooltip title={`Đang thuộc lớp ${s.className} — sẽ chuyển sang ${target?.name}`}>
                          <Chip size="small" color="warning" variant="outlined" label={`${s.className} → ${target?.name}`} />
                        </Tooltip>
                      ) : (
                        s.className || unassigned
                      )}
                    </TableCell>
                    {!isMobile && (
                      <TableCell>
                        <Typography fontSize={13} color="text.secondary" noWrap>
                          {s.email}
                        </Typography>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
              {!loading && data.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Typography color="text.secondary" align="center" py={3}>
                      {homeClassId === 'none' ? 'Không có sinh viên chưa phân lớp — chọn "Tất cả" hoặc một lớp khác để tìm' : 'Không tìm thấy sinh viên'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={data.total}
          page={Math.min(page, Math.max(0, Math.ceil(data.total / rowsPerPage) - 1))}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[25, 50, 100]}
          labelRowsPerPage="Số dòng"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {selected.size > 0 && (
            <Typography variant="body2" color="text.secondary" noWrap>
              Đã chọn <b>{selected.size}</b> sinh viên
              {transferCount > 0 ? (
                <Typography component="span" variant="body2" color="warning.main">
                  {' '}
                  · {transferCount} sinh viên sẽ chuyển lớp
                </Typography>
              ) : selected.size <= 3 ? (
                `: ${[...selected.values()].map((s) => s.fullName).join(', ')}`
              ) : (
                ''
              )}
            </Typography>
          )}
        </Box>
        <Button onClick={onClose}>Hủy</Button>
        <Button variant="contained" onClick={save} disabled={saving || !selected.size}>
          {saving ? 'Đang thêm...' : `Thêm vào lớp${selected.size ? ` (${selected.size})` : ''}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
