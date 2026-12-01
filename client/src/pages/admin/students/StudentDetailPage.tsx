import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  Divider,
  Grid2 as Grid,
  Link,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarCheck,
  ClipboardList,
  History,
  KeyRound,
  Lock,
  LockOpen,
  Mail,
  Pencil,
  Phone,
  RefreshCcw,
  School,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import {
  CLASS_HISTORY_ACTION_LABELS,
  GENDER_LABELS,
  cohortLabel,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassHistoryView,
  type Grade,
  type GradeType,
  type StudentDetail,
} from '@sm/shared';
import { api } from '../../../api';
import { useFetch } from '../../../hooks';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import UserAvatar from '../../../components/UserAvatar';
import StatusBadge from '../../../components/StatusBadge';
import { EmptyState, ErrorState } from '../../../components/States';
import { ATTENDANCE_LABELS, GRADE_TYPE_LABELS, formatDateTime, weightedAverage } from '../../../constants';
import { useStudentActions } from './useStudentActions';
import { formatDate, statusBadge } from './studentUi';

const TABS = [
  { id: 'general', label: 'Thông tin chung', icon: UserRound },
  { id: 'classes', label: 'Lịch sử lớp học', icon: History },
  { id: 'grades', label: 'Điểm số', icon: ClipboardList },
  { id: 'attendance', label: 'Điểm danh', icon: CalendarCheck },
  { id: 'guardian', label: 'Phụ huynh', icon: Users },
  { id: 'account', label: 'Tài khoản', icon: ShieldCheck },
] as const;
type TabId = (typeof TABS)[number]['id'];

/* ---------------- Lưới hiển thị nhãn / giá trị ---------------- */
function InfoGrid({ items }: { items: { label: string; value: ReactNode; full?: boolean }[] }) {
  return (
    <Grid container spacing={2.5}>
      {items.map((it) => (
        <Grid key={it.label} size={{ xs: 12, sm: it.full ? 12 : 6, md: it.full ? 12 : 4 }}>
          <Typography variant="caption" color="text.secondary" display="block">
            {it.label}
          </Typography>
          <Typography component="div" fontSize={14.5} fontWeight={500} mt={0.25} sx={{ wordBreak: 'break-word' }}>
            {it.value || '—'}
          </Typography>
        </Grid>
      ))}
    </Grid>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Typography fontWeight={700} fontSize={15} mb={2}>
      {children}
    </Typography>
  );
}

