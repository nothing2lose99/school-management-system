import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Save } from 'lucide-react';
import { GRADE_WEIGHTS_LABEL, type Grade, type GradeType, type Student } from '@sm/shared';
import { api } from '../../api';
import { useFetch } from '../../hooks';
import { useLookups } from '../../lookups';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/PageHeader';
import { GRADE_TYPE_LABELS, weightedAverage } from '../../constants';
import { isoToVn } from '../../components/timetable/timetableUtils';

const TYPES = Object.keys(GRADE_TYPE_LABELS) as GradeType[];
type Sheet = Record<string, Partial<Record<GradeType, string>>>;

/**
 * Bảng điểm theo lớp học phần — Admin (toàn trường) và Giáo viên (lớp mình dạy).
 * Lớp học phần đã gắn môn + học kỳ nên chỉ cần chọn lớp; điểm lưu theo lớp học phần.
 */
export default function GradesPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const lk = useLookups();
  const toast = useToast();

  const [termId, setTermId] = useState('');
  const [classId, setClassId] = useState('');
  const [sheet, setSheet] = useState<Sheet>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Học kỳ mặc định: học kỳ hiện tại
  useEffect(() => {
    if (!termId && lk.currentTerm) setTermId(lk.currentTerm.id);
  }, [lk.currentTerm, termId]);

  /** Lớp học phần của học kỳ (giáo viên: chỉ lớp mình dạy — đã lọc theo quyền từ API) */
  const termClasses = useMemo(
    () => lk.classes.filter((c) => c.termId === termId).sort((a, b) => a.name.localeCompare(b.name)),
    [lk.classes, termId],
  );
  useEffect(() => {
    if (!termClasses.some((c) => c.id === classId)) setClassId(termClasses[0]?.id ?? '');
  }, [termClasses, classId]);

  const cls = termClasses.find((c) => c.id === classId) ?? null;
  const subject = lk.subjects.find((s) => s.id === cls?.subjectId);
  const students = useFetch<Student[]>(cls ? `/classes/${cls.id}/students` : null, []);
  const grades = useFetch<Grade[]>(cls ? `/grades?classId=${cls.id}` : null, []);
  const roster = cls ? students.data : [];

  useEffect(() => {
    const s: Sheet = {};
    grades.data.forEach((g) => {
      if (g.classId === cls?.id) s[g.studentId] = { ...s[g.studentId], [g.type]: String(g.score) };
    });
    setSheet(s);
    setSaveError(null);
  }, [grades.data, cls?.id]);

  const setScore = (studentId: string, type: GradeType, value: string) => {
    if (value !== '' && !/^\d{0,2}([.,]\d{0,2})?$/.test(value)) return;
    setSheet((s) => ({ ...s, [studentId]: { ...s[studentId], [type]: value.replace(',', '.') } }));
  };

  const invalid = Object.values(sheet).some((row) => Object.values(row).some((v) => v !== '' && v !== undefined && (Number(v) < 0 || Number(v) > 10)));

  const save = async () => {
    if (!cls) return;
    setSaving(true);
    setSaveError(null);
    try {
      const entries = roster.flatMap((st) =>
        TYPES.map((type) => {
          const v = sheet[st.id]?.[type];
          return { studentId: st.id, type, score: v === undefined || v === '' ? null : Number(v) };
        }),
      );
      const r = await api.post<{ changed: number }>('/grades/bulk', { classId: cls.id, entries });
      toast(r.changed ? `Đã lưu bảng điểm lớp ${cls.name} (${r.changed} điểm thay đổi)` : 'Bảng điểm không có thay đổi');
      grades.reload();
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const avgOf = (studentId: string) => {
    const row = sheet[studentId] ?? {};
    const scores = TYPES.filter((t) => row[t] !== undefined && row[t] !== '').map((t) => ({ type: t, score: Number(row[t]) }));
    return weightedAverage(scores);
  };

  return (
    <Box>
      <PageHeader
        title={isTeacher ? 'Nhập điểm' : 'Quản lý điểm số'}
        subtitle={`Nhập điểm theo lớp học phần · Hệ số: ${GRADE_WEIGHTS_LABEL}`}
        actions={
          <Button variant="contained" startIcon={<Save size={18} />} onClick={save} disabled={saving || invalid || !cls || !roster.length}>
            {saving ? 'Đang lưu...' : 'Lưu bảng điểm'}
          </Button>
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField select size="small" label="Học kỳ" value={termId} onChange={(e) => setTermId(e.target.value)} sx={{ minWidth: 220 }}>
            {lk.allTerms.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.name} ({t.yearName})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Lớp học phần"
            value={cls?.id ?? ''}
            onChange={(e) => setClassId(e.target.value)}
            disabled={!termClasses.length}
            sx={{ minWidth: 320 }}
          >
            {termClasses.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
                <Typography component="span" fontSize={13} color="text.secondary" ml={1}>
                  {lk.subjectName(c.subjectId)}
                </Typography>
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        {cls && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 4 }} flexWrap="wrap" useFlexGap mt={2}>
            <Info label="Môn học" value={subject ? `${subject.code} · ${subject.name}` : '—'} />
            <Info label="Số tín chỉ" value={subject ? String(subject.credits) : '—'} />
            {!isTeacher && <Info label="Giáo viên" value={cls.homeroomTeacherId ? lk.teacherName(cls.homeroomTeacherId) : 'Chưa phân công'} />}
            <Info label="Thời gian học" value={cls.startDate ? `${isoToVn(cls.startDate)} - ${isoToVn(cls.endDate)}` : '—'} />
            <Info label="Sĩ số" value={`${roster.length} sinh viên`} />
          </Stack>
        )}
      </Paper>

      {!lk.loading && !termClasses.length && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {isTeacher ? 'Bạn không dạy lớp học phần nào trong học kỳ này.' : 'Học kỳ này chưa có lớp học phần nào.'}
        </Alert>
      )}
      {invalid && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Điểm phải nằm trong khoảng 0 – 10
        </Alert>
      )}
      {saveError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSaveError(null)}>
          {saveError}
        </Alert>
      )}

      {cls && (
        <Paper>
          {(students.loading || grades.loading) && <LinearProgress />}
          <TableContainer>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 44 }}>#</TableCell>
                  <TableCell>Sinh viên</TableCell>
                  {TYPES.map((t) => (
                    <TableCell key={t} align="center" sx={{ width: 104, whiteSpace: 'nowrap' }}>
                      {GRADE_TYPE_LABELS[t]}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ width: 90, whiteSpace: 'nowrap' }}>
                    TB môn
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {roster.map((s, i) => {
                  const avg = avgOf(s.id);
                  return (
                    <TableRow key={s.id} hover>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        <Typography fontSize={14.5} fontWeight={500}>
                          {s.fullName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {s.code}
                        </Typography>
                      </TableCell>
                      {TYPES.map((t) => (
                        <TableCell key={t} align="center" sx={{ py: 0.5 }}>
                          <TextField
                            size="small"
                            value={sheet[s.id]?.[t] ?? ''}
                            onChange={(e) => setScore(s.id, t, e.target.value)}
                            inputProps={{ inputMode: 'decimal', 'aria-label': `${GRADE_TYPE_LABELS[t]} ${s.code}`, style: { textAlign: 'center', padding: '6px 4px' } }}
                            sx={{ width: 70 }}
                          />
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        <Typography fontWeight={700} color={avg === null ? 'text.disabled' : avg >= 5 ? 'success.main' : 'error.main'}>
                          {avg ?? '—'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!students.loading && !roster.length && (
                  <TableRow>
                    <TableCell colSpan={TYPES.length + 3}>
                      <Typography color="text.secondary" align="center" py={3}>
                        Lớp chưa có sinh viên đang học
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}
    </Box>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography fontSize={12} color="text.secondary">
        {label}
      </Typography>
      <Typography fontSize={14} fontWeight={600}>
        {value}
      </Typography>
    </Box>
  );
}
