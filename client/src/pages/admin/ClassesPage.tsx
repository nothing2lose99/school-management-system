import { useState } from 'react';
import { Box, Chip, IconButton, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import { BookOpen, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  CLASS_STATUSES,
  CLASS_STATUS_LABELS,
  DEPARTMENTS,
  MAJORS,
  DEFAULT_TRAINING_YEARS,
  HOME_CLASS_STATUSES,
  HOME_CLASS_STATUS_LABELS,
  classStatus,
  cohortLabel,
  homeClassAddBlockedReason,
  homeClassEndDate,
  homeClassStartDate,
  homeClassStatus,
  homeClassStudyYear,
  type ClassRoom,
  type ClassStatus,
  type HomeClassListItem,
  type HomeClassStatus,
} from '@sm/shared';
import ResourcePage from '../../components/ResourcePage';
import StatusBadge, { type BadgeTone } from '../../components/StatusBadge';
import { useLookups } from '../../lookups';
import { slugify, yearParam } from '../../urlFilters';
import ClassMembersDialog, { type MembersTarget } from './classes/ClassMembersDialog';

const STATUS_TONE: Record<ClassStatus, BadgeTone> = { upcoming: 'info', ongoing: 'success', ended: 'neutral' };
const HOME_STATUS_TONE: Record<HomeClassStatus, BadgeTone> = { upcoming: 'info', ongoing: 'success', ended: 'neutral' };

/** dd/mm/yyyy */
const vnDate = (iso?: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

type TabId = 'sections' | 'home';

/**
 * Module Lớp học gồm 2 loại lớp:
 *  - Lớp học phần: dạy 1 môn riêng (vd Lập trình Java-A), có học kỳ, thời gian học, GV đứng lớp
 *  - Lớp học chung: sinh viên cùng khóa, cùng ngành (vd DHCNTT21A), có GV chủ nhiệm
 * Sinh viên thuộc lớp học chung; lớp học phần chọn các lớp học chung tham gia.
 */
export default function ClassesPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get('tab') === 'lop-chung' ? 'home' : 'sections';
  const lk = useLookups();

  // Đổi tab: bỏ bộ lọc / tìm kiếm của tab cũ
  const tabs = (
    <Tabs
      value={tab}
      onChange={(_e, v: TabId) => setParams(v === 'home' ? { tab: 'lop-chung' } : {}, { replace: true })}
      sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
    >
      <Tab value="sections" icon={<BookOpen size={17} />} iconPosition="start" label={`Lớp học phần (${lk.classes.length})`} sx={{ minHeight: 48 }} />
      <Tab value="home" icon={<Users size={17} />} iconPosition="start" label={`Lớp học chung (${lk.homeClasses.length})`} sx={{ minHeight: 48 }} />
    </Tabs>
  );

  return tab === 'home' ? <HomeClassesTab tabs={tabs} /> : <SectionsTab tabs={tabs} />;
}

/* ================================================================== */
/* Tab: Lớp học phần                                                   */
/* ================================================================== */
function SectionsTab({ tabs }: { tabs: React.ReactNode }) {
  const lk = useLookups();
  const yearOptions = lk.years.map((y) => ({ value: y.id, label: y.name, param: yearParam(y) }));
  const termOf = (c: Pick<ClassRoom, 'academicYearId' | 'termId'>) => lk.years.find((y) => y.id === c.academicYearId)?.terms.find((t) => t.id === c.termId);
  const subjectOptions = lk.subjects.map((s) => ({ value: s.id, label: s.name, param: s.code }));
  // Dialog danh sách sinh viên của lớp học phần (kèm hàm tải lại danh sách lớp để cập nhật sĩ số)
  const [members, setMembers] = useState<{ target: MembersTarget; reload: () => void } | null>(null);

  return (
    <>
    <ResourcePage<ClassRoom>
      title="Quản lý lớp học"
      subtitle="Lớp học phần: lớp dạy 1 môn riêng biệt (vd Lập trình Java-A, Java-B) — thêm / xóa sinh viên trực tiếp tại từng lớp"
      tabs={tabs}
      onChanged={lk.reloadHomeClasses}
      endpoint="/classes"
      entityLabel="lớp học phần"
      searchText={(c) => `${c.name} ${lk.subjectName(c.subjectId)} ${lk.teacherName(c.homeroomTeacherId)}`}
      filters={[
        { label: 'Trạng thái', param: 'status', options: CLASS_STATUSES.map((s) => ({ value: s, label: CLASS_STATUS_LABELS[s] })), match: (c, v) => classStatus(c) === v, minWidth: 160 },
        { label: 'Môn học', param: 'subject', options: subjectOptions, match: (c, v) => c.subjectId === v, minWidth: 190 },
        { label: 'Năm học', param: 'year', options: yearOptions, match: (c, v) => c.academicYearId === v, minWidth: 150 },
      ]}
      rowActions={(c, reload) => (
        <Tooltip title="Danh sách sinh viên">
          <IconButton size="small" color="primary" onClick={() =>
              setMembers({
                target: {
                  kind: 'section',
                  id: c.id,
                  name: c.name,
                  description: [lk.subjectName(c.subjectId), termOf(c)?.name].filter(Boolean).join(' · '),
                },
                reload,
              })
            }>
            <Users size={16} />
          </IconButton>
        </Tooltip>
      )}
      emptyItem={{
        name: '',
        subjectId: '',
        academicYearId: lk.currentYear?.id ?? '',
        termId: lk.currentTerm?.id ?? '',
        startDate: '',
        endDate: '',
        homeroomTeacherId: '',
      }}
      toForm={(c) => ({
        ...c,
        subjectId: c.subjectId ?? '',
        termId: c.termId ?? '',
        homeroomTeacherId: c.homeroomTeacherId ?? '',
      })}
      // Sinh viên của lớp chỉ thay đổi qua dialog "Danh sách sinh viên"
      toPayload={({ studentIds: _ignored, ...f }) => f}
      columns={[
        {
          key: 'name',
          label: 'Tên lớp học phần',
          render: (c) => (
            <Typography fontSize={14} fontWeight={600}>
              {c.name}
            </Typography>
          ),
        },
        {
          key: 'subjectId',
          label: 'Tên môn',
          render: (c) => (c.subjectId ? <Chip size="small" label={lk.subjectName(c.subjectId)} /> : '—'),
        },
        {
          key: 'studentIds',
          label: 'Sĩ số',
          align: 'center',
          render: (c) => (
            <Typography fontSize={14} fontWeight={c.studentIds?.length ? 500 : 400} color={c.studentIds?.length ? 'text.primary' : 'text.disabled'}>
              {c.studentIds?.length ?? 0}
            </Typography>
          ),
        },
        {
          key: 'homeroomTeacherId',
          label: 'GV đứng lớp',
          render: (c) => (c.homeroomTeacherId ? lk.teacherName(c.homeroomTeacherId) : <Typography fontSize={13} color="text.disabled">Chưa phân công</Typography>),
        },
        {
          key: 'term',
          label: 'Học kỳ',
          render: (c) => {
            const term = termOf(c);
            return (
              <Box>
                <Typography fontSize={14} sx={{ whiteSpace: 'nowrap' }}>
                  {c.startDate ? `${vnDate(c.startDate)} - ${vnDate(c.endDate)}` : '—'}
                </Typography>
                {term && (
                  <Typography fontSize={12} color="text.secondary">
                    {term.name} · {lk.years.find((y) => y.id === c.academicYearId)?.name}
                  </Typography>
                )}
              </Box>
            );
          },
        },
        {
          key: 'status',
          label: 'Trạng thái',
          render: (c) => {
            const st = classStatus(c);
            return st ? <StatusBadge label={CLASS_STATUS_LABELS[st]} tone={STATUS_TONE[st]} /> : '—';
          },
        },
      ]}
      fields={[
        { name: 'name', label: 'Tên lớp học phần', required: true, half: true, helperText: 'Vd: Lập trình Java-A, Lập trình Java-B' },
        {
          name: 'subjectId',
          label: 'Môn học',
          type: 'select',
          required: true,
          half: true,
          options: subjectOptions,
          resets: ['homeroomTeacherId'],
        },
        { name: 'academicYearId', label: 'Năm học', type: 'select', required: true, half: true, options: yearOptions, resets: ['termId'] },
        {
          name: 'termId',
          label: 'Học kỳ',
          type: 'select',
          required: true,
          half: true,
          options: (f) =>
            (lk.years.find((y) => y.id === f.academicYearId)?.terms ?? []).map((t) => ({
              value: t.id,
              label: `${t.name} (${vnDate(t.startDate)} - ${vnDate(t.endDate)})`,
            })),
          disabledWhen: (f) => !f.academicYearId,
          resets: ['startDate', 'endDate'],
        },
        { name: 'startDate', label: 'Ngày bắt đầu', type: 'date', half: true, helperText: 'Để trống = ngày bắt đầu học kỳ' },
        { name: 'endDate', label: 'Ngày kết thúc', type: 'date', half: true, helperText: 'Để trống = ngày kết thúc học kỳ' },
        {
          name: 'homeroomTeacherId',
          label: 'GV đứng lớp',
          type: 'select',
          options: (f) =>
            lk.teachers
              .filter((t) => (t.status === 'working' || t.id === f.homeroomTeacherId) && (!f.subjectId || t.subjectIds.includes(String(f.subjectId))))
              .map((t) => ({ value: t.id, label: `${t.fullName} (${t.code})` })),
          disabledWhen: (f) => !f.subjectId,
          helperText: (f) => (!f.subjectId ? 'Chọn môn học trước' : 'Chỉ hiển thị giáo viên đang công tác giảng dạy môn này'),
        },
      ]}
    />
    <ClassMembersDialog
      target={members?.target ?? null}
      onClose={() => setMembers(null)}
      onChanged={() => {
        members?.reload();
        lk.reloadHomeClasses();
      }}
    />
    </>
  );
}

/* ================================================================== */
/* Tab: Lớp học chung                                                  */
/* ================================================================== */
function HomeClassesTab({ tabs }: { tabs: React.ReactNode }) {
  const lk = useLookups();
  const thisYear = new Date().getFullYear();
  const cohortYears = [...new Set(lk.homeClasses.map((h) => h.startYear))].sort((a, b) => b - a);
  const teacherOptions = (f: Record<string, unknown>) =>
    lk.teachers.filter((t) => t.status === 'working' || t.id === f.advisorTeacherId).map((t) => ({ value: t.id, label: `${t.fullName} (${t.code})` }));

  const [members, setMembers] = useState<{ target: MembersTarget; reload: () => void } | null>(null);

  return (
    <>
    <ResourcePage<HomeClassListItem>
      title="Quản lý lớp học"
      subtitle="Lớp học chung: lớp sinh hoạt của sinh viên cùng khóa, cùng ngành (vd DHCNTT21A = CNTT · Khóa 21 · lớp A)"
      tabs={tabs}
      onChanged={lk.reloadHomeClasses}
      endpoint="/home-classes"
      entityLabel="lớp học chung"
      searchText={(h) => `${h.code} ${h.major} ${h.department} ${h.advisorName}`}
      filters={[
        {
          label: 'Trạng thái',
          param: 'status',
          options: HOME_CLASS_STATUSES.map((s) => ({ value: s, label: HOME_CLASS_STATUS_LABELS[s], param: slugify(HOME_CLASS_STATUS_LABELS[s]) })),
          match: (h, v) => homeClassStatus(h) === v,
          minWidth: 170,
        },
        {
          label: 'Khoa',
          param: 'department',
          options: DEPARTMENTS.map((d) => ({ value: d, label: d, param: slugify(d) })),
          match: (h, v) => h.department === v,
          minWidth: 200,
        },
        {
          label: 'Khóa',
          param: 'cohort',
          options: cohortYears.map((y) => ({ value: y, label: `K${String(y).slice(-2)} (${y})`, param: `k${String(y).slice(-2)}` })),
          match: (h, v) => String(h.startYear) === v,
          minWidth: 130,
        },
      ]}
      emptyItem={{
        code: '',
        department: DEPARTMENTS[0],
        major: MAJORS[0],
        startYear: thisYear,
        endYear: thisYear + DEFAULT_TRAINING_YEARS,
        advisorTeacherId: '',
      }}
      toForm={(h) => ({ ...h, advisorTeacherId: h.advisorTeacherId ?? '' })}
      toPayload={(f) => ({
        code: String(f.code ?? '').trim().toUpperCase(),
        department: f.department,
        major: f.major,
        startYear: Number(f.startYear),
        endYear: Number(f.endYear),
        advisorTeacherId: f.advisorTeacherId || null,
      })}
      canDelete={(h) => h.studentCount === 0 && h.sectionCount === 0}
      rowActions={(h, reload) => (
        <Tooltip title="Danh sách sinh viên">
          <IconButton
            size="small"
            color="primary"
            onClick={() =>
              setMembers({
                target: {
                  kind: 'home',
                  id: h.id,
                  name: h.code,
                  description: `${h.major} · ${cohortLabel(h)} · ${HOME_CLASS_STATUS_LABELS[homeClassStatus(h)]}`,
                  addBlockedReason: homeClassAddBlockedReason(h),
                },
                reload,
              })
            }
          >
            <Users size={16} />
          </IconButton>
        </Tooltip>
      )}
      columns={[
        {
          key: 'code',
          label: 'Mã lớp',
          render: (h) => (
            <Typography fontSize={14} fontWeight={600} color="primary.main">
              {h.code}
            </Typography>
          ),
        },
        {
          key: 'major',
          label: 'Ngành / Khoa',
          render: (h) => (
            <Box>
              <Typography fontSize={14}>{h.major}</Typography>
              <Typography fontSize={12} color="text.secondary">
                {h.department}
              </Typography>
            </Box>
          ),
        },
        { key: 'cohort', label: 'Khóa', render: (h) => <Typography fontSize={14} sx={{ whiteSpace: 'nowrap' }}>{cohortLabel(h)}</Typography> },
        {
          key: 'advisor',
          label: 'GV chủ nhiệm',
          hideOnMobile: true,
          render: (h) => h.advisorName || <Typography fontSize={13} color="text.disabled">Chưa phân công</Typography>,
        },
        { key: 'studentCount', label: 'Sĩ số', align: 'center', render: (h) => h.studentCount },
        { key: 'sectionCount', label: 'Lớp học phần', align: 'center', hideOnMobile: true, render: (h) => h.sectionCount || '—' },
        {
          key: 'status',
          label: 'Trạng thái',
          render: (h) => {
            const st = homeClassStatus(h);
            const year = homeClassStudyYear(h);
            return (
              <Box>
                <StatusBadge label={HOME_CLASS_STATUS_LABELS[st]} tone={HOME_STATUS_TONE[st]} />
                <Typography fontSize={12} color={st === 'ended' && h.studentCount ? 'warning.main' : 'text.secondary'} mt={0.25} sx={{ whiteSpace: 'nowrap' }}>
                  {st === 'ongoing' && year
                    ? `Năm ${year.current}/${year.total}`
                    : st === 'upcoming'
                      ? `Khai giảng ${vnDate(homeClassStartDate(h))}`
                      : h.studentCount
                        ? `Còn ${h.studentCount} SV chưa tốt nghiệp`
                        : `Kết thúc ${vnDate(homeClassEndDate(h))}`}
                </Typography>
              </Box>
            );
          },
        },
      ]}
      fields={[
        { name: 'code', label: 'Mã lớp', required: true, helperText: 'Vd: DHCNTT21A, CDKT19A' },
        { name: 'department', label: 'Khoa', type: 'select', required: true, half: true, options: DEPARTMENTS.map((d) => ({ value: d, label: d })) },
        { name: 'major', label: 'Ngành', type: 'select', required: true, half: true, options: MAJORS.map((m) => ({ value: m, label: m })) },
        { name: 'startYear', label: 'Năm nhập học', type: 'number', required: true, half: true, helperText: (f) => (f.startYear ? `Khóa K${String(f.startYear).slice(-2)}` : undefined) },
        { name: 'endYear', label: 'Năm tốt nghiệp (dự kiến)', type: 'number', required: true, half: true },
        {
          name: 'advisorTeacherId',
          label: 'GV chủ nhiệm',
          type: 'select',
          options: teacherOptions,
          helperText: 'Cố vấn học tập của lớp — có thể để trống',
        },
      ]}
    />
    <ClassMembersDialog
      target={members?.target ?? null}
      onClose={() => setMembers(null)}
      onChanged={() => {
        members?.reload();
        lk.reloadHomeClasses();
      }}
    />
    </>
  );
}
