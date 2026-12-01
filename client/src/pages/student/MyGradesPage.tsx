import { Fragment, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  Collapse,
  Grid2 as Grid,
  IconButton,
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
  Tooltip,
  Typography,
  alpha,
} from '@mui/material';
import { Award, BookCheck, ChevronDown, CircleCheck, CircleX, GraduationCap, Sigma } from 'lucide-react';
import {
  COURSE_RESULT_LABELS,
  GRADE_TYPES,
  GRADE_TYPE_LABELS,
  GRADE_WEIGHTS,
  GRADE_SCALE,
  type GpaSummary,
  type StudentTranscript,
  type TranscriptCourse,
  type TranscriptTerm,
} from '@sm/shared';
import { useFetch } from '../../hooks';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import { ErrorState } from '../../components/States';
import { isoToVn } from '../../components/timetable/timetableUtils';

const fmt = (n: number | null | undefined, digits = 2) => (n === null || n === undefined ? '—' : n.toFixed(digits));

/** Màu điểm chữ */
const letterColor = (letter: string) =>
  letter.startsWith('A') || letter === 'B+' ? 'success' : letter.startsWith('B') || letter === 'C+' ? 'primary' : letter === 'F' ? 'error' : 'warning';

/**
 * Kết quả học tập của sinh viên: bảng điểm theo học kỳ, chỉ các học phần đã / đang học.
 * Mỗi học kỳ có tổng kết học kỳ và tích lũy đến hết học kỳ đó.
 */
export default function MyGradesPage() {
  const { data, loading, error, reload } = useFetch<StudentTranscript | null>('/grades/transcript', null);
  const [termFilter, setTermFilter] = useState('');
  const terms = data?.terms ?? [];
  const shown = termFilter ? terms.filter((t) => t.termId === termFilter) : terms;

  const counts = useMemo(() => {
    const all = terms.flatMap((t) => t.courses);
    return {
      total: all.length,
      passed: all.filter((c) => c.result === 'passed').length,
      studying: all.filter((c) => c.result === 'studying').length,
    };
  }, [terms]);
  const cum = data?.cumulative;

  return (
    <Box>
      <PageHeader
        title="Kết quả học tập"
        subtitle="Các học phần bạn đã và đang học, theo từng học kỳ · điểm hệ 10, hệ 4 và điểm chữ"
        actions={
          <TextField
            select
            size="small"
            label="Học kỳ"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            InputLabelProps={{ shrink: true }}
            SelectProps={{ displayEmpty: true }}
            sx={{ minWidth: 240 }}
          >
            <MenuItem value="">Tất cả học kỳ</MenuItem>
            {terms.map((t) => (
              <MenuItem key={t.termId} value={t.termId}>
                {t.termName} ({t.yearName})
              </MenuItem>
            ))}
          </TextField>
        }
      />

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Điểm TB tích lũy (hệ 4)" value={fmt(cum?.gpa4)} icon={GraduationCap} color="#3b5bdb" loading={loading} hint={cum?.rank ? `Xếp loại: ${cum.rank}` : 'Chưa có học phần hoàn thành'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Điểm TB tích lũy (hệ 10)" value={fmt(cum?.gpa10)} icon={Sigma} color="#0ca678" loading={loading} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="Tín chỉ tích lũy"
            value={cum ? `${cum.earnedCredits}/${cum.registeredCredits}` : '—'}
            icon={Award}
            color="#f08c00"
            loading={loading}
            hint="Đạt / đã có điểm"
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="Học phần"
            value={`${counts.passed}/${counts.total}`}
            icon={BookCheck}
            color="#7048e8"
            loading={loading}
            hint={counts.studying ? `Đã đạt · ${counts.studying} đang học` : 'Đã đạt'}
          />
        </Grid>
      </Grid>

      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {!loading && !error && !terms.length && <Alert severity="info">Bạn chưa đăng ký học phần nào.</Alert>}

      <Stack spacing={2.5}>
        {shown.map((t) => (
          <TermCard key={t.termId} term={t} />
        ))}
      </Stack>

      {!!terms.length && (
        <Paper variant="outlined" sx={{ mt: 2.5, p: 2 }}>
          <Typography fontSize={13} fontWeight={700} mb={1}>
            Thang quy đổi điểm
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {GRADE_SCALE.map((s, i) => (
              <Chip
                key={s.letter}
                size="small"
                variant="outlined"
                color={letterColor(s.letter)}
                label={`${s.letter}: ${i === 0 ? `≥ ${s.min}` : s.min === 0 ? `< ${GRADE_SCALE[i - 1].min}` : `${s.min} – ${(GRADE_SCALE[i - 1].min - 0.1).toFixed(1)}`} · ${s.gpa.toFixed(1)}`}
              />
            ))}
          </Stack>
          <Typography fontSize={12.5} color="text.secondary" mt={1}>
            Điểm học phần = trung bình có hệ số ({GRADE_TYPES.map((x) => `${GRADE_TYPE_LABELS[x]} ×${GRADE_WEIGHTS[x]}`).join(', ')}), chỉ tính khi đã có điểm cuối kỳ.
            Học phần đạt khi điểm từ 4.0 (D) trở lên. Điểm TB học kỳ / tích lũy tính theo số tín chỉ.
          </Typography>
        </Paper>
      )}
    </Box>
  );
}

