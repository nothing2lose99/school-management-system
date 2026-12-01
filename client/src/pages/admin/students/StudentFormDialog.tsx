import { useEffect, useMemo, useState } from 'react';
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
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { BookOpenCheck, KeyRound, RefreshCw, UserRound, Users, X } from 'lucide-react';
import {
  GENDER_LABELS,
  GUARDIAN_RELATIONSHIPS,
  STUDENT_PASSWORD_MIN,
  STUDENT_STATUSES,
  STUDENT_STATUS_LABELS,
  emptyStudentInput,
  homeClassAddBlockedReason,
  validateStudentInput,
  type FieldErrors,
  type StudentDetail,
  type StudentInput,
} from '@sm/shared';
import { api, ApiError } from '../../../api';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import FormSection, { FormItem } from '../../../components/form/FormSection';
import AvatarUpload from '../../../components/form/AvatarUpload';
import PasswordField from '../../../components/PasswordField';
import { detailToInput } from './studentUi';

interface Props {
  open: boolean;
  /** null = tạo mới */
  studentId: string | null;
  onClose: () => void;
  onSaved: (s: StudentDetail & { tempPassword?: string }) => void;
}

type Path = string; // 'fullName' | 'guardian.phone' | 'account.username' ...

export default function StudentFormDialog({ open, studentId, onClose, onSaved }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const lk = useLookups();
  const toast = useToast();
  const isEdit = !!studentId;

  const [form, setForm] = useState<StudentInput>(emptyStudentInput());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [usernameTouched, setUsernameTouched] = useState(false);
  /** Lớp hiện tại khi mở form sửa — vẫn hiện trong danh sách dù lớp đã kết thúc khóa */
  const [originalClassId, setOriginalClassId] = useState<string | null>(null);

  /* ---------- Nạp dữ liệu khi mở ---------- */
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setUsernameTouched(isEdit);
    if (isEdit) {
      setLoading(true);
      api
        .get<StudentDetail>(`/students/${studentId}`)
        .then((d) => {
          setForm(detailToInput(d));
          setOriginalClassId(d.classId);
        })
        .catch((e: Error) => setFormError(e.message))
        .finally(() => setLoading(false));
    } else {
      setOriginalClassId(null);
      const init = emptyStudentInput();
      init.academicYearId = lk.currentYear?.id ?? '';
      setForm(init);
      api.get<{ code: string }>('/students/next-code').then(({ code }) =>
        setForm((f) => ({ ...f, code: f.code || code, account: { ...f.account, username: f.account.username || code.toLowerCase() } })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, studentId]);

  /* ---------- Cập nhật trường ---------- */
  const set = (path: Path, value: unknown) => {
    setForm((f) => {
      const next = structuredClone(f) as unknown as Record<string, unknown>;
      const [a, b] = path.split('.');
      if (b) (next[a] as Record<string, unknown>)[b] = value;
      else next[a] = value;
      return next as unknown as StudentInput;
    });
    if (errors[path]) setErrors(({ [path]: _omit, ...rest }) => rest);
  };

  // Lớp của sinh viên = lớp học chung (lớp sinh hoạt theo khóa), không phụ thuộc năm học
  // Lớp đã kết thúc khóa đào tạo không nhận thêm sinh viên (giữ lại lớp hiện tại của sinh viên)
  const classOptions = lk.homeClasses.filter((c) => c.id === originalClassId || !homeClassAddBlockedReason(c));

  const refreshCode = async () => {
    const { code } = await api.get<{ code: string }>('/students/next-code');
    set('code', code);
    if (!usernameTouched) set('account.username', code.toLowerCase());
  };

  /* ---------- Lưu ---------- */
  const save = async () => {
    const errs = validateStudentInput(form, isEdit ? 'update' : 'create');
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Vui lòng kiểm tra lại các trường được đánh dấu');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = isEdit
        ? await api.put<StudentDetail & { tempPassword?: string }>(`/students/${studentId}`, form)
        : await api.post<StudentDetail>('/students', form);
      toast(isEdit ? 'Đã cập nhật hồ sơ sinh viên' : `Đã thêm sinh viên ${saved.fullName}`);
      onSaved(saved);
    } catch (e) {
      const ae = e as ApiError;
      if (ae.fieldErrors) setErrors(ae.fieldErrors);
      setFormError(ae.message);
    } finally {
      setSaving(false);
    }
  };

  /* ---------- Helpers render ---------- */
  const val = (path: Path): string => {
    const [a, b] = path.split('.');
    const v = b ? (form as unknown as Record<string, Record<string, unknown>>)[a][b] : (form as unknown as Record<string, unknown>)[a];
    return v === null || v === undefined ? '' : String(v);
  };
  type FieldProps = Partial<React.ComponentProps<typeof TextField>>;
  const text = (path: Path, label: string, { helperText, onChange, ...rest }: FieldProps = {}) => (
    <TextField
      fullWidth
      size="small"
      label={label}
      value={val(path)}
      {...rest}
      onChange={onChange ?? ((e) => set(path, e.target.value))}
      error={!!errors[path]}
      helperText={errors[path] ?? helperText}
    />
  );
  const select = (path: Path, label: string, options: { value: string | number; label: string }[], extra: FieldProps = {}) => (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      value={val(path)}
      {...extra}
      onChange={(e) => set(path, e.target.value)}
      error={!!errors[path]}
      helperText={errors[path] ?? extra.helperText}
    >
      {!extra.required && (
        <MenuItem value="">
          <em>— Chọn —</em>
        </MenuItem>
      )}
      {options.map((o) => (
        <MenuItem key={o.value} value={String(o.value)}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
  const date = (path: Path, label: string, required = false) => text(path, label, { type: 'date', required, InputLabelProps: { shrink: true } });

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="md" fullScreen={fullScreen} scroll="paper">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
        <Box sx={{ flex: 1 }}>
          {isEdit ? 'Chỉnh sửa sinh viên' : 'Thêm mới sinh viên'}
          <Typography variant="body2" color="text.secondary">
            Các trường có dấu * là bắt buộc
          </Typography>
        </Box>
        <IconButton onClick={onClose} disabled={saving} aria-label="Đóng">
          <X size={20} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {formError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {formError}
          </Alert>
        )}

        {loading ? (
          <Stack spacing={2}>
            <Stack direction="row" spacing={2} alignItems="center">
              <Skeleton variant="circular" width={76} height={76} />
              <Skeleton width={180} />
            </Stack>
            {Array.from({ length: 6 }).map((_, i) => (
              <Stack key={i} direction="row" spacing={2}>
                <Skeleton height={40} sx={{ flex: 1 }} />
                <Skeleton height={40} sx={{ flex: 1 }} />
              </Stack>
            ))}
          </Stack>
        ) : (
          <>
            <AvatarUpload value={form.avatar} onChange={(v) => set('avatar', v)} error={errors.avatar} />

            <FormSection title="A. Thông tin cá nhân" icon={UserRound}>
              <FormItem>
                {text('code', 'Mã sinh viên', {
                  required: isEdit,
                  placeholder: 'Tự động sinh',
                  InputProps: {
                    endAdornment: !isEdit && (
                      <InputAdornment position="end">
                        <Tooltip title="Sinh mã tự động">
                          <IconButton size="small" edge="end" onClick={refreshCode}>
                            <RefreshCw size={15} />
                          </IconButton>
                        </Tooltip>
                      </InputAdornment>
                    ),
                  },
                })}
              </FormItem>
              <FormItem>{text('fullName', 'Họ và tên', { required: true, placeholder: 'Nhập họ và tên' })}</FormItem>
              <FormItem>{date('dateOfBirth', 'Ngày sinh', true)}</FormItem>
              <FormItem>
                {select(
                  'gender',
                  'Giới tính',
                  Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label })),
                  { required: true },
                )}
              </FormItem>
              <FormItem>{text('email', 'Email', { type: 'email', placeholder: 'example@email.com', helperText: 'Có thể dùng để đăng nhập' })}</FormItem>
              <FormItem>{text('phone', 'Số điện thoại', { placeholder: 'Nhập số điện thoại' })}</FormItem>
              <FormItem full>{text('address', 'Địa chỉ', { placeholder: 'Nhập địa chỉ', multiline: true, minRows: 2 })}</FormItem>
            </FormSection>

            <FormSection title="B. Thông tin học tập" icon={BookOpenCheck}>
              <FormItem>
                {select(
                  'academicYearId',
                  'Năm học',
                  lk.years.map((y) => ({ value: y.id, label: y.name + (y.isCurrent ? ' (hiện tại)' : '') })),
                  { required: true },
                )}
              </FormItem>
              <FormItem>
                {select(
                  'classId',
                  'Lớp học chung',
                  classOptions.map((c) => ({ value: c.id, label: `${c.code} · ${c.major} · K${String(c.startYear).slice(-2)}` })),
                  {
                    helperText: classOptions.length ? 'Lớp sinh hoạt theo khóa — có thể để trống (chưa phân lớp)' : 'Chưa có lớp học chung',
                  },
                )}
              </FormItem>
              <FormItem>{date('enrollmentDate', 'Ngày nhập học')}</FormItem>
              <FormItem>
                {select(
                  'status',
                  'Trạng thái học tập',
                  STUDENT_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] })),
                  { required: true },
                )}
              </FormItem>
            </FormSection>

            <FormSection title="C. Thông tin phụ huynh / người giám hộ" icon={Users}>
              <FormItem>{text('guardian.fullName', 'Họ và tên', { placeholder: 'Tên phụ huynh' })}</FormItem>
              <FormItem>{select('guardian.relationship', 'Mối quan hệ', GUARDIAN_RELATIONSHIPS.map((r) => ({ value: r, label: r })))}</FormItem>
              <FormItem>{text('guardian.phone', 'Số điện thoại', { placeholder: 'Số điện thoại liên hệ' })}</FormItem>
              <FormItem>{text('guardian.email', 'Email', { type: 'email', placeholder: 'Email phụ huynh' })}</FormItem>
            </FormSection>

            <FormSection title="D. Thông tin tài khoản" icon={KeyRound}>
              <FormItem>
                {text('account.username', 'Tên đăng nhập', {
                  required: true,
                  placeholder: 'Tên đăng nhập',
                  onChange: (e) => {
                    setUsernameTouched(true);
                    set('account.username', e.target.value.toLowerCase());
                  },
                })}
              </FormItem>
              <FormItem>
                {isEdit ? (
                  <TextField
                    fullWidth
                    size="small"
                    label="Mật khẩu"
                    value="••••••••"
                    disabled
                    helperText="Dùng chức năng Reset mật khẩu để cấp mật khẩu mới"
                  />
                ) : (
                  <PasswordField
                    fullWidth
                    size="small"
                    required
                    label="Mật khẩu khởi tạo"
                    value={form.account.password}
                    onChange={(e) => set('account.password', e.target.value)}
                    onGenerate={(pw) => set('account.password', pw)}
                    error={!!errors['account.password']}
                    helperText={errors['account.password'] ?? `Tối thiểu ${STUDENT_PASSWORD_MIN} ký tự, gồm chữ và số. Sinh viên phải đổi khi đăng nhập lần đầu.`}
                  />
                )}
              </FormItem>
              <FormItem>
                <TextField fullWidth size="small" label="Role" value="STUDENT" disabled helperText="Tự động gán khi tạo tài khoản" />
              </FormItem>
              <FormItem>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Trạng thái tài khoản"
                  value={form.account.active ? 'active' : 'locked'}
                  onChange={(e) => set('account.active', e.target.value === 'active')}
                >
                  <MenuItem value="active">Hoạt động</MenuItem>
                  <MenuItem value="locked">Khóa</MenuItem>
                </TextField>
              </FormItem>
            </FormSection>
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>
          Hủy
        </Button>
        <Button variant="contained" onClick={save} disabled={saving || loading}>
          {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm sinh viên'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
