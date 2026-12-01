import { useEffect, useState, type ComponentProps } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  ListItemText,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { BriefcaseBusiness, GraduationCap, KeyRound, RefreshCw, UserRound, X } from 'lucide-react';
import {
  DEGREES,
  DEPARTMENTS,
  GENDER_LABELS,
  POSITIONS,
  STUDENT_PASSWORD_MIN,
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  emptyTeacherInput,
  validateTeacherInput,
  type FieldErrors,
  type TeacherDetail,
  type TeacherInput,
} from '@sm/shared';
import { api, ApiError } from '../../../api';
import { useLookups } from '../../../lookups';
import { useToast } from '../../../components/Toast';
import FormSection, { FormItem } from '../../../components/form/FormSection';
import AvatarUpload from '../../../components/form/AvatarUpload';
import PasswordField from '../../../components/PasswordField';
import { detailToInput } from './teacherUi';

interface Props {
  open: boolean;
  /** null = tạo mới */
  teacherId: string | null;
  onClose: () => void;
  onSaved: (t: TeacherDetail & { tempPassword?: string }) => void;
}

type FieldProps = Partial<ComponentProps<typeof TextField>>;

export default function TeacherFormDialog({ open, teacherId, onClose, onSaved }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const lk = useLookups();
  const toast = useToast();
  const isEdit = !!teacherId;

  const [form, setForm] = useState<TeacherInput>(emptyTeacherInput());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [usernameTouched, setUsernameTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setUsernameTouched(isEdit);
    if (isEdit) {
      setLoading(true);
      api
        .get<TeacherDetail>(`/teachers/${teacherId}`)
        .then((d) => setForm(detailToInput(d)))
        .catch((e: Error) => setFormError(e.message))
        .finally(() => setLoading(false));
    } else {
      setForm(emptyTeacherInput());
      api.get<{ code: string }>('/teachers/next-code').then(({ code }) =>
        setForm((f) => ({ ...f, code: f.code || code, account: { ...f.account, username: f.account.username || code.toLowerCase() } })),
      );
    }
  }, [open, teacherId, isEdit]);

  const set = (path: string, value: unknown) => {
    setForm((f) => {
      const next = structuredClone(f) as unknown as Record<string, unknown>;
      const [a, b] = path.split('.');
      if (b) (next[a] as Record<string, unknown>)[b] = value;
      else next[a] = value;
      return next as unknown as TeacherInput;
    });
    if (errors[path]) setErrors(({ [path]: _omit, ...rest }) => rest);
  };

  const refreshCode = async () => {
    const { code } = await api.get<{ code: string }>('/teachers/next-code');
    set('code', code);
    if (!usernameTouched) set('account.username', code.toLowerCase());
  };

  const save = async () => {
    const errs = validateTeacherInput(form, isEdit ? 'update' : 'create');
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Vui lòng kiểm tra lại các trường được đánh dấu');
    setSaving(true);
    setFormError(null);
    try {
      const saved = isEdit
        ? await api.put<TeacherDetail & { tempPassword?: string }>(`/teachers/${teacherId}`, form)
        : await api.post<TeacherDetail>('/teachers', form);
      toast(isEdit ? 'Đã cập nhật hồ sơ giáo viên' : `Đã thêm giáo viên ${saved.fullName}`);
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
  const val = (path: string): string => {
    const [a, b] = path.split('.');
    const rec = form as unknown as Record<string, unknown>;
    const v = b ? (rec[a] as Record<string, unknown>)[b] : rec[a];
    return v === null || v === undefined ? '' : String(v);
  };
  const text = (path: string, label: string, { helperText, onChange, ...rest }: FieldProps = {}) => (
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
  const select = (path: string, label: string, options: readonly string[] | { value: string; label: string }[], extra: FieldProps = {}) => (
    <TextField select fullWidth size="small" label={label} value={val(path)} {...extra} onChange={(e) => set(path, e.target.value)} error={!!errors[path]} helperText={errors[path] ?? extra.helperText}>
      {!extra.required && (
        <MenuItem value="">
          <em>— Chọn —</em>
        </MenuItem>
      )}
      {options.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return (
          <MenuItem key={opt.value} value={opt.value}>
            {opt.label}
          </MenuItem>
        );
      })}
    </TextField>
  );
  const date = (path: string, label: string, required = false) => text(path, label, { type: 'date', required, InputLabelProps: { shrink: true } });

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="md" fullScreen={fullScreen} scroll="paper">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
        <Box sx={{ flex: 1 }}>
          {isEdit ? 'Chỉnh sửa giáo viên' : 'Thêm mới giáo viên'}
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
                {text('code', 'Mã giáo viên', {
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
                {select('gender', 'Giới tính', Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label })), { required: true })}
              </FormItem>
              <FormItem>{text('email', 'Email công tác', { type: 'email', required: true, placeholder: 'example@school.edu.vn', helperText: 'Dùng để đăng nhập' })}</FormItem>
              <FormItem>{text('phone', 'Số điện thoại', { placeholder: 'Nhập số điện thoại' })}</FormItem>
              <FormItem full>{text('address', 'Địa chỉ', { placeholder: 'Nhập địa chỉ', multiline: true, minRows: 2 })}</FormItem>
            </FormSection>

            <FormSection title="B. Thông tin công tác" icon={BriefcaseBusiness}>
              <FormItem>{select('department', 'Khoa / Bộ môn', DEPARTMENTS, { required: true })}</FormItem>
              <FormItem>{select('position', 'Chức vụ', POSITIONS)}</FormItem>
              <FormItem>{date('startDate', 'Ngày vào làm')}</FormItem>
              <FormItem>
                {select(
                  'status',
                  'Trạng thái công tác',
                  TEACHER_STATUSES.map((s) => ({ value: s, label: TEACHER_STATUS_LABELS[s] })),
                  { required: true },
                )}
              </FormItem>
            </FormSection>

            <FormSection title="C. Chuyên môn" icon={GraduationCap}>
              <FormItem>{select('degree', 'Học vị', DEGREES)}</FormItem>
              <FormItem>{text('specialization', 'Chuyên ngành', { placeholder: 'Vd: Khoa học máy tính' })}</FormItem>
              <FormItem full>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Môn giảng dạy"
                  value={form.subjectIds}
                  onChange={(e) => set('subjectIds', typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                  error={!!errors.subjectIds}
                  helperText={errors.subjectIds ?? 'Chọn một hoặc nhiều môn'}
                  SelectProps={{
                    multiple: true,
                    renderValue: (sel) => (
                      <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                        {(sel as string[]).map((id) => (
                          <Chip key={id} size="small" label={lk.subjectName(id)} />
                        ))}
                      </Stack>
                    ),
                  }}
                >
                  {lk.subjects.map((s) => (
                    <MenuItem key={s.id} value={s.id} dense>
                      <Checkbox size="small" checked={form.subjectIds.includes(s.id)} />
                      <ListItemText primary={s.name} secondary={s.code} />
                    </MenuItem>
                  ))}
                </TextField>
              </FormItem>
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
                  <TextField fullWidth size="small" label="Mật khẩu" value="••••••••" disabled helperText="Dùng chức năng Reset mật khẩu để cấp mật khẩu mới" />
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
                    helperText={errors['account.password'] ?? `Tối thiểu ${STUDENT_PASSWORD_MIN} ký tự, gồm chữ và số. Phải đổi khi đăng nhập lần đầu.`}
                  />
                )}
              </FormItem>
              <FormItem>
                <TextField fullWidth size="small" label="Role" value="TEACHER" disabled helperText="Tự động gán khi tạo tài khoản" />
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
          {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm giáo viên'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
