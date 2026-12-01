import { Box, Grid2 as Grid } from '@mui/material';
import { CalendarCheck, CalendarRange, Clock, School, Users } from 'lucide-react';
import { useFetch } from '../../hooks';
import { useAuth } from '../../auth/AuthContext';
import StatCard from '../../components/StatCard';
import PageHeader from '../../components/PageHeader';

interface TeacherStats {
  currentAcademicYear: string | null;
  currentTerm: string | null;
  totalClasses: number;
  totalStudents: number;
  periodsPerWeek: number;
  attendanceRate: number;
}

export default function TeacherDashboard() {
  const { user } = useAuth();
  const { data, loading } = useFetch<TeacherStats | null>('/dashboard/me', null);

  return (
    <Box>
      <PageHeader title={`Xin chào, ${user?.fullName ?? ''}`} subtitle="Tổng quan công tác giảng dạy" />
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Lớp phụ trách" value={data?.totalClasses ?? 0} icon={School} loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Sinh viên" value={data?.totalStudents ?? 0} icon={Users} color="#0ca678" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, lg: 4 }}>
          <StatCard label="Số tiết / tuần" value={data?.periodsPerWeek ?? 0} icon={Clock} color="#f08c00" loading={loading} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 6 }}>
          <StatCard label="Tỷ lệ chuyên cần các lớp" value={`${data?.attendanceRate ?? 0}%`} icon={CalendarCheck} color="#ae3ec9" loading={loading} />
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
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