/* ================================================================== */
/* Một học kỳ                                                          */
/* ================================================================== */
const head = { fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' as const, color: 'text.secondary', py: 1 };

function TermCard({ term: t }: { term: TranscriptTerm }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Paper sx={{ overflow: 'hidden' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ sm: 'center' }}
        spacing={1}
        sx={{ px: 2, py: 1.5, bgcolor: (th) => alpha(th.palette.primary.main, 0.07), borderBottom: 1, borderColor: 'divider' }}
      >
        <Box sx={{ flex: 1 }}>
          <Typography fontWeight={700} color="primary.main">
            Năm học {t.yearName} · {t.termName}
          </Typography>
          <Typography fontSize={12.5} color="text.secondary">
            {isoToVn(t.startDate)} - {isoToVn(t.endDate)}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Chip size="small" label={`${t.courses.length} học phần`} />
          <Chip size="small" label={`${t.totalCredits} tín chỉ`} />
        </Stack>
      </Stack>

      <TableContainer>
        <Table size="small" sx={{ minWidth: 820 }}>
          <TableHead>
            <TableRow>
              <TableCell align="center" sx={{ ...head, width: 48 }}>
                STT
              </TableCell>
              <TableCell sx={{ ...head, width: 110 }}>Mã môn</TableCell>
              <TableCell sx={head}>Tên môn học</TableCell>
              <TableCell align="center" sx={{ ...head, width: 70 }}>
                Số TC
              </TableCell>
              <TableCell align="center" sx={{ ...head, width: 80 }}>
                Hệ 10
              </TableCell>
              <TableCell align="center" sx={{ ...head, width: 70 }}>
                Hệ 4
              </TableCell>
              <TableCell align="center" sx={{ ...head, width: 90 }}>
                Điểm chữ
              </TableCell>
              <TableCell align="center" sx={{ ...head, width: 120 }}>
                Kết quả
              </TableCell>
              <TableCell align="center" sx={{ ...head, width: 70 }}>
                Chi tiết
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {t.courses.map((c, i) => (
              <CourseRow key={c.classId} index={i + 1} c={c} open={open === c.classId} onToggle={() => setOpen(open === c.classId ? null : c.classId)} />
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Grid container sx={{ bgcolor: 'background.default', borderTop: 1, borderColor: 'divider' }}>
        <Grid size={{ xs: 12, md: 6 }} sx={{ p: 2, borderRight: { md: 1 }, borderColor: 'divider' }}>
          <SummaryBlock title={`Tổng kết ${t.termName}`} s={t.term} earnedLabel="Số tín chỉ đạt" />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }} sx={{ p: 2 }}>
          <SummaryBlock title="Tích lũy đến hết học kỳ" s={t.cumulative} earnedLabel="Tín chỉ tích lũy / đã có điểm" cumulative />
        </Grid>
      </Grid>
    </Paper>
  );
}

function SummaryBlock({ title, s, earnedLabel, cumulative }: { title: string; s: GpaSummary; earnedLabel: string; cumulative?: boolean }) {
  const has = s.registeredCredits > 0;
  const rows = [
    { label: earnedLabel, value: has ? (cumulative ? `${s.earnedCredits}/${s.registeredCredits}` : String(s.earnedCredits)) : '—' },
    { label: 'Điểm TB hệ 10', value: fmt(s.gpa10) },
    { label: 'Điểm TB hệ 4', value: fmt(s.gpa4) },
  ];
  return (
    <Box>
      <Typography fontSize={13} fontWeight={700} mb={0.75}>
        {title}
      </Typography>
      {rows.map((r) => (
        <Stack key={r.label} direction="row" justifyContent="space-between" sx={{ py: 0.25, maxWidth: 360 }}>
          <Typography fontSize={13.5} color="text.secondary">
            {r.label}
          </Typography>
          <Typography fontSize={13.5} fontWeight={700} color={r.value === '—' ? 'text.disabled' : 'text.primary'}>
            {r.value}
          </Typography>
        </Stack>
      ))}
      {!has && (
        <Typography fontSize={12} color="text.disabled" mt={0.5}>
          Chưa có học phần hoàn thành điểm cuối kỳ
        </Typography>
      )}
    </Box>
  );
}

/* ================================================================== */
/* Một học phần + chi tiết điểm thành phần                             */
/* ================================================================== */
function CourseRow({ index, c, open, onToggle }: { index: number; c: TranscriptCourse; open: boolean; onToggle: () => void }) {
  const done = c.score10 !== null;
  return (
    <Fragment>
      <TableRow hover sx={{ '& > td': { borderBottom: open ? 0 : undefined } }}>
        <TableCell align="center">{index}</TableCell>
        <TableCell sx={{ fontWeight: 600, color: 'primary.main', whiteSpace: 'nowrap' }}>{c.subjectCode}</TableCell>
        <TableCell>
          <Typography fontSize={14} fontWeight={500}>
            {c.subjectName}
          </Typography>
          <Typography fontSize={12} color="text.secondary">
            {c.className}
          </Typography>
        </TableCell>
        <TableCell align="center">{c.credits}</TableCell>
        <TableCell align="center">
          {done ? (
            <Typography fontWeight={700} fontSize={14}>
              {fmt(c.score10, 1)}
            </Typography>
          ) : c.provisional !== null ? (
            <Tooltip title="Tạm tính từ các cột điểm đã có (chưa có điểm cuối kỳ)">
              <Typography fontSize={13} color="text.disabled" sx={{ fontStyle: 'italic' }}>
                ~{fmt(c.provisional, 1)}
              </Typography>
            </Tooltip>
          ) : (
            ''
          )}
        </TableCell>
        <TableCell align="center">{done ? fmt(c.score4, 1) : ''}</TableCell>
        <TableCell align="center">
          {c.letter && <Chip size="small" color={letterColor(c.letter)} label={c.letter} sx={{ fontWeight: 700, minWidth: 40 }} />}
        </TableCell>
        <TableCell align="center">
          {c.result === 'passed' ? (
            <Tooltip title="Đạt">
              <Box component="span" sx={{ color: 'success.main', display: 'inline-flex' }}>
                <CircleCheck size={20} />
              </Box>
            </Tooltip>
          ) : c.result === 'failed' ? (
            <Tooltip title="Không đạt — cần học lại">
              <Box component="span" sx={{ color: 'error.main', display: 'inline-flex' }}>
                <CircleX size={20} />
              </Box>
            </Tooltip>
          ) : (
            <Chip
              size="small"
              variant="outlined"
              color={c.result === 'missing-final' ? 'warning' : 'default'}
              label={COURSE_RESULT_LABELS[c.result]}
              sx={{ fontSize: 11.5 }}
            />
          )}
        </TableCell>
        <TableCell align="center">
          <Tooltip title={open ? 'Ẩn chi tiết' : 'Xem điểm thành phần'}>
            <IconButton size="small" onClick={onToggle} aria-expanded={open} aria-label={`Chi tiết ${c.subjectName}`}>
              <Box component="span" sx={{ display: 'inline-flex', transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'none' }}>
                <ChevronDown size={18} />
              </Box>
            </IconButton>
          </Tooltip>
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell colSpan={9} sx={{ py: 0, bgcolor: (th) => alpha(th.palette.primary.main, 0.025) }}>
          <Collapse in={open} unmountOnExit>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 1.5, md: 4 }} sx={{ py: 1.75, pl: { md: 6 } }}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {GRADE_TYPES.map((type) => (
                  <Box key={type} sx={{ px: 1.5, py: 0.75, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'background.paper', minWidth: 96, textAlign: 'center' }}>
                    <Typography fontSize={11.5} color="text.secondary" noWrap>
                      {GRADE_TYPE_LABELS[type]} ×{GRADE_WEIGHTS[type]}
                    </Typography>
                    <Typography fontSize={16} fontWeight={700} color={c.scores[type] === undefined ? 'text.disabled' : 'text.primary'}>
                      {c.scores[type] ?? '—'}
                    </Typography>
                  </Box>
                ))}
              </Stack>
              <Box>
                <Typography fontSize={13}>
                  <Typography component="span" fontSize={13} color="text.secondary">
                    Lớp học phần:{' '}
                  </Typography>
                  {c.className}
                </Typography>
                {c.teacherName && (
                  <Typography fontSize={13}>
                    <Typography component="span" fontSize={13} color="text.secondary">
                      Giáo viên:{' '}
                    </Typography>
                    {c.teacherName}
                  </Typography>
                )}
                <Typography fontSize={13}>
                  <Typography component="span" fontSize={13} color="text.secondary">
                    Thời gian học:{' '}
                  </Typography>
                  {isoToVn(c.startDate)} - {isoToVn(c.endDate)}
                </Typography>
                {!done && (
                  <Typography fontSize={12.5} color="warning.main" mt={0.5}>
                    {c.result === 'missing-final' ? 'Lớp đã kết thúc nhưng chưa có điểm cuối kỳ' : 'Đang học — điểm học phần tính khi có điểm cuối kỳ'}
                  </Typography>
                )}
              </Box>
            </Stack>
          </Collapse>
        </TableCell>
      </TableRow>
    </Fragment>
  );
}
