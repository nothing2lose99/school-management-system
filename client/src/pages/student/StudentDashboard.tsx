import { Box, Grid2 as Grid } from '@mui/material';
import { Award, Bell, CalendarCheck, CalendarRange, School } from 'lucide-react';
import { useFetch } from '../../hooks';
import { useAuth } from '../../auth/AuthContext';
import StatCard from '../../components/StatCard';
import PageHeader from '../../components/PageHeader';

interface StudentStats {
  currentAcademicYear: string | null;
  currentTerm: string | null;
  className: string | null;
  averageScore: number | null;
  attendanceRate: number;
  unreadNotifications: number;
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading } = useFetch<StudentStats | null>('/dashboard/me', null);

  return (
    <Box>
      <PageHeader title={`Xin chào, ${user?.fullName ?? ''}`} subtitle="Tổng quan học tập của bạn" />
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Lớp" value={data?.className ?? '—'} icon={School} loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Điểm trung bình học kỳ" value={data?.averageScore ?? '—'} icon={Award} color="#0ca678" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Tỷ lệ chuyên cần" value={`${data?.attendanceRate ?? 0}%`} icon={CalendarCheck} color="#ae3ec9" loading={loading} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <StatCard label="Thông báo từ giáo viên" value={data?.unreadNotifications ?? 0} icon={Bell} color="#f08c00" loading={loading} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <StatCard
            label="Năm học & học kỳ"
            value={data?.currentAcademicYear ?? '—'}
            hint={data?.currentTerm ?? undefined}
            icon={CalendarRange}
            color="#1098ad"
            loading={loading}
          />
        </Grid>
      </Grid>
    </Box>
  );
}
