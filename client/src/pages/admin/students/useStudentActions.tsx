import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { Copy } from 'lucide-react';
import {
  STUDENT_STATUSES,
  STUDENT_STATUS_LABELS,
  homeClassAddBlockedReason,
  type FieldErrors,
  type StudentDetail,
  type StudentListItem,
  type StudentStatus,
} from '@sm/shared';
import { api, ApiError } from '../../../api';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import ConfirmDialog from '../../../components/ConfirmDialog';
import UserAvatar from '../../../components/UserAvatar';
import StatusBadge from '../../../components/StatusBadge';
import StudentFormDialog from './StudentFormDialog';
import { statusBadge } from './studentUi';

export type StudentAction = 'create' | 'edit' | 'assign' | 'transfer' | 'status' | 'reset-password' | 'delete';
type Target = Pick<StudentListItem, 'id' | 'code' | 'fullName' | 'avatar' | 'classId' | 'className' | 'status' | 'academicYearId'>;

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Header nhỏ hiển thị sinh viên đang thao tác */
function StudentChip({ s }: { s: Target }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.5, borderRadius: 2, bgcolor: 'background.default', mb: 2 }}>
      <UserAvatar name={s.fullName} src={s.avatar} size={40} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={600} noWrap>
          {s.fullName}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {s.code} · {s.className || 'Chưa phân lớp'}
        </Typography>
      </Box>
      <StatusBadge {...statusBadge(s.status)} />
    </Stack>
  );
}

/**
 * Quản lý toàn bộ dialog thao tác trên sinh viên.
 * Dùng chung cho trang danh sách và trang chi tiết.
 */
