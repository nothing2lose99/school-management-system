import { useMemo } from 'react';
import type { AcademicYear, ClassRoom, HomeClassListItem, Subject, TeacherOption } from '@sm/shared';
import { useFetch } from './hooks';
import { useAuth } from './auth/AuthContext';
import { PERMISSIONS as P } from '@sm/shared';

/** Dữ liệu tra cứu dùng chung (lớp, môn, giáo viên, năm học) theo quyền của user */
export function useLookups() {
  const { can } = useAuth();
  /** Lớp học phần */
  const classes = useFetch<ClassRoom[]>(can(P.CLASSES_MANAGE, P.CLASSES_VIEW) ? '/classes' : null, []);
  /** Lớp học chung (lớp sinh hoạt theo khóa) */
  const homeClasses = useFetch<HomeClassListItem[]>(can(P.CLASSES_MANAGE, P.CLASSES_VIEW, P.STUDENTS_MANAGE) ? '/home-classes' : null, []);
  const subjects = useFetch<Subject[]>(can(P.SUBJECTS_MANAGE, P.SUBJECTS_VIEW, P.TIMETABLE_VIEW, P.GRADES_VIEW_OWN) ? '/subjects' : null, []);
  const teachers = useFetch<TeacherOption[]>(can(P.TEACHERS_MANAGE) ? '/teachers/options' : null, []);
  const years = useFetch<AcademicYear[]>(can(P.ACADEMIC_VIEW) ? '/academic-years' : null, []);

  return useMemo(() => {
    const currentYear = years.data.find((y) => y.isCurrent) ?? null;
    const currentTerm = currentYear?.terms.find((t) => t.id === currentYear.currentTermId) ?? null;
    const allTerms = years.data.flatMap((y) => y.terms.map((t) => ({ ...t, yearName: y.name })));
    return {
      classes: classes.data,
      homeClasses: homeClasses.data,
      reloadHomeClasses: homeClasses.reload,
      subjects: subjects.data,
      teachers: teachers.data,
      years: years.data,
      currentYear,
      currentTerm,
      allTerms,
      className: (id?: string | null) => classes.data.find((c) => c.id === id)?.name ?? '—',
      homeClassCode: (id?: string | null) => homeClasses.data.find((c) => c.id === id)?.code ?? '—',
      subjectName: (id?: string | null) => subjects.data.find((s) => s.id === id)?.name ?? '—',
      teacherName: (id?: string | null) => teachers.data.find((t) => t.id === id)?.fullName ?? '—',
      loading: classes.loading || homeClasses.loading || subjects.loading || teachers.loading || years.loading,
    };
  }, [classes.data, homeClasses.data, homeClasses.reload, homeClasses.loading, subjects.data, teachers.data, years.data, classes.loading, subjects.loading, teachers.loading, years.loading]);
}
