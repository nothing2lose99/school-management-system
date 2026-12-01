import { useEffect, useState, type ReactNode } from 'react';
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
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  GraduationCap,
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
} from 'lucide-react';
import { GENDER_LABELS, type TeacherClassLoad, type TeacherDetail, type TimetableViewEntry } from '@sm/shared';
import { api } from '../../../api';
import { useFetch } from '../../../hooks';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import UserAvatar from '../../../components/UserAvatar';
import StatusBadge from '../../../components/StatusBadge';
import TimetableGrid from '../../../components/timetable/TimetableGrid';
import SessionInfoDialog from '../../../components/timetable/SessionInfoDialog';
import { EmptyState, ErrorState } from '../../../components/States';
import { formatDateTime } from '../../../constants';
import { useTeacherActions } from './useTeacherActions';
import { formatDate, teacherStatusBadge } from './teacherUi';

const TABS = [
  { id: 'general', label: 'Thông tin chung', icon: UserRound },
  { id: 'expertise', label: 'Chuyên môn', icon: GraduationCap },
  { id: 'schedule', label: 'Lịch giảng dạy', icon: CalendarDays },
  { id: 'classes', label: 'Lớp phụ trách', icon: School },
  { id: 'account', label: 'Tài khoản', icon: ShieldCheck },
] as const;
type TabId = (typeof TABS)[number]['id'];

function InfoGrid({ items }: { items: { label: string; value: ReactNode; full?: boolean }[] }) {
  return (
    <Grid container spacing={2.5}>
      {items.map((it) => (
        <Grid key={it.label} size={{ xs: 12, sm: it.full ? 12 : 6, md: it.full ? 12 : 4 }}>
          <Typography variant="caption" color="text.secondary" display="block">
            {it.label}
          </Typography>
          <Typography component="div" fontSize={14.5} fontWeight={500} mt={0.25} sx={{ overflowWrap: 'anywhere' }}>
            {it.value || '—'}
          </Typography>
        </Grid>
      ))}
    </Grid>
  );
}

const SectionTitle = ({ children }: { children: ReactNode }) => (
  <Typography fontWeight={700} fontSize={15} mb={2}>
    {children}
  </Typography>
);

/* ---------------- Tab: Lịch giảng dạy ---------------- */
function ScheduleTab({ id }: { id: string }) {
  const lk = useLookups();
  const [termId, setTermId] = useState('');
  useEffect(() => {
    if (!termId && lk.currentTerm) setTermId(lk.currentTerm.id);
  }, [lk.currentTerm, termId]);
  const { data, loading, error, reload } = useFetch<TimetableViewEntry[]>(termId ? `/timetable/view?teacherId=${id}&termId=${termId}` : null, []);
  const [viewing, setViewing] = useState<TimetableViewEntry | null>(null);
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
        <Typography color="text.secondary">
          <b>{data.length}</b> buổi học · <b>{data.reduce((n, e) => n + e.periodCount, 0)}</b> tiết / tuần
        </Typography>
      </Stack>
      {loading ? (
        <Skeleton height={240} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data.length ? (
        <EmptyState icon={CalendarDays} title="Không có lịch giảng dạy trong học kỳ này" />
      ) : (
        <TimetableGrid entries={data} onEntryClick={(e) => setViewing(e)} />
      )}
      <SessionInfoDialog entry={viewing} onClose={() => setViewing(null)} />
    </Box>
  );
}