/* ---------------- Tab: Lịch sử lớp ---------------- */
function ClassHistoryTab({ id, version }: { id: string; version: number }) {
  const { data, loading, error, reload } = useFetch<ClassHistoryView[]>(`/students/${id}/class-history?v=${version}`, []);
  if (loading) return <Skeleton height={160} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data.length) return <EmptyState icon={History} title="Chưa có lịch sử lớp học" description="Sinh viên chưa từng được phân lớp." />;
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 640 }}>
        <TableHead>
          <TableRow>
            <TableCell>Thao tác</TableCell>
            <TableCell>Lớp</TableCell>
            <TableCell>Năm học</TableCell>
            <TableCell>Từ ngày</TableCell>
            <TableCell>Đến ngày</TableCell>
            <TableCell>Ghi chú</TableCell>
            <TableCell>Người thực hiện</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {data.map((h) => (
            <TableRow key={h.id}>
              <TableCell>
                <StatusBadge label={CLASS_HISTORY_ACTION_LABELS[h.action]} tone={h.action === 'transfer' ? 'warning' : h.action === 'assign' ? 'primary' : 'neutral'} />
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {h.fromClassName && (
                  <Typography component="span" fontSize={14} color="text.secondary">
                    {h.fromClassName} →{' '}
                  </Typography>
                )}
                <b>{h.className}</b>
              </TableCell>
              <TableCell>{h.academicYearName || '—'}</TableCell>
              <TableCell>{formatDate(h.fromDate)}</TableCell>
              <TableCell>{h.toDate ? formatDate(h.toDate) : <Chip size="small" color="success" label="Hiện tại" />}</TableCell>
              <TableCell sx={{ maxWidth: 220 }}>{h.note || '—'}</TableCell>
              <TableCell>{h.createdBy}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/* ---------------- Tab: Điểm số ---------------- */
const GTYPES = Object.keys(GRADE_TYPE_LABELS) as GradeType[];
function GradesTab({ id }: { id: string }) {
  const lk = useLookups();
  const [termId, setTermId] = useState('');
  useEffect(() => {
    if (!termId && lk.currentTerm) setTermId(lk.currentTerm.id);
  }, [lk.currentTerm, termId]);
  const { data, loading, error, reload } = useFetch<Grade[]>(termId ? `/grades?studentId=${id}&termId=${termId}` : null, []);

  const rows = useMemo(
    () =>
      lk.subjects
        .map((s) => {
          const g = data.filter((x) => x.subjectId === s.id);
          return { subject: s, byType: Object.fromEntries(g.map((x) => [x.type, x.score])) as Partial<Record<GradeType, number>>, avg: weightedAverage(g) };
        })
        .filter((r) => Object.keys(r.byType).length),
    [lk.subjects, data],
  );
  const avgs = rows.map((r) => r.avg).filter((a): a is number => a !== null);
  const overall = avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 100) / 100 : null;

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} mb={2}>
        <TextField select size="small" label="Học kỳ" value={termId} onChange={(e) => setTermId(e.target.value)} sx={{ minWidth: 240 }}>
          {lk.allTerms.map((t) => (
            <MenuItem key={t.id} value={t.id}>
              {t.name} ({t.yearName})
            </MenuItem>
          ))}
        </TextField>
        {overall !== null && (
          <Typography>
            Điểm trung bình học kỳ: <b style={{ color: overall >= 5 ? '#2b8a3e' : '#c92a2a' }}>{overall}</b>
          </Typography>
        )}
      </Stack>
      {loading ? (
        <Skeleton height={160} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !rows.length ? (
        <EmptyState icon={ClipboardList} title="Chưa có điểm trong học kỳ này" />
      ) : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 560 }}>
            <TableHead>
              <TableRow>
                <TableCell>Môn học</TableCell>
                {GTYPES.map((t) => (
                  <TableCell key={t} align="center" sx={{ whiteSpace: 'nowrap' }}>
                    {GRADE_TYPE_LABELS[t]}
                  </TableCell>
                ))}
                <TableCell align="center">TB môn</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(({ subject, byType, avg }) => (
                <TableRow key={subject.id}>
                  <TableCell sx={{ fontWeight: 500 }}>{subject.name}</TableCell>
                  {GTYPES.map((t) => (
                    <TableCell key={t} align="center">
                      {byType[t] ?? '—'}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontWeight: 700, color: avg === null ? 'text.disabled' : avg >= 5 ? 'success.main' : 'error.main' }}>
                    {avg ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

/* ---------------- Tab: Điểm danh ---------------- */
function AttendanceTab({ id }: { id: string }) {
  const { data, loading, error, reload } = useFetch<AttendanceRecord[]>(`/attendance?studentId=${id}`, []);
  const lk = useLookups();
  const rows = useMemo(() => [...data].sort((a, b) => b.date.localeCompare(a.date)), [data]);
  const summary = useMemo(() => {
    const s: Record<AttendanceStatus, number> = { present: 0, late: 0, excused: 0, absent: 0 };
    data.forEach((r) => s[r.status]++);
    return s;
  }, [data]);
  const rate = data.length ? Math.round(((summary.present + summary.late) / data.length) * 1000) / 10 : null;

  if (loading) return <Skeleton height={160} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data.length) return <EmptyState icon={CalendarCheck} title="Chưa có dữ liệu điểm danh" />;
  return (
    <Box>
      <Stack direction="row" spacing={1} mb={2} flexWrap="wrap" useFlexGap alignItems="center">
        {rate !== null && <Chip color="primary" label={`Chuyên cần: ${rate}%`} sx={{ fontWeight: 600 }} />}
        {(Object.keys(summary) as AttendanceStatus[]).map((s) => (
          <Chip key={s} variant="outlined" color={ATTENDANCE_LABELS[s].color} label={`${ATTENDANCE_LABELS[s].label}: ${summary[s]}`} />
        ))}
      </Stack>
      <TableContainer sx={{ maxHeight: 420 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Ngày</TableCell>
              <TableCell>Lớp học phần</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell>Ghi chú</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{formatDate(r.date)}</TableCell>
                <TableCell>{lk.className(r.classId)}</TableCell>
                <TableCell>
                  <Chip size="small" color={ATTENDANCE_LABELS[r.status].color} label={ATTENDANCE_LABELS[r.status].label} />
                </TableCell>
                <TableCell>{r.note || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

/* ================================================================== */
/* Trang chi tiết                                                      */
/* ================================================================== */
export default function StudentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('general');
  const [version, setVersion] = useState(0);
  const { data: s, loading, error, reload, setData } = useFetch<StudentDetail | null>(`/students/${id}`, null);
  const lk = useLookups();
  // Lớp học chung của sinh viên và các lớp học phần sinh viên đang học
  const homeClass = lk.homeClasses.find((c) => c.id === s?.classId);
  const sections = s ? lk.classes.filter((c) => c.studentIds?.includes(s.id)) : [];

  const actions = useStudentActions((updated) => {
    if (updated === undefined && !s) return;
    // Xóa → quay về danh sách
    if (!updated) {
      api.get<StudentDetail>(`/students/${id}`).then(setData).catch(() => navigate('..', { relative: 'path' }));
    } else setData(updated);
    setVersion((v) => v + 1);
  });

  const toggleAccount = async () => {
    if (!s?.account) return;
    try {
      const updated = await api.post<StudentDetail>(`/students/${s.id}/account-status`, { active: !s.account.active });
      setData(updated);
      toast(updated.account?.active ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  if (error && !s) {
    return (
      <Paper>
        <ErrorState message={error} onRetry={reload} />
        <Box textAlign="center" pb={4}>
          <Button component={RouterLink} to=".." relative="path" startIcon={<ArrowLeft size={16} />}>
            Về danh sách
          </Button>
        </Box>
      </Paper>
    );
  }

  return (
    <Box>
      {/* Breadcrumb */}
      <Breadcrumbs sx={{ mb: 2, fontSize: 14 }}>
        <Link component={RouterLink} to=".." relative="path" underline="hover" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <ArrowLeft size={15} /> Danh sách sinh viên
        </Link>
        <Typography fontSize={14} color="text.primary" fontWeight={600}>
          {s?.fullName ?? '...'}
        </Typography>
      </Breadcrumbs>

      {/* Profile header */}
      <Paper sx={{ p: { xs: 2, md: 3 }, mb: 2 }}>
        {loading && !s ? (
          <Stack direction="row" spacing={2.5} alignItems="center">
            <Skeleton variant="circular" width={88} height={88} />
            <Box sx={{ flex: 1 }}>
              <Skeleton width="40%" height={36} />
              <Skeleton width="60%" />
            </Box>
          </Stack>
        ) : (
          s && (
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2.5} alignItems={{ xs: 'flex-start', md: 'center' }}>
              <UserAvatar name={s.fullName} src={s.avatar} size={88} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="h5">{s.fullName}</Typography>
                  <StatusBadge {...statusBadge(s.status)} />
                  {s.account && !s.account.active && <StatusBadge label="Tài khoản bị khóa" tone="error" />}
                </Stack>
                <Stack direction="row" columnGap={2.5} rowGap={0.75} mt={1} flexWrap="wrap" color="text.secondary">
                  <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <b style={{ color: '#3b5bdb' }}>{s.code}</b>
                  </Typography>
                  <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <School size={15} /> {s.className ? `Lớp ${s.className}` : 'Chưa phân lớp'}
                    {s.academicYearName && ` · ${s.academicYearName}`}
                  </Typography>
                  {s.email && (
                    <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Mail size={15} /> {s.email}
                    </Typography>
                  )}
                  {s.phone && (
                    <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Phone size={15} /> {s.phone}
                    </Typography>
                  )}
                </Stack>
              </Box>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button variant="contained" startIcon={<Pencil size={16} />} onClick={() => actions.run('edit', s)}>
                  Chỉnh sửa
                </Button>
                {s.status === 'studying' && (
                  <Button variant="outlined" startIcon={s.classId ? <ArrowRightLeft size={16} /> : <School size={16} />} onClick={() => actions.run(s.classId ? 'transfer' : 'assign', s)}>
                    {s.classId ? 'Chuyển lớp' : 'Phân lớp'}
                  </Button>
                )}
                <Button variant="outlined" startIcon={<RefreshCcw size={16} />} onClick={() => actions.run('status', s)}>
                  Trạng thái
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<Trash2 size={16} />}
                  onClick={() => actions.run('delete', s)}
                >
                  Xóa
                </Button>
              </Stack>
            </Stack>
          )
        )}
      </Paper>

      {/* Tabs */}
      <Paper>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 1, borderBottom: 1, borderColor: 'divider' }}>
          {TABS.map((t) => (
            <Tab key={t.id} value={t.id} label={t.label} icon={<t.icon size={17} />} iconPosition="start" sx={{ minHeight: 52 }} />
          ))}
        </Tabs>
        <Box sx={{ p: { xs: 2, md: 3 } }}>
          {!s ? (
            <Skeleton height={200} />
          ) : (
            <>
              {tab === 'general' && (
                <Stack spacing={3}>
                  <Box>
                    <SectionTitle>Thông tin cá nhân</SectionTitle>
                    <InfoGrid
                      items={[
                        { label: 'Mã sinh viên', value: s.code },
                        { label: 'Họ và tên', value: s.fullName },
                        { label: 'Giới tính', value: GENDER_LABELS[s.gender] },
                        { label: 'Ngày sinh', value: formatDate(s.dateOfBirth) },
                        { label: 'Email', value: s.email },
                        { label: 'Số điện thoại', value: s.phone },
                        { label: 'Địa chỉ', value: s.address, full: true },
                      ]}
                    />
                  </Box>
                  <Divider />
                  <Box>
                    <SectionTitle>Thông tin học tập</SectionTitle>
                    <InfoGrid
                      items={[
                        { label: 'Năm học', value: s.academicYearName },
                        { label: 'Lớp học chung', value: s.className || 'Chưa phân lớp' },
                        { label: 'Khóa / Ngành', value: homeClass ? `${cohortLabel(homeClass)} · ${homeClass.major}` : '—' },
                        {
                          label: 'Lớp học phần',
                          value: sections.length ? sections.map((c) => c.name).join(', ') : '—',
                        },
                        { label: 'Ngày nhập học', value: formatDate(s.enrollmentDate) },
                        { label: 'Trạng thái học tập', value: <StatusBadge {...statusBadge(s.status)} /> },
                        { label: 'Cập nhật lần cuối', value: formatDateTime(s.updatedAt) },
                      ]}
                    />
                  </Box>
                </Stack>
              )}
              {tab === 'classes' && <ClassHistoryTab id={s.id} version={version} />}
              {tab === 'grades' && <GradesTab id={s.id} />}
              {tab === 'attendance' && <AttendanceTab id={s.id} />}
              {tab === 'guardian' &&
                (s.guardian.fullName ? (
                  <InfoGrid
                    items={[
                      { label: 'Họ và tên', value: s.guardian.fullName },
                      { label: 'Mối quan hệ', value: s.guardian.relationship },
                      { label: 'Số điện thoại', value: s.guardian.phone },
                      { label: 'Email', value: s.guardian.email },
                    ]}
                  />
                ) : (
                  <EmptyState
                    icon={Users}
                    title="Chưa có thông tin phụ huynh"
                    action={
                      <Button size="small" startIcon={<Pencil size={15} />} onClick={() => actions.run('edit', s)}>
                        Bổ sung thông tin
                      </Button>
                    }
                  />
                ))}
              {tab === 'account' &&
                (s.account ? (
                  <Stack spacing={3}>
                    <InfoGrid
                      items={[
                        { label: 'Tên đăng nhập', value: s.account.username },
                        { label: 'Email đăng nhập', value: s.account.email },
                        { label: 'Role', value: <Chip size="small" label="STUDENT" sx={{ fontFamily: 'monospace' }} /> },
                        { label: 'Trạng thái tài khoản', value: <StatusBadge label={s.account.active ? 'Hoạt động' : 'Đã khóa'} tone={s.account.active ? 'success' : 'error'} /> },
                        { label: 'Đăng nhập lần cuối', value: s.account.lastLoginAt ? formatDateTime(s.account.lastLoginAt) : 'Chưa đăng nhập' },
                        {
                          label: 'Mật khẩu',
                          value: s.account.mustChangePassword ? <StatusBadge label="Chờ đổi mật khẩu lần đầu" tone="warning" /> : <StatusBadge label="Đã thiết lập" tone="success" />,
                        },
                      ]}
                    />
                    <Alert severity="info">Mật khẩu được mã hóa và không bao giờ hiển thị. Dùng "Reset mật khẩu" để cấp mật khẩu tạm thời mới.</Alert>
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" color="warning" startIcon={<KeyRound size={16} />} onClick={() => actions.run('reset-password', s)}>
                        Reset mật khẩu
                      </Button>
                      <Button variant="outlined" color={s.account.active ? 'error' : 'success'} startIcon={s.account.active ? <Lock size={16} /> : <LockOpen size={16} />} onClick={toggleAccount}>
                        {s.account.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                      </Button>
                    </Stack>
                  </Stack>
                ) : (
                  <EmptyState icon={ShieldCheck} title="Sinh viên chưa có tài khoản" description="Mở Chỉnh sửa để tạo tài khoản đăng nhập." />
                ))}
            </>
          )}
        </Box>
      </Paper>

      {actions.element}
    </Box>
  );
}
