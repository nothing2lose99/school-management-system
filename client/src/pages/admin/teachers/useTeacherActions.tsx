import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { TEACHER_STATUSES, type FieldErrors, type TeacherDetail, type TeacherListItem, type TeacherStatus } from '@sm/shared';
import { api, ApiError } from '../../../api';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import ConfirmDialog from '../../../components/ConfirmDialog';
import PersonChip from '../../../components/PersonChip';
import StatusBadge from '../../../components/StatusBadge';
import ResetPasswordDialog from '../../../components/ResetPasswordDialog';
import TeacherFormDialog from './TeacherFormDialog';
import { teacherStatusBadge } from './teacherUi';

export type TeacherAction = 'create' | 'edit' | 'homeroom' | 'status' | 'reset-password' | 'delete';
type Target = Pick<TeacherListItem, 'id' | 'code' | 'fullName' | 'avatar' | 'status' | 'department' | 'homeroomClasses' | 'subjectIds'>;

/** Quản lý toàn bộ dialog thao tác trên giáo viên — dùng chung cho danh sách & chi tiết */
export function useTeacherActions(onChanged: (updated?: TeacherDetail) => void) {
  const toast = useToast();
  const lk = useLookups();
  const [action, setAction] = useState<TeacherAction | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [homeroomIds, setHomeroomIds] = useState<string[]>([]);
  const [statusForm, setStatusForm] = useState<{ status: TeacherStatus | ''; note: string }>({ status: '', note: '' });
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setAction(null);
  };

  const run = (a: TeacherAction, t?: Target) => {
    setTarget(t ?? null);
    setErrors({});
    setError(null);
    setTempPassword(null);
    if (a === 'homeroom' && t) setHomeroomIds(t.homeroomClasses.map((c) => c.id));
    if (a === 'status') setStatusForm({ status: '', note: '' });
    setAction(a);
  };

  const submit = async (fn: () => Promise<TeacherDetail | void>, success: string) => {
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

  /** Xóa mềm — lỗi nghiệp vụ (còn lịch dạy / đứng lớp) báo qua toast */
  const removeTeacher = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await api.delete(`/teachers/${target.id}`);
      toast(`Đã xóa giáo viên ${target.fullName}`);
      setAction(null);
      onChanged(undefined);
    } catch (e) {
      toast((e as Error).message, 'error');
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  // Lớp học phần có môn thuộc chuyên môn giáo viên (năm học hiện tại) để phân công đứng lớp
  const homeroomOptions = useMemo(
    () =>
      lk.classes.filter(
        (c) =>
          homeroomIds.includes(c.id) ||
          ((!lk.currentYear || c.academicYearId === lk.currentYear.id) && (!c.subjectId || !!target?.subjectIds.includes(c.subjectId))),
      ),
    [lk.classes, lk.currentYear, homeroomIds, target?.subjectIds],
  );

  const chip = target && (
    <PersonChip
      name={target.fullName}
      avatar={target.avatar}
      subtitle={`${target.code} · ${target.department || 'Chưa có khoa'}`}
      badge={teacherStatusBadge(target.status)}
    />
  );

  const element = (
    <>
      <TeacherFormDialog
        open={action === 'create' || action === 'edit'}
        teacherId={action === 'edit' ? target?.id ?? null : null}
        onClose={close}
        onSaved={(t) => {
          setAction(null);
          onChanged(t);
          if (t.tempPassword) {
            setTarget(t);
            setTempPassword(t.tempPassword);
            setAction('reset-password');
          }
        }}
      />

      {/* Phân công đứng lớp */}
      <Dialog open={action === 'homeroom'} onClose={close} fullWidth maxWidth="sm">
        <DialogTitle>Phân công đứng lớp</DialogTitle>
        <DialogContent>
          {chip}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography variant="body2" color="text.secondary" mb={1}>
            Chọn các lớp học phần do giáo viên đứng lớp{lk.currentYear ? ` (năm học ${lk.currentYear.name})` : ''}. Chỉ hiển thị lớp có môn thuộc chuyên môn của giáo viên. Mỗi lớp chỉ có một GV đứng lớp — chọn lớp đã có GV sẽ thay thế người hiện tại.
          </Typography>
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, maxHeight: 320, overflow: 'auto', px: 1 }}>
            {homeroomOptions.map((c) => {
              const current = lk.teachers.find((t) => t.id === c.homeroomTeacherId);
              const mine = c.homeroomTeacherId === target?.id;
              return (
                <FormControlLabel
                  key={c.id}
                  sx={{ display: 'flex', mx: 0, py: 0.25, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}
                  control={
                    <Checkbox
                      size="small"
                      checked={homeroomIds.includes(c.id)}
                      onChange={(e) => setHomeroomIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id)))}
                    />
                  }
                  label={
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ width: '100%' }}>
                      <Box sx={{ minWidth: 150 }}>
                        <Typography fontWeight={600} fontSize={14}>
                          {c.name}
                        </Typography>
                        <Typography fontSize={12} color="text.secondary">
                          {lk.subjectName(c.subjectId)}
                        </Typography>
                      </Box>
                      <Typography fontSize={13} color={current && !mine ? 'warning.main' : 'text.secondary'}>
                        {mine ? 'Đang đứng lớp' : current ? `GV hiện tại: ${current.fullName}` : 'Chưa có GV đứng lớp'}
                      </Typography>
                    </Stack>
                  }
                  slotProps={{ typography: { sx: { flex: 1 } } }}
                />
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => target && submit(() => api.put<TeacherDetail>(`/teachers/${target.id}/homeroom`, { classIds: homeroomIds }), 'Đã cập nhật phân công đứng lớp')}
          >
            Lưu phân công
          </Button>
        </DialogActions>
      </Dialog>

      {/* Thay đổi trạng thái công tác */}
      <Dialog open={action === 'status'} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle>Thay đổi trạng thái công tác</DialogTitle>
        <DialogContent>
          {chip}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Stack spacing={2}>
            <TextField
              select
              size="small"
              label="Trạng thái mới"
              value={statusForm.status}
              onChange={(e) => {
                setStatusForm((f) => ({ ...f, status: e.target.value as TeacherStatus }));
                setErrors({});
              }}
              error={!!errors.status}
              helperText={errors.status ?? 'Không ảnh hưởng đến trạng thái tài khoản'}
            >
              {TEACHER_STATUSES.filter((s) => s !== target?.status).map((s) => (
                <MenuItem key={s} value={s}>
                  <StatusBadge {...teacherStatusBadge(s)} />
                </MenuItem>
              ))}
            </TextField>
            <TextField size="small" label="Lý do / ghi chú" multiline minRows={2} value={statusForm.note} onChange={(e) => setStatusForm((f) => ({ ...f, note: e.target.value }))} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => {
              if (!target) return;
              if (!statusForm.status) return setErrors({ status: 'Vui lòng chọn trạng thái' });
              submit(() => api.post<TeacherDetail>(`/teachers/${target.id}/status`, statusForm), 'Đã cập nhật trạng thái công tác');
            }}
          >
            Cập nhật
          </Button>
        </DialogActions>
      </Dialog>

      <ResetPasswordDialog
        open={action === 'reset-password'}
        onClose={close}
        endpoint={target ? `/teachers/${target.id}/reset-password` : undefined}
        initialPassword={tempPassword}
        header={chip}
        subjectLabel="giáo viên"
      />

      <ConfirmDialog
        open={action === 'delete'}
        title="Xóa giáo viên"
        message={`Xóa giáo viên ${target?.fullName ?? ''} (${target?.code ?? ''})? Hồ sơ sẽ được ẩn và tài khoản bị khóa. Không thể xóa khi giáo viên còn lịch dạy trong học kỳ hiện tại hoặc đang đứng lớp.`}
        onCancel={close}
        onConfirm={removeTeacher}
      />
    </>
  );

  return { run, element };
}
