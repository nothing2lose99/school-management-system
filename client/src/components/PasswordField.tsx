import { useState } from 'react';
import { IconButton, InputAdornment, TextField, Tooltip, type TextFieldProps } from '@mui/material';
import { Eye, EyeOff, Wand2 } from 'lucide-react';

/** Sinh mật khẩu ngẫu nhiên gồm chữ + số */
export function generatePassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = crypto.getRandomValues(new Uint32Array(length));
  let pw = Array.from(arr, (n) => chars[n % chars.length]).join('');
  if (!/\d/.test(pw)) pw = pw.slice(0, -1) + '7';
  if (!/[A-Za-z]/.test(pw)) pw = 'a' + pw.slice(1);
  return pw;
}

type Props = Omit<TextFieldProps, 'type'> & {
  /** Hiện nút sinh mật khẩu ngẫu nhiên */
  onGenerate?: (pw: string) => void;
};

export default function PasswordField({ onGenerate, InputProps, ...props }: Props) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? 'text' : 'password'}
      autoComplete="new-password"
      InputProps={{
        ...InputProps,
        endAdornment: (
          <InputAdornment position="end">
            {onGenerate && (
              <Tooltip title="Tạo mật khẩu ngẫu nhiên">
                <IconButton
                  size="small"
                  edge="end"
                  onClick={() => {
                    onGenerate(generatePassword());
                    setShow(true);
                  }}
                >
                  <Wand2 size={16} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
              <IconButton size="small" edge="end" onClick={() => setShow((s) => !s)} sx={{ ml: 0.5 }}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </IconButton>
            </Tooltip>
          </InputAdornment>
        ),
      }}
    />
  );
}
