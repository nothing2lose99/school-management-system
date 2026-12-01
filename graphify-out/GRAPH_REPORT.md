# Graph Report - school-management-system  (2026-12-01)

## Corpus Check
- 110 files · ~71,141 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: (none) 1)

## Summary
- 1000 nodes · 3266 edges · 46 communities (45 shown, 1 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 66,601 input · 0 output

## Community Hubs (Navigation)
- Student Routes & Excel Import
- Timetable UI Components
- Client API & Resource Page
- Server Auth & CRUD Router
- Client Dependencies
- GitHub Pages Deploy Workflow
- Student Detail & Fetch Hooks
- App Routing & Auth Guards
- Server Dependencies
- Dashboard & Resource Routes
- DB Migrations & Seed Data
- Classes Management Page
- Teacher Form & Shared Types
- README Architecture Concepts
- Data Table & Local Storage
- Shared Dialog Components
- Generic Resource Page Logic
- Attendance & Grades Pages
- Student Shared Validation
- Transcript Service
- Auth Context & Navigation
- Student Form UI
- Root Workspace Config
- Class Members Dialog
- JSON Database Core
- Service Errors & Class Members
- List Page Filters & Export
- Timetable Session Service
- Attendance Service
- Client TS Config
- Password Field & Teacher Form
- Shared Domain Types
- Import Dialog & Toasts
- URL Filter Codecs
- Student Row Actions
- Server TS Config
- Client HTTP Layer
- README Module Catalog
- Shared Package Config
- Shared TS Config
- Student Form Dialog
- My Grades Page
- User Avatar
- Avatar Upload
- Graphify Tooling Docs
- Activity Log & Dashboard Docs

## God Nodes (most connected - your core abstractions)
1. `@mui/material` - 53 edges
2. `react` - 44 edges
3. `logActivity()` - 44 edges
4. `useFetch()` - 41 edges
5. `useLookups()` - 41 edges
6. `lucide-react` - 39 edges
7. `useToast()` - 36 edges
8. `StudentsPage()` - 33 edges
9. `TimetableManagePage()` - 32 edges
10. `TeachersPage()` - 32 edges

## Surprising Connections (you probably didn't know these)
- `AttendancePage()` --indirect_call--> `periodRangeLabel()`  [INFERRED]
  client/src/pages/shared/AttendancePage.tsx → shared/src/timetable.ts
- `assertAttendanceSession()` --indirect_call--> `dayLabel()`  [INFERRED]
  server/src/services/attendanceService.ts → shared/src/timetable.ts
- `saveAttendance()` --indirect_call--> `periodRangeLabel()`  [INFERRED]
  server/src/services/attendanceService.ts → shared/src/timetable.ts
- `Props` --references--> `TeacherOption`  [EXTRACTED]
  client/src/components/timetable/SessionFormDialog.tsx → shared/src/teachers.ts
- `Props` --references--> `ClassRoom`  [EXTRACTED]
  client/src/components/timetable/SessionFormDialog.tsx → shared/src/types.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Permission enforcement across shared/server/client** — readme_permission_model, readme_navigation_config, readme_data_scope, readme_user_roles [EXTRACTED 1.00]
- **JSON-file persistence with versioned migrations** — readme_json_file_storage, readme_versioned_migrations, readme_layered_architecture [EXTRACTED 1.00]

## Communities (46 total, 1 thin omitted)

### Community 0 - "Student Routes & Excel Import"
Cohesion: 0.07
Nodes (97): exceljs, exceljs@^4.4.0, generateTempPassword(), hashPassword(), logActivity(), newId(), badRequest(), compareValues() (+89 more)

### Community 1 - "Timetable UI Components"
Cohesion: 0.08
Nodes (55): PERIODS, Props, SessionFormDialog(), pickStartPeriod(), Props, Row(), SessionInfoDialog(), Props (+47 more)

### Community 2 - "Client API & Resource Page"
Cohesion: 0.13
Nodes (26): api, PageHeader(), Props, Column, FieldDef, FilterDef, Option, Props (+18 more)

### Community 3 - "Server Auth & CRUD Router"
Cohesion: 0.10
Nodes (29): express, AuthedRequest, authenticate(), requirePasswordChanged(), requirePermission(), signToken(), toPublicUser(), createCrudRouter() (+21 more)

### Community 4 - "Client Dependencies"
Cohesion: 0.07
Nodes (33): dependencies, @emotion/react@^11.13.3, @emotion/styled@^11.13.0, lucide-react@^0.460.0, @mui/material@^6.1.6, react@^18.3.1, react-dom@^18.3.1, react-router-dom@^6.28.0 (+25 more)

### Community 5 - "GitHub Pages Deploy Workflow"
Cohesion: 0.06
Nodes (34): runs-on, steps, concurrency, cancel-in-progress, group, environment, needs, runs-on (+26 more)

### Community 6 - "Student Detail & Fetch Hooks"
Cohesion: 0.18
Nodes (25): EmptyState(), ErrorState(), formatDateTime(), useFetch(), useLookups(), AttendanceTab(), ClassHistoryTab(), GradesTab() (+17 more)

### Community 7 - "App Routing & Auth Guards"
Cohesion: 0.17
Nodes (20): App(), HomeRedirect(), useAuth(), Guard(), RequireAuth(), ROLE_HOME, AppLayout(), PORTAL_LABEL (+12 more)

### Community 8 - "Server Dependencies"
Cohesion: 0.08
Nodes (30): cors, jsonwebtoken, tsx, @types/cors, @types/express, @types/jsonwebtoken, @types/node, dependencies (+22 more)

### Community 9 - "Dashboard & Resource Routes"
Cohesion: 0.14
Nodes (24): can(), dashboardRouter, termRange(), classesCrud, required(), subjectsRouter, timetableScope(), toHomeClassItem() (+16 more)

### Community 10 - "DB Migrations & Seed Data"
Cohesion: 0.08
Nodes (26): meta, digits(), DISTRICTS, MAJOR_CODES, Migration, migrations, MOCK_STUDENT_PASSWORD, MOCK_TEACHER_PASSWORD (+18 more)

### Community 11 - "Classes Management Page"
Cohesion: 0.13
Nodes (25): MembersTarget, ClassesPage(), HOME_STATUS_TONE, HomeClassesTab(), SectionsTab(), STATUS_TONE, TabId, vnDate() (+17 more)

### Community 12 - "Teacher Form & Shared Types"
Cohesion: 0.14
Nodes (23): FieldProps, Props, DEFAULT_HIDDEN_TEACHER_COLUMNS, detailToInput(), TEACHER_STATUS_TONE, Gender, StudentAccountInfo, DEGREES (+15 more)

### Community 13 - "README Architecture Concepts"
Cohesion: 0.10
Nodes (22): client index.html SPA Shell, Inter Google Font, /src/main.tsx module entry, #root mount element, Adding a New Module (shared -> server -> client), @sm/client Package (React 18 + Vite + MUI 6), Per-user Data Scope (scope.ts), JSON File Storage (server/data/db.json) (+14 more)

### Community 14 - "Data Table & Local Storage"
Cohesion: 0.14
Nodes (17): ColumnVisibilityButton(), DataColumn, DataTable(), DataTableProps, SortState, useLocalStorage(), FILTER_KEYS, RowActions() (+9 more)

### Community 15 - "Shared Dialog Components"
Cohesion: 0.17
Nodes (12): ConfirmDialog(), Props, PersonChip(), ResetPasswordDialog(), BadgeTone, StatusBadge(), TONES, FILTER_KEYS (+4 more)

### Community 16 - "Generic Resource Page Logic"
Cohesion: 0.13
Nodes (15): ResourcePage(), close(), paramOf(), renderField(), save(), setFilter(), setQuery(), urlValueOf() (+7 more)

### Community 17 - "Attendance & Grades Pages"
Cohesion: 0.15
Nodes (15): isoToVn(), ATTENDANCE_LABELS, todayISO(), AttendancePage(), save(), Info(), STATUSES, GradesPage() (+7 more)

### Community 18 - "Student Shared Validation"
Cohesion: 0.12
Nodes (20): save(), save(), submit(), ClassHistoryAction, ClassHistoryEntry, ClassHistoryView, GENDER_LABELS, GUARDIAN_RELATIONSHIPS (+12 more)

### Community 19 - "Transcript Service"
Cohesion: 0.17
Nodes (18): sectionIdsOfStudent(), studentTranscript(), summarize(), toCourse(), ACADEMIC_RANKS, academicRank(), convertScore(), COURSE_RESULT_LABELS (+10 more)

### Community 20 - "Auth Context & Navigation"
Cohesion: 0.17
Nodes (15): AuthContext, AuthContextValue, AuthProvider(), AccountsPage(), ROLE_COLORS, TimetableView(), NavGroup, NavItem (+7 more)

### Community 21 - "Student Form UI"
Cohesion: 0.18
Nodes (15): FormItem(), FormSection(), Path, Props, DEFAULT_HIDDEN_COLUMNS, detailToInput(), STATUS_TONE, STATUS_OPTIONS (+7 more)

### Community 22 - "Root Workspace Config"
Cohesion: 0.12
Nodes (18): devDependencies, concurrently@^9.1.0, typescript@^5.6.3, typescript, name, overrides, rollup, private (+10 more)

### Community 23 - "Class Members Dialog"
Cohesion: 0.20
Nodes (12): useToast(), useDebounce(), AddStudentsDialog(), save(), ClassMembersDialog(), changed(), confirmRemove(), endpointOf() (+4 more)

### Community 24 - "JSON Database Core"
Cohesion: 0.18
Nodes (12): DATA_FILE, FIRST, fullName(), initDatabase(), isoDate(), LAST, MIDDLE, pick() (+4 more)

### Community 25 - "Service Errors & Class Members"
Cohesion: 0.25
Nodes (13): conflict(), notFound(), ServiceError, classStudents(), addMembers(), describe(), findSection(), idsOf() (+5 more)

### Community 26 - "List Page Filters & Export"
Cohesion: 0.16
Nodes (13): toQuery(), exportExcel(), RowActions(), TeachersPage(), clearFilters(), exportExcel(), filterSelect(), toggleStatus() (+5 more)

### Community 27 - "Timetable Session Service"
Cohesion: 0.31
Nodes (14): save(), classOf(), createSession(), datesOverlap(), deleteSession(), describeSession(), findStudentClash(), homeClassCodesOf() (+6 more)

### Community 28 - "Attendance Service"
Cohesion: 0.24
Nodes (14): assertAttendanceSession(), ATTENDANCE_STATUSES, saveAttendance(), sectionSummary(), periodsOn(), sessionsOf(), studentAttendanceReport(), vn() (+6 more)

### Community 29 - "Client TS Config"
Cohesion: 0.14
Nodes (13): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, resolveJsonModule (+5 more)

### Community 30 - "Password Field & Teacher Form"
Cohesion: 0.21
Nodes (10): generatePassword(), PasswordField(), Props, TeacherFormDialog(), date(), select(), text(), val() (+2 more)

### Community 31 - "Shared Domain Types"
Cohesion: 0.17
Nodes (12): AcademicYear, Activity, AdminDashboardStats, AttendanceRecord, AuthResponse, ClassMembersInput, Grade, GRADE_WEIGHTS_LABEL (+4 more)

### Community 32 - "Import Dialog & Toasts"
Cohesion: 0.18
Nodes (8): ImportDialog(), close(), reset(), ImportResult, Props, Severity, ToastContext, ToastProvider()

### Community 33 - "URL Filter Codecs"
Cohesion: 0.29
Nodes (11): homeClassFromParam(), ParamCodec, same(), subjectFromParam(), termFromParam(), termParam(), termToParam(), TermWithYear (+3 more)

### Community 34 - "Student Row Actions"
Cohesion: 0.27
Nodes (9): statusBadge(), StudentChip(), todayIso(), useStudentActions(), run(), submit(), submitClass(), submitDelete() (+1 more)

### Community 35 - "Server TS Config"
Cohesion: 0.18
Nodes (10): compilerOptions, esModuleInterop, module, moduleResolution, noEmit, skipLibCheck, strict, target (+2 more)

### Community 36 - "Client HTTP Layer"
Cohesion: 0.38
Nodes (8): ApiError, authHeader(), download(), handleError(), request(), tokenStore, upload(), FieldErrors

### Community 37 - "README Module Catalog"
Cohesion: 0.28
Nodes (8): Module 4.8: Attendance, Module 4.5: Course Classes & Home Classes, Module 4.9: Grades & Transcript, Module 4.10: Notifications, Module 4.3: Student Management, Module 4.6: Subjects, Module 4.4: Teacher Management, Module 4.7: Timetable

### Community 38 - "Shared Package Config"
Cohesion: 0.22
Nodes (8): main, name, private, scripts, typecheck, type, types, version

### Community 39 - "Shared TS Config"
Cohesion: 0.22
Nodes (8): compilerOptions, module, moduleResolution, noEmit, skipLibCheck, strict, target, include

### Community 40 - "Student Form Dialog"
Cohesion: 0.36
Nodes (6): StudentFormDialog(), date(), select(), text(), val(), emptyStudentInput()

### Community 41 - "My Grades Page"
Cohesion: 0.54
Nodes (7): CourseRow(), fmt(), head, letterColor(), MyGradesPage(), SummaryBlock(), TermCard()

### Community 42 - "User Avatar"
Cohesion: 0.47
Nodes (5): colorOf(), initials(), PALETTE, Props, UserAvatar()

### Community 43 - "Avatar Upload"
Cohesion: 0.50
Nodes (4): ACCEPT, AvatarUpload(), pick(), resizeImage()

### Community 44 - "Graphify Tooling Docs"
Cohesion: 0.50
Nodes (3): graphify Skill (/graphify trigger), graphify Knowledge Graph (graphify-out/), graphify update . (post-edit AST refresh)

## Knowledge Gaps
- **14 isolated node(s):** `graphify Skill (/graphify trigger)`, `graphify update . (post-edit AST refresh)`, `ServiceError + handle() ({message, fieldErrors})`, `Activity Log (logActivity)`, `Readable URL Filters (urlFilters.ts)` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 254 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@mui/material` connect `Client API & Resource Page` to `Import Dialog & Toasts`, `Timetable UI Components`, `Client Dependencies`, `Student Detail & Fetch Hooks`, `App Routing & Auth Guards`, `My Grades Page`, `User Avatar`, `Avatar Upload`, `Classes Management Page`, `Teacher Form & Shared Types`, `Data Table & Local Storage`, `Shared Dialog Components`, `Generic Resource Page Logic`, `Attendance & Grades Pages`, `Auth Context & Navigation`, `Student Form UI`, `Class Members Dialog`, `Password Field & Teacher Form`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `graphify Skill (/graphify trigger)`, `graphify update . (post-edit AST refresh)`, `ServiceError + handle() ({message, fieldErrors})` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Student Routes & Excel Import` be split into smaller, more focused modules?**
  _Cohesion score 0.06505421184320268 - nodes in this community are weakly interconnected._
- **Why does `express` connect `Server Auth & CRUD Router` to `Server Dependencies`, `Service Errors & Class Members`, `Dashboard & Resource Routes`, `Student Routes & Excel Import`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `Timetable UI Components` be split into smaller, more focused modules?**
  _Cohesion score 0.0792838874680307 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Client API & Resource Page` to `Import Dialog & Toasts`, `Timetable UI Components`, `Client Dependencies`, `Student Detail & Fetch Hooks`, `App Routing & Auth Guards`, `My Grades Page`, `Avatar Upload`, `Classes Management Page`, `Teacher Form & Shared Types`, `Data Table & Local Storage`, `Shared Dialog Components`, `Attendance & Grades Pages`, `Auth Context & Navigation`, `Student Form UI`, `Class Members Dialog`, `Password Field & Teacher Form`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `Client API & Resource Page` be split into smaller, more focused modules?**
  _Cohesion score 0.12550607287449392 - nodes in this community are weakly interconnected._