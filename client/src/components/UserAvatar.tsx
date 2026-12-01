import { Avatar, type AvatarProps } from '@mui/material';

const PALETTE = ['#3b5bdb', '#0ca678', '#f08c00', '#ae3ec9', '#1098ad', '#e8590c', '#5f3dc4', '#c2255c'];

/** Chữ cái đầu của tên (tên Việt: lấy chữ cái của tên gọi, ví dụ "Nguyễn Văn An" → "A") */
export function initials(name: string, max = 1) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const picked = max === 1 ? [parts[parts.length - 1]] : [parts[0], parts[parts.length - 1]].slice(0, max);
  return picked.map((p) => p[0]!.toUpperCase()).join('');
}

const colorOf = (name: string) => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

interface Props extends Omit<AvatarProps, 'src'> {
  name: string;
  src?: string | null;
  size?: number;
}

/** Avatar có fallback bằng chữ cái đầu và màu nền theo tên */
export default function UserAvatar({ name, src, size = 36, sx, ...rest }: Props) {
  return (
    <Avatar
      src={src ?? undefined}
      alt={name}
      sx={{ width: size, height: size, fontSize: size * 0.42, fontWeight: 600, bgcolor: colorOf(name), ...sx }}
      {...rest}
    >
      {initials(name)}
    </Avatar>
  );
}
