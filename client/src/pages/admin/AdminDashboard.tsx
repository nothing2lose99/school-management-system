import {
  Alert,
  Avatar,
  Box,
  Chip,
  Grid2 as Grid,
  LinearProgress,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Paper,
  Skeleton,
  Typography,
} from '@mui/material';
import { Activity, BookOpen, CalendarCheck, CalendarRange, School, SquareUser, Users } from 'lucide-react';
import type { AdminDashboardStats } from '@sm/shared';
import { useFetch } from '../../hooks';
import StatCard from '../../components/StatCard';
import PageHeader from '../../components/PageHeader';
import { formatDateTime } from '../../constants';

export default function AdminDashboard() {
  const { data, loading, error } = useFetch<AdminDashboardStats | null>('/dashboard/admin', null);

  const rate = data?.attendanceRate ?? 0;
  const rateColor = rate >= 90 ? 'success' : rate >= 75 ? 'warning' : 'error';

  return (
    <Box>
      <PageHeader title="Tổng quan" subtitle="Tình hình hoạt động của nhà trường" />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard label="Tổng số sinh viên" value={data?.totalStudents ?? 0} icon={Users} color="#3b5bdb" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard label="Tổng số giáo viên" value={data?.totalTeachers ?? 0} icon={SquareUser} color="#0ca678" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard label="Tổng số lớp học" value={data?.totalClasses ?? 0} icon={School} color="#f08c00" loading={loading} hint="Trong năm học hiện tại" />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard label="Tổng số môn học" value={data?.totalSubjects ?? 0} icon={BookOpen} color="#ae3ec9" loading={loading} />
        </Grid>

        {/* Tỷ lệ chuyên cần */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <CalendarCheck size={20} />
              <Typography variant="h6" fontSize={16}>
                Tỷ lệ chuyên cần
              </Typography>
            </Box>
            {loading ? (
              <Skeleton height={60} />
            ) : (
              <>
                <Typography variant="h4" fontWeight={700} color={`${rateColor}.main`}>
                  {rate}%
                </Typography>
                <LinearProgress variant="determinate" value={rate} color={rateColor} sx={{ height: 8, borderRadius: 4, my: 1.5 }} />
                <Typography variant="body2" color="text.secondary">
                  Tính trên các buổi có mặt và đi muộn trong học kỳ hiện tại
                </Typography>
              </>
            )}
          </Paper>
        </Grid>

        {/* Năm học & học kỳ hiện tại */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <CalendarRange size={20} />
              <Typography variant="h6" fontSize={16}>
                Năm học & học kỳ hiện tại
              </Typography>
            </Box>
            {loading ? (
              <Skeleton height={60} />
            ) : data?.currentAcademicYear ? (
              <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Năm học
                  </Typography>
                  <Typography variant="h5">{data.currentAcademicYear.name}</Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Học kỳ
                  </Typography>
                  {data.currentTerm ? (
                    <Chip label={data.currentTerm.name} color="primary" sx={{ mt: 0.5, fontWeight: 600 }} />
                  ) : (
                    <Typography color="text.secondary">Chưa thiết lập</Typography>
                  )}
                </Box>
              </Box>
            ) : (
              <Typography color="text.secondary">Chưa thiết lập năm học hiện tại</Typography>
            )}
          </Paper>
        </Grid>

        {/* Hoạt động gần đây */}
        {/* <Grid size={12}>
          <Paper sx={{ p: 2.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Activity size={20} />
              <Typography variant="h6" fontSize={16}>
                Hoạt động gần đây
              </Typography>
            </Box>
            {loading ? (
              <Skeleton height={120} />
            ) : data?.recentActivities.length ? (
              <List disablePadding>
                {data.recentActivities.map((a) => (
                  <ListItem key={a.id} disableGutters divider>
                    <ListItemAvatar>
                      <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.main', width: 36, height: 36, fontSize: 14 }}>
                        {a.actor.split(' ').pop()?.[0]?.toUpperCase()}
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <>
                          <b>{a.actor}</b> {a.action} <b>{a.target}</b>
                        </>
                      }
                      secondary={formatDateTime(a.createdAt)}
                    />
                  </ListItem>
                ))}
              </List>
            ) : (
              <Typography color="text.secondary">Chưa có hoạt động nào</Typography>
            )}
          </Paper>
        </Grid> */}
      </Grid>
    </Box>
  );
}
