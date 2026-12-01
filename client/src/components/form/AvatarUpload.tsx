import { useRef, useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { ImagePlus, Trash2, User } from 'lucide-react';

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = ['image/png', 'image/jpeg', 'image/webp'];

/** Đọc ảnh và thu nhỏ về tối đa 256px (giảm dung lượng lưu trữ) */
function resizeImage(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File ảnh không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function AvatarUpload({ value, onChange, error }: { value: string | null; onChange: (v: string | null) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setLocalError(null);
    if (!ACCEPT.includes(file.type)) return setLocalError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP');
    if (file.size > MAX_BYTES) return setLocalError('Ảnh tối đa 2 MB');
    try {
      onChange(await resizeImage(file));
    } catch (e) {
      setLocalError((e as Error).message);
    }
  };

  const err = localError ?? error;

  return (
    <Stack direction="row" spacing={2} alignItems="center">
      <Box
        onClick={() => input.current?.click()}
        sx={{
          width: 76,
          height: 76,
          borderRadius: '50%',
          bgcolor: 'background.default',
          border: '1px dashed',
          borderColor: err ? 'error.main' : 'divider',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          cursor: 'pointer',
          color: 'text.secondary',
          flexShrink: 0,
          '&:hover': { borderColor: 'primary.main' },
        }}
      >
        {value ? <Box component="img" src={value} alt="Ảnh đại diện" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <User size={30} strokeWidth={1.5} />}
      </Box>
      <Box>
        <Typography fontWeight={600} fontSize={14.5}>
          Ảnh đại diện
        </Typography>
        <Typography variant="caption" color={err ? 'error' : 'text.secondary'} display="block">
          {err ?? 'JPG, PNG, WEBP. Tối đa 2 MB.'}
        </Typography>
        <Stack direction="row" spacing={1} mt={0.75}>
          <Button size="small" variant="outlined" startIcon={<ImagePlus size={15} />} onClick={() => input.current?.click()}>
            {value ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </Button>
          {value && (
            <Button size="small" color="error" startIcon={<Trash2 size={15} />} onClick={() => onChange(null)}>
              Xóa
            </Button>
          )}
        </Stack>
      </Box>
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT.join(',')}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </Stack>
  );
}