export function useStudentActions(onChanged: (updated?: StudentDetail) => void) {
  const toast = useToast();
  const lk = useLookups();
  const [action, setAction] = useState<StudentAction | null>(null);
  const [target, setTarget] = useState<Target | null>(null);

  // Trạng thái riêng của từng dialog
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [classForm, setClassForm] = useState({ academicYearId: '', classId: '', effectiveDate: todayIso(), note: '' });
  const [statusForm, setStatusForm] = useState<{ status: StudentStatus | ''; note: string }>({ status: '', note: '' });
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setAction(null);
    setTempPassword(null);
  };

  const run = (a: StudentAction, s?: Target) => {
    setTarget(s ?? null);
    setErrors({});
    setError(null);
    setTempPassword(null);
    if ((a === 'assign' || a === 'transfer') && s) {
      setClassForm({
        academicYearId: s.academicYearId ?? lk.currentYear?.id ?? '',
        classId: '',
        effectiveDate: todayIso(),
        note: '',
      });
    }
    if (a === 'status') setStatusForm({ status: '', note: '' });
    setAction(a);
  };

  const classOptions = useMemo(() => lk.homeClasses.filter((c) => c.id !== target?.classId && !homeClassAddBlockedReason(c)), [lk.homeClasses, target?.classId]);

  const submit = async (fn: () => Promise<StudentDetail | void>, success: string) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await fn();
      toast(success);
      setAction(null);
      onChanged(updated ?? undefined);
    } catch (e) {
      const ae = e as ApiError;
      if (ae.fieldErrors) setErrors(ae.fieldErrors);
      setError(ae.message);
    } finally {
      setBusy(false);
    }
  };

  const submitClass = () => {
    if (!target) return;
    if (!classForm.classId) return setErrors({ classId: 'Vui lòng chọn lớp' });
    submit(
      () => api.post<StudentDetail>(`/students/${target.id}/class`, classForm),
      action === 'assign' ? 'Đã phân lớp cho sinh viên' : 'Đã chuyển lớp cho sinh viên',
    );
  };

  const submitStatus = () => {
    if (!target) return;
    if (!statusForm.status) return setErrors({ status: 'Vui lòng chọn trạng thái' });
    submit(() => api.post<StudentDetail>(`/students/${target.id}/status`, statusForm), 'Đã cập nhật trạng thái học tập');
  };

  const submitReset = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const r = await api.post<{ tempPassword: string }>(`/students/${target.id}/reset-password`);
      setTempPassword(r.tempPassword);
      toast('Đã reset mật khẩu');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitDelete = () => {
    if (!target) return;
    submit(async () => {
      await api.delete(`/students/${target.id}`);
    }, `Đã xóa sinh viên ${target.fullName}`);
  };

  const isClass = action === 'assign' || action === 'transfer';

  const element = (
    <>
      <StudentFormDialog
        open={action === 'create' || action === 'edit'}
        studentId={action === 'edit' ? target?.id ?? null : null}
        onClose={close}
        onSaved={(s) => {
          setAction(null);
          onChanged(s);
          if (s.tempPassword) {
            setTarget(s);
            setTempPassword(s.tempPassword);
            setAction('reset-password');
          }
        }}
      />

      {/* Phân lớp / Chuyển lớp */}
      <Dialog open={isClass} onClose={close} fullWidth maxWidth="sm">
        <DialogTitle>{action === 'assign' ? 'Phân lớp' : 'Chuyển lớp'}</DialogTitle>
        <DialogContent>
          {target && <StudentChip s={target} />}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {action === 'transfer' && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Điểm số và lịch sử điểm danh ở lớp cũ được giữ nguyên. Lớp cũ sẽ được đóng trong lịch sử phân lớp.
            </Alert>
          )}
          <Stack spacing={2}>
            <TextField
              select
              fullWidth
              size="small"
              label={action === 'assign' ? 'Lớp học chung' : 'Lớp học chung mới'}
              value={classForm.classId}
              onChange={(e) => {
                setClassForm((f) => ({ ...f, classId: e.target.value }));
                setErrors({});
              }}
              error={!!errors.classId}
              helperText={errors.classId ?? (classOptions.length ? 'Lớp sinh hoạt theo khóa (không gồm lớp đã kết thúc khóa đào tạo)' : 'Không có lớp học chung khác đang nhận sinh viên')}
              disabled={!classOptions.length}
            >
              {classOptions.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.code} · {c.major} · K{String(c.startYear).slice(-2)}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              type="date"
              label="Ngày hiệu lực"
              InputLabelProps={{ shrink: true }}
              value={classForm.effectiveDate}
              onChange={(e) => setClassForm((f) => ({ ...f, effectiveDate: e.target.value }))}
              error={!!errors.effectiveDate}
              helperText={errors.effectiveDate}
            />
            <TextField
              size="small"
              label="Ghi chú"
              multiline
              minRows={2}
              value={classForm.note}
              onChange={(e) => setClassForm((f) => ({ ...f, note: e.target.value }))}
              placeholder={action === 'transfer' ? 'Lý do chuyển lớp' : ''}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button variant="contained" onClick={submitClass} disabled={busy}>
            {action === 'assign' ? 'Phân lớp' : 'Chuyển lớp'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Thay đổi trạng thái */}
      <Dialog open={action === 'status'} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle>Thay đổi trạng thái học tập</DialogTitle>
        <DialogContent>
          {target && <StudentChip s={target} />}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Stack spacing={2}>
            <TextField
              select
              size="small"
              label="Trạng thái mới"
              value={statusForm.status}
              onChange={(e) => {
                setStatusForm((f) => ({ ...f, status: e.target.value as StudentStatus }));
                setErrors({});
              }}
              error={!!errors.status}
              helperText={errors.status ?? 'Không ảnh hưởng đến trạng thái tài khoản'}
            >
              {STUDENT_STATUSES.filter((s) => s !== target?.status).map((s) => (
                <MenuItem key={s} value={s}>
                  <StatusBadge {...statusBadge(s)} />
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Lý do / ghi chú"
              multiline
              minRows={2}
              value={statusForm.note}
              onChange={(e) => setStatusForm((f) => ({ ...f, note: e.target.value }))}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button variant="contained" onClick={submitStatus} disabled={busy}>
            Cập nhật
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset mật khẩu */}
      <Dialog open={action === 'reset-password'} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle>{tempPassword ? 'Mật khẩu tạm thời' : 'Reset mật khẩu'}</DialogTitle>
        <DialogContent>
          {target && <StudentChip s={target} />}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {tempPassword ? (
            <>
              <TextField
                fullWidth
                label="Mật khẩu tạm thời"
                value={tempPassword}
                InputProps={{
                  readOnly: true,
                  sx: { fontFamily: 'monospace', fontSize: 18, letterSpacing: 1 },
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Sao chép">
                        <IconButton
                          onClick={() => {
                            navigator.clipboard?.writeText(tempPassword);
                            toast('Đã sao chép mật khẩu', 'info');
                          }}
                        >
                          <Copy size={17} />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
              <Alert severity="warning" sx={{ mt: 2 }}>
                Mật khẩu chỉ hiển thị <b>một lần</b>. Hãy gửi cho sinh viên; sinh viên sẽ phải đổi mật khẩu khi đăng nhập.
              </Alert>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Hệ thống sẽ tạo mật khẩu tạm thời mới. Mật khẩu cũ sẽ không còn hiệu lực và sinh viên phải đổi mật khẩu ở lần đăng nhập tiếp theo.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {tempPassword ? (
            <Button variant="contained" onClick={close}>
              Đã lưu lại, đóng
            </Button>
          ) : (
            <>
              <Button onClick={close} disabled={busy}>
                Hủy
              </Button>
              <Button variant="contained" color="warning" onClick={submitReset} disabled={busy}>
                Reset mật khẩu
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* Xóa mềm */}
      <ConfirmDialog
        open={action === 'delete'}
        title="Xóa sinh viên"
        message={`Xóa sinh viên ${target?.fullName ?? ''} (${target?.code ?? ''})? Hồ sơ sẽ được ẩn khỏi danh sách và tài khoản bị khóa. Điểm số, điểm danh và lịch sử lớp vẫn được lưu giữ.`}
        onCancel={close}
        onConfirm={submitDelete}
      />
    </>
  );

  return { run, element };
}

export const STATUS_OPTIONS = STUDENT_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] }));
