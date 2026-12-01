import { Chip, Typography } from '@mui/material';
import { DEFAULT_CREDITS, MAX_CREDITS, MIN_CREDITS, type Subject } from '@sm/shared';
import ResourcePage from '../../components/ResourcePage';
import { slugify } from '../../urlFilters';

/** Nhóm môn theo mã ngành (3 chữ cái đầu của mã môn) */
const GROUPS: Record<string, string> = {
  INT: 'Công nghệ thông tin',
  MAT: 'Toán',
  ENG: 'Ngoại ngữ',
};
const groupOf = (code: string) => GROUPS[code.slice(0, 3)] ?? 'Khác';

export default function SubjectsPage() {
  return (
    <ResourcePage<Subject>
      title="Quản lý môn học"
      subtitle="Danh mục học phần: mã môn chuẩn CĐ/ĐH và số tín chỉ"
      endpoint="/subjects"
      entityLabel="môn học"
      searchText={(s) => `${s.code} ${s.name}`}
      filters={[
        { label: 'Nhóm môn', param: 'group', options: Object.values(GROUPS).map((g) => ({ value: g, label: g, param: slugify(g) })), match: (s, v) => groupOf(s.code) === v },
        {
          label: 'Số tín chỉ',
          param: 'credits',
          options: Array.from({ length: MAX_CREDITS - MIN_CREDITS + 1 }, (_, i) => ({ value: i + MIN_CREDITS, label: `${i + MIN_CREDITS} tín chỉ` })),
          match: (s, v) => String(s.credits) === v,
          minWidth: 140,
        },
      ]}
      emptyItem={{ code: '', name: '', credits: DEFAULT_CREDITS }}
      toPayload={(f) => ({ ...f, code: String(f.code ?? '').trim().toUpperCase(), credits: f.credits === '' ? DEFAULT_CREDITS : Number(f.credits) })}
      columns={[
        {
          key: 'code',
          label: 'Mã môn',
          render: (s) => (
            <Typography fontSize={14} fontWeight={600} color="primary.main" sx={{ fontFamily: 'monospace' }}>
              {s.code}
            </Typography>
          ),
        },
        { key: 'name', label: 'Tên môn' },
        { key: 'group', label: 'Nhóm môn', hideOnMobile: true, render: (s) => <Chip size="small" label={groupOf(s.code)} /> },
        { key: 'credits', label: 'Số tín chỉ', align: 'center' },
      ]}
      fields={[
        { name: 'code', label: 'Mã môn', required: true, half: true, helperText: '3 chữ cái mã ngành + 4 chữ số, vd: INT2204' },
        { name: 'credits', label: 'Số tín chỉ', type: 'number', required: true, half: true, helperText: `Mặc định ${DEFAULT_CREDITS}, từ ${MIN_CREDITS} đến ${MAX_CREDITS}` },
        { name: 'name', label: 'Tên môn', required: true, helperText: 'Vd: Lập trình Java, Cơ sở dữ liệu' },
      ]}
    />
  );
}