/* ---------------- Tab: Lớp phụ trách ---------------- */
function ClassesTab({ id, version }: { id: string; version: number }) {
  const { data, loading, error, reload } = useFetch<TeacherClassLoad[]>(`/teachers/${id}/classes?v=${version}`, []);
  if (loading) return <Skeleton height={160} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data.length) return <EmptyState icon={School} title="Chưa phụ trách lớp nào" description="Giáo viên chưa đứng lớp hoặc chưa có tiết dạy trong học kỳ hiện tại." />;
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 600 }}>
        <TableHead>
          <TableRow>
            <TableCell>Lớp</TableCell>
            <TableCell>Năm học</TableCell>
            <TableCell>Vai trò</TableCell>
            <TableCell>Môn giảng dạy (tiết/tuần)</TableCell>
            <TableCell align="center">Sĩ số</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {data.map((c) => (
            <TableRow key={c.classId}>
              <TableCell sx={{ fontWeight: 600 }}>{c.className}</TableCell>
              <TableCell>{c.academicYearName || '—'}</TableCell>
              <TableCell>
                <Stack direction="row" spacing={0.5}>
                  {c.isHomeroom && <StatusBadge label="Đứng lớp" tone="primary" />}
                  {c.subjects.length > 0 && <StatusBadge label="Giảng dạy" tone="neutral" />}
                </Stack>
              </TableCell>
              <TableCell>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {c.subjects.length ? c.subjects.map((s) => <Chip key={s.id} size="small" label={`${s.name} (${s.periods})`} />) : '—'}
                </Stack>
              </TableCell>
              <TableCell align="center">{c.studentCount}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/* ================================================================== */
/* Trang chi tiết                                                      */
/* ================================================================== */
export default function TeacherDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('general');
  const [version, setVersion] = useState(0);
  const { data: t, loading, error, reload, setData } = useFetch<TeacherDetail | null>(`/teachers/${id}`, null);

  const actions = useTeacherActions((updated) => {
    if (updated) setData(updated);
    else api.get<TeacherDetail>(`/teachers/${id}`).then(setData).catch(() => navigate('..', { relative: 'path' }));
    setVersion((v) => v + 1);
  });

  const toggleAccount = async () => {
    if (!t?.account) return;
    try {
      const updated = await api.post<TeacherDetail>(`/teachers/${t.id}/account-status`, { active: !t.account.active });
      setData(updated);
      toast(updated.account?.active ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  if (error && !t) {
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
      <Breadcrumbs sx={{ mb: 2, fontSize: 14 }}>
        <Link component={RouterLink} to=".." relative="path" underline="hover" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <ArrowLeft size={15} /> Danh sách giáo viên
        </Link>
        <Typography fontSize={14} color="text.primary" fontWeight={600}>
          {t?.fullName ?? '...'}
        </Typography>
      </Breadcrumbs>

      {/* Profile header */}
      <Paper sx={{ p: { xs: 2, md: 3 }, mb: 2 }}>
        {loading && !t ? (
          <Stack direction="row" spacing={2.5} alignItems="center">
            <Skeleton variant="circular" width={88} height={88} />
            <Box sx={{ flex: 1 }}>
              <Skeleton width="40%" height={36} />
              <Skeleton width="60%" />
            </Box>
          </Stack>
        ) : (
          t && (
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2.5} alignItems={{ xs: 'flex-start', md: 'center' }}>
              <UserAvatar name={t.fullName} src={t.avatar} size={88} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="h5">
                    {t.degree && t.degree !== 'Cử nhân' && t.degree !== 'Kỹ sư' ? `${t.degree} ` : ''}
                    {t.fullName}
                  </Typography>
                  <StatusBadge {...teacherStatusBadge(t.status)} />
                  {t.account && !t.account.active && <StatusBadge label="Tài khoản bị khóa" tone="error" />}
                </Stack>
                <Stack direction="row" columnGap={2.5} rowGap={0.75} mt={1} flexWrap="wrap" color="text.secondary">
                  <Typography fontSize={14}>
                    <b style={{ color: '#3b5bdb' }}>{t.code}</b>
                  </Typography>
                  <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <BriefcaseBusiness size={15} /> {t.position || 'Giảng viên'} · {t.department}
                  </Typography>
                  {t.homeroomClasses.length > 0 && (
                    <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <School size={15} /> Đứng lớp {t.homeroomClasses.map((c) => c.name).join(', ')}
                    </Typography>
                  )}
                  <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Mail size={15} /> {t.email}
                  </Typography>
                  {t.phone && (
                    <Typography fontSize={14} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Phone size={15} /> {t.phone}
                    </Typography>
                  )}
                </Stack>
              </Box>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button variant="contained" startIcon={<Pencil size={16} />} onClick={() => actions.run('edit', t)}>
                  Chỉnh sửa
                </Button>
                {t.status === 'working' && (
                  <Button variant="outlined" startIcon={<School size={16} />} onClick={() => actions.run('homeroom', t)}>
                    Đứng lớp
                  </Button>
                )}
                <Button variant="outlined" startIcon={<RefreshCcw size={16} />} onClick={() => actions.run('status', t)}>
                  Trạng thái
                </Button>
                <Button variant="outlined" color="error" startIcon={<Trash2 size={16} />} onClick={() => actions.run('delete', t)}>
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
          {TABS.map((x) => (
            <Tab key={x.id} value={x.id} label={x.label} icon={<x.icon size={17} />} iconPosition="start" sx={{ minHeight: 52 }} />
          ))}
        </Tabs>
        <Box sx={{ p: { xs: 2, md: 3 } }}>
          {!t ? (
            <Skeleton height={200} />
          ) : (
            <>
              {tab === 'general' && (
                <Stack spacing={3}>
                  <Box>
                    <SectionTitle>Thông tin cá nhân</SectionTitle>
                    <InfoGrid
                      items={[
                        { label: 'Mã giáo viên', value: t.code },
                        { label: 'Họ và tên', value: t.fullName },
                        { label: 'Giới tính', value: GENDER_LABELS[t.gender] },
                        { label: 'Ngày sinh', value: formatDate(t.dateOfBirth) },
                        { label: 'Email công tác', value: t.email },
                        { label: 'Số điện thoại', value: t.phone },
                        { label: 'Địa chỉ', value: t.address, full: true },
                      ]}
                    />
                  </Box>
                  <Divider />
                  <Box>
                    <SectionTitle>Thông tin công tác</SectionTitle>
                    <InfoGrid
                      items={[
                        { label: 'Khoa / Bộ môn', value: t.department },
                        { label: 'Chức vụ', value: t.position },
                        { label: 'Ngày vào làm', value: formatDate(t.startDate) },
                        { label: 'Trạng thái công tác', value: <StatusBadge {...teacherStatusBadge(t.status)} /> },
                        { label: 'Số tiết / tuần (HK hiện tại)', value: String(t.periodsPerWeek) },
                        { label: 'Cập nhật lần cuối', value: formatDateTime(t.updatedAt) },
                      ]}
                    />
                  </Box>
                </Stack>
              )}
              {tab === 'expertise' && (
                <Stack spacing={3}>
                  <InfoGrid
                    items={[
                      { label: 'Học vị', value: t.degree },
                      { label: 'Chuyên ngành', value: t.specialization },
                      { label: 'Khoa / Bộ môn', value: t.department },
                    ]}
                  />
                  <Box>
                    <SectionTitle>Môn giảng dạy</SectionTitle>
                    {t.subjectNames.length ? (
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {t.subjectNames.map((n) => (
                          <Chip key={n} icon={<BookOpen size={15} />} label={n} />
                        ))}
                      </Stack>
                    ) : (
                      <EmptyState
                        icon={BookOpen}
                        title="Chưa phân công môn giảng dạy"
                        action={
                          <Button size="small" startIcon={<Pencil size={15} />} onClick={() => actions.run('edit', t)}>
                            Bổ sung
                          </Button>
                        }
                      />
                    )}
                  </Box>
                </Stack>
              )}
              {tab === 'schedule' && <ScheduleTab id={t.id} />}
              {tab === 'classes' && <ClassesTab id={t.id} version={version} />}
              {tab === 'account' &&
                (t.account ? (
                  <Stack spacing={3}>
                    <InfoGrid
                      items={[
                        { label: 'Tên đăng nhập', value: t.account.username },
                        { label: 'Email đăng nhập', value: t.account.email },
                        { label: 'Role', value: <Chip size="small" label="TEACHER" sx={{ fontFamily: 'monospace' }} /> },
                        { label: 'Trạng thái tài khoản', value: <StatusBadge label={t.account.active ? 'Hoạt động' : 'Đã khóa'} tone={t.account.active ? 'success' : 'error'} /> },
                        { label: 'Đăng nhập lần cuối', value: t.account.lastLoginAt ? formatDateTime(t.account.lastLoginAt) : 'Chưa đăng nhập' },
                        {
                          label: 'Mật khẩu',
                          value: t.account.mustChangePassword ? <StatusBadge label="Chờ đổi mật khẩu lần đầu" tone="warning" /> : <StatusBadge label="Đã thiết lập" tone="success" />,
                        },
                      ]}
                    />
                    <Alert severity="info">Mật khẩu được mã hóa và không bao giờ hiển thị. Dùng "Reset mật khẩu" để cấp mật khẩu tạm thời mới.</Alert>
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" color="warning" startIcon={<KeyRound size={16} />} onClick={() => actions.run('reset-password', t)}>
                        Reset mật khẩu
                      </Button>
                      <Button variant="outlined" color={t.account.active ? 'error' : 'success'} startIcon={t.account.active ? <Lock size={16} /> : <LockOpen size={16} />} onClick={toggleAccount}>
                        {t.account.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                      </Button>
                    </Stack>
                  </Stack>
                ) : (
                  <EmptyState icon={ShieldCheck} title="Giáo viên chưa có tài khoản" description="Mở Chỉnh sửa để tạo tài khoản đăng nhập." />
                ))}
            </>
          )}
        </Box>
      </Paper>

      {actions.element}
    </Box>
  );
}
