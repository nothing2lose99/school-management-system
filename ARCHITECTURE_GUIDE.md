# ARCHITECTURE GUIDE — School Management System

> Tài liệu phân tích kiến trúc **dựa trên source code thực tế** của repo (nhánh `dung-update`, 2026-12-01).
> Mục tiêu: giúp developer mới hiểu dự án được tổ chức thế nào, các thành phần giao tiếp ra sao và dữ liệu chạy qua những hàm nào.

## 0. Cách đọc tài liệu này

| Ký hiệu | Ý nghĩa |
|---|---|
| ✅ **Đã xác minh** | Đã đọc trực tiếp source code, có dẫn file + dòng. |
| 💡 **Nhận định** | Đánh giá / suy luận của người phân tích, chưa được kiểm chứng bằng chạy thử. |

**Phạm vi đã đọc:**
- Đọc **toàn bộ**: mọi file trong `server/src/` (trừ thân các migration trong `migrations.ts` và chi tiết `teacherService.ts` / `teacherExcel.ts` — chỉ đọc khung hàm), `shared/src/permissions.ts`, `shared/src/index.ts`, phần validation của `shared/src/students.ts`, và các file lõi client: `main.tsx`, `App.tsx`, `routes.tsx`, `api.ts`, `hooks.ts`, `lookups.ts`, `auth/*`, `pages/admin/SubjectsPage.tsx`.
- Đọc **một phần**: `ResourcePage.tsx`, `StudentsPage.tsx`, `StudentFormDialog.tsx`, các `shared/src/*.ts` khác (danh sách export).
- Các trang UI lớn khác (Timetable, ClassMembersDialog, các Detail page…) chỉ được **định vị lời gọi API** bằng tìm kiếm, chưa đọc toàn bộ phần render.
- Knowledge graph `graphify-out/graph.json` (1.000 node, 3.266 cạnh) được dùng để định hướng; mọi kết luận trong tài liệu đều đã được đối chiếu lại với source.

---

## 1. Cấu trúc dự án

### 1.1. Tổng quan

✅ Dự án là **npm workspaces monorepo** gồm 3 package ([package.json](package.json)):

| Package | Thư mục | Công nghệ | Vai trò |
|---|---|---|---|
| `@sm/shared` | [shared/](shared/) | TypeScript thuần | Kiểu dữ liệu, hằng số, phân quyền, hàm validate & tính toán **dùng chung** cho client và server |
| `@sm/server` | [server/](server/) | Express 4, jsonwebtoken, exceljs, chạy bằng `tsx` | REST API, business logic, lưu trữ dữ liệu |
| `@sm/client` | [client/](client/) | React 18, Vite 5, MUI 6, react-router 6, lucide-react | Giao diện SPA |

✅ `@sm/shared` **không build**: [shared/package.json](shared/package.json) trỏ `main`/`types` thẳng tới `src/index.ts`, nên cả Vite (client) và `tsx` (server) import trực tiếp mã TypeScript.

✅ Lệnh chính ([package.json](package.json)): `npm run dev` chạy song song server (port 4000) + client (port 5173); Vite proxy `/api` → `http://localhost:4000` ([client/vite.config.ts](client/vite.config.ts)).

### 1.2. Cây thư mục và chức năng

```text
school-management-system/
├── package.json                 # workspaces + scripts dev/build/typecheck/db:reset
├── README.md                    # tài liệu nghiệp vụ & module
├── .github/workflows/
│   └── deploy-pages.yml         # build client → GitHub Pages (server deploy riêng, vd. Render)
│
├── shared/src/                  # ===== HỢP ĐỒNG CHUNG client ⇄ server =====
│   ├── index.ts                 # re-export tất cả
│   ├── permissions.ts           # ROLES, PERMISSIONS, ROLE_PERMISSIONS, hasPermission/hasAnyPermission
│   ├── types.ts                 # User, ClassRoom, Subject, AcademicYear, Grade, Notification… + validateSubject, classStatus
│   ├── students.ts              # Student, StudentInput, StudentQuery, validateStudentInput, validatePassword
│   ├── teachers.ts              # Teacher, TeacherInput, validateTeacherInput
│   ├── homeClasses.ts           # HomeClass (lớp học chung), validateHomeClass, homeClassAddBlockedReason
│   ├── timetable.ts             # TimetableEntry, tiết học, sessionsOverlap, sessionsOnDate, validateTimetableInput
│   ├── attendance.ts            # ngưỡng vắng (15% / 20%), absenceLevel, kiểu báo cáo chuyên cần
│   └── transcript.ts            # weightedAverage, thang điểm chữ, GPA, xếp loại
│
├── server/src/                  # ===== BACKEND =====
│   ├── index.ts                 # bootstrap: init DB, middleware, auth endpoints, mount routers
│   ├── db.ts                    # "database" trong bộ nhớ + lưu file JSON, hash mật khẩu, logActivity, seed
│   ├── migrations.ts            # migration dữ liệu có version (v2 → v17)
│   ├── auth.ts                  # JWT, middleware authenticate / requirePermission
│   ├── errors.ts                # ServiceError + wrapper handle()
│   ├── crud.ts                  # factory createCrudRouter (CRUD chung theo cấu hình)
│   ├── scope.ts                 # phạm vi dữ liệu theo user (GV dạy lớp nào, SV học lớp nào, năm/kỳ hiện tại)
│   ├── routes/                  # tầng HTTP (đóng vai trò controller)
│   │   ├── students.ts  teachers.ts      # route mỏng → service
│   │   ├── resources.ts                  # classes, home-classes, subjects, academic-years, timetable
│   │   ├── learning.ts                   # attendance, grades
│   │   ├── accounts.ts  notifications.ts  dashboard.ts   # logic viết thẳng trong route
│   └── services/                # business logic
│       ├── studentService.ts  teacherService.ts
│       ├── timetableService.ts  attendanceService.ts  gradeService.ts
│       ├── classMemberService.ts  transcriptService.ts
│       ├── studentExcel.ts  teacherExcel.ts  excelUtils.ts
│       └── common.ts            # helper: todayIso, fold (bỏ dấu), paginate…
│
└── client/src/                  # ===== FRONTEND =====
    ├── main.tsx                 # mount React: Theme → Router → AuthProvider → ToastProvider → App
    ├── App.tsx                  # sinh <Route> từ NAVIGATION theo role
    ├── routes.tsx               # NAVIGATION: cấu hình menu + route + quyền cho từng role
    ├── api.ts                   # HTTP client duy nhất (fetch + token + xử lý lỗi)
    ├── hooks.ts                 # useFetch, useDebounce, useLocalStorage
    ├── lookups.ts               # useLookups: tải dữ liệu tra cứu (lớp, môn, GV, năm học)
    ├── urlFilters.ts            # mã hóa bộ lọc lên URL
    ├── constants.ts  theme.ts
    ├── auth/                    # AuthContext (user, login, can) + guards (RequireAuth, Guard)
    ├── layout/                  # AppLayout, Sidebar (đọc NAVIGATION)
    ├── components/              # component dùng chung: DataTable, ResourcePage, ImportDialog, Toast…
    │   ├── form/  timetable/
    └── pages/
        ├── admin/               # students/, teachers/, classes/, ClassesPage, SubjectsPage, TimetableManagePage, AccountsPage, AdminDashboard
        ├── teacher/  student/   # dashboard & trang riêng theo role
        ├── shared/              # AttendancePage, GradesPage, TimetableView, NotificationsPage (dùng chung nhiều role)
        └── common/              # Login, ChangePassword, 403, 404
```

### 1.3. Các file quan trọng nhất

| File | Trách nhiệm (✅ đã xác minh) |
|---|---|
| [server/src/index.ts](server/src/index.ts) | Gọi `initDatabase(runMigrations)` (L15); cấu hình CORS, `express.json({limit:'5mb'})`; middleware tự lưu sau mỗi request ghi thành công (L28-35); endpoint `/api/auth/login`, `/api/auth/me`, `/api/auth/change-password`; gắn `authenticate + requirePasswordChanged` cho toàn bộ `/api/*` còn lại (L76-77); mount 11 router (L79-100); 404 JSON (L104); lưu DB khi nhận SIGINT/SIGTERM (L112). |
| [server/src/db.ts](server/src/db.ts) | Object `db` gồm 13 mảng (users, students, classHistory, teachers, classes, homeClasses, subjects, academicYears, timetable, attendance, grades, notifications, activities) (L66). Lưu file `server/data/db.json` bằng ghi file tạm rồi rename (L98). Debounce lưu 200ms (L106). Hash mật khẩu scrypt + hỗ trợ sha256 cũ (L37-54). `logActivity` (L146). Seed dữ liệu mẫu schema v1 (L167). |
| [server/src/migrations.ts](server/src/migrations.ts) | 16 migration (version 2 → 17) biến dữ liệu seed v1 thành mô hình hiện tại. `runMigrations()` (L668) chạy các migration có `version > meta.schemaVersion`. |
| [server/src/auth.ts](server/src/auth.ts) | `signToken` (JWT 8h), `authenticate`, `requirePasswordChanged`, `requirePermission(...perms)`, `can(req, ...)`, `toPublicUser` (bỏ `passwordHash`). |
| [server/src/errors.ts](server/src/errors.ts) | `ServiceError(status, message, fieldErrors)`; `badRequest/notFound/conflict`; `handle(fn)` chuyển lỗi thành JSON `{message, fieldErrors}` hoặc 500. |
| [server/src/crud.ts](server/src/crud.ts) | `createCrudRouter(opts)` sinh 5 route GET/GET:id/POST/PUT/DELETE từ cấu hình `validate / transform / scope / beforeDelete / describe`. |
| [server/src/scope.ts](server/src/scope.ts) | Trả lời câu hỏi "user này được thấy dữ liệu nào": `currentTeacherId`, `currentStudent`, `teacherClassIds`, `sectionIdsOfStudent`, `classStudents`, `currentYear/currentTerm` (tính theo ngày hôm nay). |
| [shared/src/permissions.ts](shared/src/permissions.ts) | **Nguồn duy nhất** về role & quyền, dùng bởi cả server (route guard) và client (sidebar, route guard). |
| [client/src/api.ts](client/src/api.ts) | Mọi request HTTP đi qua đây: gắn `Authorization: Bearer`, parse lỗi thành `ApiError`, xử lý 401 & `PASSWORD_CHANGE_REQUIRED`, tải/gửi file. |
| [client/src/routes.tsx](client/src/routes.tsx) | `NAVIGATION: Record<Role, NavGroup[]>` — một cấu hình dùng cho **cả Sidebar và Router**. |

### 1.4. Phân loại tầng kiến trúc

Dự án **không có tầng "Controller" tách riêng**: file trong `server/src/routes/` vừa định nghĩa đường dẫn vừa làm nhiệm vụ controller (đọc `req`, gọi service, trả `res`).

| Tầng | Vị trí | Ghi chú |
|---|---|---|
| **Frontend – View** | `client/src/pages/**`, `client/src/components/**`, `client/src/layout/**` | React + MUI |
| **Frontend – State/Data** | `client/src/hooks.ts` (`useFetch`), `client/src/lookups.ts`, `client/src/auth/AuthContext.tsx` | Không dùng Redux/React Query; state cục bộ theo component |
| **Frontend – API client** | `client/src/api.ts` | Một module duy nhất gọi `fetch` |
| **Routing (client)** | `client/src/routes.tsx`, `client/src/App.tsx`, `client/src/auth/guards.tsx` | Route sinh từ cấu hình |
| **API entry / Middleware** | `server/src/index.ts`, `server/src/auth.ts` | CORS, JSON body, auth, auto-save |
| **Routes (≈ Controller)** | `server/src/routes/*.ts`, `server/src/crud.ts` | 3 kiểu viết khác nhau (xem 1.5) |
| **Service (Business logic)** | `server/src/services/*.ts`, `server/src/scope.ts` | Ném `ServiceError` khi vi phạm nghiệp vụ |
| **Data access / "Database"** | `server/src/db.ts`, `server/src/migrations.ts` | Mảng trong RAM + file JSON; **không có ORM/repository** |
| **Shared (Domain contract)** | `shared/src/*.ts` | Kiểu, hằng số, phân quyền, validate format, công thức điểm |

```mermaid
flowchart TB
    subgraph CLIENT["client (React SPA)"]
        PAGES["pages / components"]
        HOOKS["hooks.ts useFetch<br/>lookups.ts useLookups<br/>AuthContext"]
        API["api.ts<br/>request / download / upload"]
        PAGES --> HOOKS --> API
        PAGES --> API
    end

    subgraph SERVER["server (Express)"]
        IDX["index.ts<br/>cors · json · auto-save · authenticate · requirePasswordChanged"]
        ROUTES["routes/*.ts + crud.ts<br/>requirePermission · handle()"]
        SVC["services/*.ts<br/>scope.ts"]
        DB["db.ts<br/>in-memory arrays"]
        FILE[("server/data/db.json")]
        IDX --> ROUTES --> SVC --> DB
        ROUTES -. "accounts, notifications,<br/>dashboard, GET attendance/grades" .-> DB
        DB -- "saveDatabaseNow" --> FILE
        FILE -- "initDatabase" --> DB
    end

    SHARED["@sm/shared<br/>types · permissions · validate · transcript/timetable helpers"]

    API -- "HTTP JSON /api/*<br/>Bearer JWT" --> IDX
    SHARED -.-> PAGES
    SHARED -.-> HOOKS
    SHARED -.-> ROUTES
    SHARED -.-> SVC
    SHARED -.-> DB
```

### 1.5. Ba kiểu viết route đang cùng tồn tại (✅)

| Kiểu | Router | Đặc điểm |
|---|---|---|
| **A. CRUD factory** | `classesRouter`, `homeClassesRouter`, `subjectsRouter` ([routes/resources.ts](server/src/routes/resources.ts) L44, L161, L224) | Gọi `createCrudRouter` với `validate`/`transform`/`beforeDelete` viết inline. Lỗi trả `{message}` (không có `fieldErrors`). |
| **B. Route mỏng → Service** | `studentsRouter`, `teachersRouter`, `timetableRouter` (POST/PUT/DELETE), `/attendance/bulk`, `/grades/bulk`, `/grades/transcript`, `/attendance/report`, `/classes/:id/members`, `/home-classes/:id/members` | Route chỉ gọi `svc.xxx(req.body, actor)` trong `handle()`. Business logic + validation nằm ở service. Đây là kiểu "chuẩn" mà comment trong [studentService.ts](server/src/services/studentService.ts) L25-28 mô tả. |
| **C. Logic trong route** | `accountsRouter`, `notificationsRouter`, `dashboardRouter`, `GET /attendance`, `GET /grades`, `GET /timetable/view`, `/api/auth/*` trong `index.ts` | Đọc/ghi `db` trực tiếp ngay trong handler. |

---

## 2. Luồng dữ liệu (Data Flow)

### 2.1. Khởi động server (✅)

```mermaid
sequenceDiagram
    participant N as node (tsx)
    participant I as index.ts
    participant D as db.ts
    participant M as migrations.ts
    participant F as server/data/db.json
    N->>I: import & chạy
    I->>D: initDatabase(runMigrations)
    alt file tồn tại & parse được
        D->>F: readFileSync
        D->>D: gán từng mảng db[key], meta.schemaVersion = _meta.schemaVersion ?? 1
    else không có file / file lỗi
        D->>D: seedDatabase() (schema v1, PRNG seed=42)
    end
    D->>M: runMigrations()
    M->>M: chạy m.up() cho mọi version > schemaVersion
    M-->>D: số migration đã chạy
    D->>F: saveDatabaseNow() nếu vừa seed hoặc có migration
    I->>I: app.listen(PORT=4000)
```

Nguồn: [db.ts:122-144](server/src/db.ts#L122-L144), [migrations.ts:668-678](server/src/migrations.ts#L668-L678).

### 2.2. Luồng một request ghi — ví dụ "Thêm sinh viên" (✅ end-to-end)

```mermaid
sequenceDiagram
    autonumber
    actor U as Admin
    participant FD as StudentFormDialog.save()
    participant SH as shared.validateStudentInput
    participant A as api.ts request()
    participant IX as index.ts middleware
    participant AU as auth.ts
    participant R as routes/students.ts
    participant H as errors.handle()
    participant S as studentService.createStudent
    participant DB as db (RAM)
    participant F as db.json

    U->>FD: bấm "Lưu"
    FD->>SH: validateStudentInput(form, 'create')
    alt có lỗi format
        SH-->>FD: FieldErrors → hiển thị dưới từng ô, DỪNG
    end
    FD->>A: api.post('/students', form)
    A->>IX: POST /api/students (JSON + Bearer token)
    IX->>IX: express.json() parse body, đăng ký res.on('finish')
    IX->>AU: authenticate → verify JWT, tìm user active
    IX->>AU: requirePasswordChanged
    IX->>R: studentsRouter
    R->>AU: requirePermission(STUDENTS_MANAGE)
    R->>H: handle(...)
    H->>S: createStudent(req.body, actor)
    S->>S: normalizeInput → nextStudentCode (nếu trống)
    S->>SH: assertValid → validateStudentInput + kiểm tra năm học/lớp/avatar
    S->>S: assertUnique (mã SV, username, email)
    alt vi phạm
        S-->>H: throw ServiceError 400/409 + fieldErrors
        H-->>A: res.status(4xx).json({message, fieldErrors})
        A-->>FD: throw ApiError → setErrors(fieldErrors)
    end
    S->>DB: users.push(user{role:'student', mustChangePassword:true})
    S->>DB: students.push(student)
    S->>DB: moveClass() → classHistory.push (nếu có classId)
    S->>DB: logActivity() → activities.unshift (giữ 200 bản ghi)
    S-->>H: getDetail(id) → StudentDetail
    H-->>A: 201 JSON
    IX->>F: res 'finish' & status<400 → scheduleSave() (debounce 200ms) → ghi tmp + rename
    A-->>FD: StudentDetail → toast + onSaved()
```

Trả lời từng câu hỏi cho luồng này:

| Câu hỏi | Trả lời (✅) |
|---|---|
| **Frontend gọi API ở đâu?** | Component gọi `api.get/post/put/delete` từ [client/src/api.ts](client/src/api.ts) (L79-86), hoặc đọc qua `useFetch(url)` ([hooks.ts:5](client/src/hooks.ts#L5)). Ví dụ: [StudentFormDialog.tsx:120](client/src/pages/admin/students/StudentFormDialog.tsx#L120) (`save`), [StudentsPage.tsx:176](client/src/pages/admin/students/StudentsPage.tsx#L176) (danh sách). URL gốc = `VITE_API_URL + '/api'` (L6); local để trống, dùng Vite proxy. |
| **API nhận request ở file nào?** | [server/src/index.ts](server/src/index.ts) nhận mọi request, sau đó chuyển tới router theo prefix (L79-100). Router cụ thể: [routes/students.ts:54](server/src/routes/students.ts#L54). |
| **Validate ở đâu?** | **3 lớp**: (1) client — `validateStudentInput` từ shared trước khi gửi; (2) server format — **cùng hàm** `validateStudentInput` trong `assertValid` ([studentService.ts:180](server/src/services/studentService.ts#L180)); (3) server ràng buộc dữ liệu — tồn tại năm học/lớp, lớp chưa kết thúc khóa (`homeClassAddBlockedReason`), unique (`assertUnique` L204). Quyền truy cập được kiểm tra ở middleware `requirePermission`. |
| **Business logic ở đâu?** | `server/src/services/*` (kiểu B). Riêng các module kiểu A/C, logic nằm trong `routes/resources.ts` (cấu hình CRUD), `routes/accounts.ts`, `routes/notifications.ts`, `routes/dashboard.ts`. |
| **Lưu/truy vấn DB thế nào?** | Không có câu truy vấn: service thao tác trực tiếp trên mảng JS (`db.students.find/filter/push/splice`, `Object.assign`). Việc ghi xuống đĩa là **tự động và không đồng bộ** với request: middleware trong `index.ts` gọi `scheduleSave()` khi response non-GET kết thúc với status < 400. `saveDatabaseNow()` ghi **toàn bộ** object `db` ra JSON. |
| **Response trả về thế nào?** | Service trả object (thường là DTO "view" đã ghép tên, vd. `getDetail` → `StudentDetail`); route `res.json(...)`. Lỗi nghiệp vụ → `handle()` → `{message, fieldErrors}`. `api.ts` → `request()` parse JSON, 204 trả `undefined`, lỗi → `handleError()` ném `ApiError(status, message, fieldErrors, code)`. |

### 2.3. Luồng đọc danh sách có lọc/phân trang — Sinh viên (✅)

```mermaid
flowchart LR
    URL["URL ?q=&status=&classId=&sort=&page="] --> SP["StudentsPage<br/>toQuery({...})"]
    SP --> UF["useFetch('/students?…')"]
    UF --> AG["api.get"]
    AG --> RT["GET /api/students<br/>routes/students.ts L24"]
    RT --> LS["svc.listStudents(query)"]
    LS --> QS["queryStudents(q)<br/>lọc deletedAt · fold() tìm không dấu · status/gender/year/class/ngày · sort"]
    QS --> TL["toListItem(s)<br/>ghép className, academicYearName, username, accountActive"]
    LS --> PG["cắt trang → Paginated<StudentListItem>"]
    PG --> UF
```

- Bộ lọc được lưu trên URL (`useSearchParams`) nên có thể chia sẻ link.
- **Export Excel** dùng lại `queryStudents` (không phân trang): [routes/students.ts:29-36](server/src/routes/students.ts#L29-L36) → `exportStudentsXlsx` → `sendXlsx` → client `api.download()` đọc header `Content-Disposition` (server đã `exposedHeaders` trong CORS).
- Với các trang kiểu A (`ResourcePage`, vd. [SubjectsPage.tsx](client/src/pages/admin/SubjectsPage.tsx)), server trả **toàn bộ** danh sách; lọc/tìm/phân trang làm **ở client** ([ResourcePage.tsx:141-146](client/src/components/ResourcePage.tsx#L141-L146)).

### 2.4. Luồng xác thực (✅)

```mermaid
sequenceDiagram
    participant L as LoginPage
    participant AC as AuthContext
    participant A as api.ts
    participant S as index.ts
    L->>AC: login(username, password)
    AC->>A: POST /auth/login
    A->>S: tìm user theo username HOẶC email (không phân biệt hoa thường)
    S->>S: verifyPassword (scrypt / sha256 cũ) · chặn nếu !active · nâng cấp hash cũ · lastLoginAt
    S-->>A: { token (JWT sub,role, 8h), user (không passwordHash) }
    A-->>AC: tokenStore.set(token) → localStorage 'sm_token', setUser
    Note over AC: F5 trang: AuthProvider gọi GET /auth/me để khôi phục user
    Note over A,S: Mỗi request sau: Authorization: Bearer token
    S-->>A: 401 → handleError xóa token, chuyển /login
    S-->>A: 403 code=PASSWORD_CHANGE_REQUIRED → phát event 'sm:password-change-required'
    A-->>AC: AuthContext bật user.mustChangePassword → RequireAuth hiển thị ChangePasswordPage(forced)
```

Phân quyền chạy ở **2 phía** với cùng một nguồn `ROLE_PERMISSIONS`:
- Server: `requirePermission(...)` ([auth.ts:40](server/src/auth.ts#L40)) và `can(req, ...)` (L49) → `hasAnyPermission`.
- Client: `useAuth().can(...)` ([AuthContext.tsx:51](client/src/auth/AuthContext.tsx#L51)), `<Guard perms>` ([guards.tsx:31](client/src/auth/guards.tsx#L31)), `NAVIGATION[role]` quyết định menu & route.

Ngoài quyền theo role, server còn giới hạn **phạm vi dữ liệu** theo user qua `scope.ts`, ví dụ giáo viên chỉ điểm danh lớp mình dạy: [routes/learning.ts:57-67](server/src/routes/learning.ts#L57-L67) dùng `teacherClassIds(tid)`.

### 2.5. Luồng ví dụ thứ hai — Giáo viên lưu điểm danh (✅)

```mermaid
flowchart TB
    AP["AttendancePage.save()<br/>client/src/pages/shared/AttendancePage.tsx L106"] -->|"POST /attendance/bulk {classId, date, records[]}"| RL["routes/learning.ts L57<br/>requirePermission(ATTENDANCE_MANAGE, ATTENDANCE_TAKE)<br/>GV: teacherClassIds(tid).has(classId)?"]
    RL --> SA["attendanceService.saveAttendance()"]
    SA --> AS["assertAttendanceSession(classId, date)<br/>lớp tồn tại · ngày hợp lệ · không ở tương lai<br/>trong thời gian học · có buổi học đúng thứ (sessionsOnDate)"]
    SA --> CS["classStudents(cls.id) — scope.ts<br/>chỉ SV đang học"]
    SA --> CL["map records → kiểm tra TẤT CẢ trước khi ghi"]
    CL --> UP["upsert db.attendance theo (studentId, classId, date)"]
    UP --> LA["logActivity('điểm danh', ...)"]
    LA --> RES["{ saved: n }"]
```

### 2.6. Luồng lỗi (✅)

| Nguồn lỗi | Phía server | JSON trả về | Phía client |
|---|---|---|---|
| Vi phạm nghiệp vụ trong service | `throw badRequest/notFound/conflict` → `handle()` | `{message, fieldErrors?}` 400/404/409 | `ApiError.fieldErrors` gắn vào từng ô form (vd. `StudentFormDialog`) |
| Validate trong `createCrudRouter` | `fail(res, 400/404/409, msg)` | `{message}` | `ResourcePage` hiện `formError` |
| Lỗi không lường trước | `handle()` log `console.error` | 500 `{message:'Lỗi hệ thống…'}` | toast lỗi |
| Route **không** bọc `handle()` (kiểu C) | Express mặc định | 500 HTML (💡 không theo format JSON) | `res.json()` lỗi → message mặc định "Đã có lỗi xảy ra" |

---

## 3. Phân tích Function

Quy ước cột **Side effect**: `DB` = sửa mảng trong `db`; `LOG` = ghi `db.activities`; `IO` = ghi file / network / trình duyệt; `—` = hàm thuần (pure).

### 3.1. Server core

| Function | File:dòng | Input → Output | Side effect | Ghi chú |
|---|---|---|---|---|
| `initDatabase(runMigrations)` | [db.ts:122](server/src/db.ts#L122) | hàm migration → `void` | DB, IO | Nạp file hoặc seed, rồi chạy migration |
| `saveDatabaseNow()` | [db.ts:98](server/src/db.ts#L98) | — → `void` | IO | Ghi `{_meta, ...db}` ra `.tmp` rồi `rename` (tránh hỏng file) |
| `scheduleSave()` | [db.ts:106](server/src/db.ts#L106) | — → `void` | IO (trễ 200ms) | Gộp nhiều lần ghi liên tiếp |
| `logActivity(actor, action, target)` | [db.ts:146](server/src/db.ts#L146) | 3 string → `void` | DB | `unshift`, cắt còn 200 bản ghi. **Được gọi từ 13 file** |
| `hashPassword / verifyPassword` | [db.ts:37-52](server/src/db.ts#L37-L52) | string → string/boolean | — | scrypt + salt, `timingSafeEqual` |
| `generateTempPassword(len)` | [db.ts:57](server/src/db.ts#L57) | number → string | — (random) | Đảm bảo có chữ + số |
| `runMigrations()` | [migrations.ts:668](server/src/migrations.ts#L668) | — → số migration | DB, LOG | |
| `signToken(user)` | [auth.ts:12](server/src/auth.ts#L12) | UserRecord → JWT | — | payload `{sub, role}`, 8h |
| `authenticate` | [auth.ts:16](server/src/auth.ts#L16) | middleware | gán `req.user` | 401 nếu thiếu/sai token hoặc user bị khóa |
| `requirePasswordChanged` | [auth.ts:32](server/src/auth.ts#L32) | middleware | — | 403 `PASSWORD_CHANGE_REQUIRED` |
| `requirePermission(...perms)` | [auth.ts:40](server/src/auth.ts#L40) | perms → middleware | — | Logic **OR** (có 1 trong các quyền là đủ) |
| `handle(fn)` | [errors.ts:20](server/src/errors.ts#L20) | handler → RequestHandler | ghi response | Chuẩn hóa lỗi |
| `createCrudRouter(opts)` | [crud.ts:24](server/src/crud.ts#L24) | CrudOptions → Router | DB, LOG (POST/PUT/DELETE) | `validate` trả **string**, không phải `FieldErrors` |
| `teacherClassIds(teacherId)` | [scope.ts:54](server/src/scope.ts#L54) | id → `Set<classId>` | — | Lớp GV đứng lớp **hoặc** có buổi dạy trong TKB |
| `sectionIdsOfStudent(studentId)` | [scope.ts:44](server/src/scope.ts#L44) | id → `Set<classId>` | — | Lớp học phần có SV trong `studentIds` |
| `classStudents(sectionId)` | [scope.ts:31](server/src/scope.ts#L31) | id → `Student[]` | — | SV chưa xóa & `status==='studying'` |
| `currentYear() / currentTerm()` | [scope.ts:80-88](server/src/scope.ts#L80-L88) | — → năm/kỳ | — | Theo ngày hôm nay (đang diễn ra → sắp tới → vừa kết thúc) |
| `paginate(rows, page, size)` | [common.ts:27](server/src/services/common.ts#L27) | → `{items,total,page,pageSize}` | — | pageSize 1..100 |
| `fold(s)` | [common.ts:12](server/src/services/common.ts#L12) | string → string | — | Bỏ dấu tiếng Việt để tìm kiếm |

### 3.2. Services (business logic)

**studentService.ts** ([file](server/src/services/studentService.ts))

| Function | Dòng | Input → Output | Side effect | Nghiệp vụ chính |
|---|---|---|---|---|
| `queryStudents(q)` | L58 | `StudentQuery` → `StudentListItem[]` | — | Lọc + sắp xếp, dùng cho list & export |
| `listStudents(q)` | L91 | → `Paginated<StudentListItem>` | — | Phân trang (tự viết lại, không dùng `paginate`) |
| `getStats()` | L99 | → `StudentStats` | — | Đếm theo trạng thái, SV chưa phân lớp |
| `getDetail(id)` | L112 | → `StudentDetail` | — | Kèm thông tin tài khoản |
| `nextStudentCode()` | L145 | → `"SV0123"` | — | Max số thứ tự + 1 (**tính cả hồ sơ đã xóa mềm**) |
| `normalizeInput(raw)` (private) | L154 | → `StudentInput` | — | trim, upper code, lower email, chuẩn hóa SĐT |
| `assertValid(input, mode, currentClassId)` (private) | L180 | → throw 400 | — | Format (shared) + avatar ≤ ~2MB base64 + năm học/lớp tồn tại + lớp còn nhận SV |
| `assertUnique(...)` (private) | L204 | → throw 409 | — | Mã SV, username, email không trùng |
| `moveClass(s, target, date, note, actor)` (private) | L222 | → `'assign'/'transfer'/'unassign'` | DB | Đóng bản ghi lịch sử đang mở, thêm bản ghi mới, đổi `s.classId` |
| `createStudent(raw, actor)` | L250 | → `StudentDetail` | DB, LOG | Tạo **User + Student** cùng lúc, `mustChangePassword: true` |
| `updateStudent(id, raw, actor)` | L299 | → `StudentDetail & {tempPassword?}` | DB, LOG | Đổi lớp có ghi lịch sử; nếu chưa có tài khoản → tạo mới với mật khẩu tạm |
| `changeClass(id, body, actor)` | L355 | → `StudentDetail` | DB, LOG | Phân lớp / chuyển lớp / rút khỏi lớp |
| `addHomeClassMembers / removeHomeClassMembers` | L408 / L430 | → `{added, transferred}` / `{removed}` | DB, LOG | Kiểm tra toàn bộ trước khi ghi |
| `changeStatus / resetPassword / setAccountActive` | L444 / L458 / L469 | | DB, LOG | `resetPassword` trả mật khẩu tạm **một lần** |
| `softDelete(id, actor)` | L486 | → `void` | DB, LOG | Đặt `deletedAt`, khóa tài khoản, gỡ khỏi mọi lớp học phần; giữ điểm/điểm danh |
| `bulkAction(body, actor)` | L496 | → `{affected}` | DB, LOG | Xóa mềm / đổi trạng thái hàng loạt (bỏ qua SV không tìm thấy) |

**teacherService.ts** ([file](server/src/services/teacherService.ts)) — cấu trúc song song với studentService (chỉ đọc khung hàm): `queryTeachers` L61, `listTeachers` L92 (dùng `paginate`), `teacherOptions` L95, `getDetail` L102, `getClassLoads` L122, `createTeacher` L228, `updateTeacher` L277, `setHomeroom` L332 (phân công đứng lớp, kiểm tra GV đang công tác + dạy đúng môn), `changeStatus` L359 (chặn nghỉ việc nếu còn lớp — `deleteBlocker` L214), `softDelete` L397, `bulkAction` L408 (trả thêm danh sách `skipped`).

**timetableService.ts** ([file](server/src/services/timetableService.ts))

| Function | Dòng | Input → Output | Side effect | Nghiệp vụ |
|---|---|---|---|---|
| `toView(t)` | L21 | `TimetableEntry` → `TimetableViewEntry` | — | Ghép tên lớp, môn, GV, mã lớp học chung |
| `normalize(input, existing)` (private) | L49 | → `TimetableInput` | — | Môn mặc định theo lớp học phần |
| `validate(input, existing)` (private) | L63 | → lớp | — | Format (shared) · lớp có học kỳ · môn khớp lớp · GV đang công tác & dạy môn · **trùng lịch lớp** · **trùng lịch GV** · **trùng lịch SV** |
| `createSession / updateSession / deleteSession` | L104 / L113 / L123 | | DB, LOG | |
| `findStudentClash(section, sessions, studentIds?)` | L148 | → message hoặc `null` | — | **Được dùng lại** bởi `classMemberService.addMembers` và `classesCrud.validate` |
| `totalPeriods(entries)` | L131 | → number | — | Dùng ở dashboard GV |

**attendanceService.ts / gradeService.ts / classMemberService.ts / transcriptService.ts**

| Function | File:dòng | Input → Output | Side effect | Nghiệp vụ |
|---|---|---|---|---|
| `assertAttendanceSession(classId, date)` | [attendanceService.ts:30](server/src/services/attendanceService.ts#L30) | → `{cls, sessions}` | — | Chỉ điểm danh ngày có buổi học, không ở tương lai |
| `saveAttendance(body, actor)` | [attendanceService.ts:51](server/src/services/attendanceService.ts#L51) | → `{saved}` | DB, LOG | Upsert theo (SV, lớp, ngày); validate hết trước khi ghi |
| `studentAttendanceReport(studentId, termId)` | [attendanceService.ts:122](server/src/services/attendanceService.ts#L122) | → `StudentAttendanceReport` | — | Tính % tiết vắng / lớp, `absenceLevel` (ok/warning/banned) |
| `saveClassGrades(body, actor)` | [gradeService.ts:20](server/src/services/gradeService.ts#L20) | → `{saved, changed}` | DB, LOG | Điểm 0–10, ≤ 2 chữ số thập phân; điểm trống = xóa; môn/kỳ lấy theo lớp |
| `addMembers / removeMembers` | [classMemberService.ts:39](server/src/services/classMemberService.ts#L39) / L71 | → `{added}` / `{removed}` | DB, LOG | Không học 2 lớp cùng môn cùng kỳ; không trùng lịch |
| `studentTranscript(studentId)` | [transcriptService.ts:74](server/src/services/transcriptService.ts#L74) | → `StudentTranscript` | — | Nhóm theo học kỳ, GPA hệ 10/4 theo tín chỉ, xếp loại |
| `importStudentsXlsx(buffer, actor)` | [studentExcel.ts:133](server/src/services/studentExcel.ts#L133) | → `ImportResult` | DB, LOG | **Từng dòng độc lập**: dòng lỗi vào `failed`, dòng đúng gọi `createStudent` |

### 3.3. Shared (hàm thuần, dùng 2 phía)

| Function | File | Dùng bởi |
|---|---|---|
| `hasAnyPermission / hasPermission` | [permissions.ts:91-101](shared/src/permissions.ts#L91-L101) | `auth.ts` (server), `AuthContext.tsx` (client) |
| `validateStudentInput`, `validatePassword` | [students.ts:198-252](shared/src/students.ts#L198-L252) | `StudentFormDialog`, `ChangePasswordPage` (client); `studentService.assertValid`, `index.ts` change-password (server) |
| `validateTeacherInput` | `shared/src/teachers.ts` L175 | `TeacherFormDialog`, `teacherService` |
| `validateTimetableInput`, `sessionsOverlap`, `sessionsOnDate`, `sessionDates`, `dayLabel`, `periodRangeLabel` | `shared/src/timetable.ts` | `timetableService`, `attendanceService`, các component timetable, `AttendancePage` |
| `validateHomeClass`, `homeClassAddBlockedReason` | `shared/src/homeClasses.ts` L79-88 | `routes/resources.ts`, `studentService`, `StudentFormDialog` |
| `validateSubject` | `shared/src/types.ts` L75 | `subjectsRouter` |
| `weightedAverage`, `convertScore`, `academicRank` | `shared/src/transcript.ts` | `transcriptService` (+ hiển thị ở `MyGradesPage`) |

Trọng số điểm (✅ [types.ts:133](shared/src/types.ts#L133)): chuyên cần ×1, thường kỳ ×1, giữa kỳ ×2, cuối kỳ ×3; đạt khi ≥ 4 (`PASS_SCORE`).

### 3.4. Client

| Function / Component | File:dòng | Vai trò | Side effect |
|---|---|---|---|
| `request<T>(method, url, body)` | [api.ts:42](client/src/api.ts#L42) | fetch JSON + token | network |
| `handleError(res)` | [api.ts:30](client/src/api.ts#L30) | 401 → xóa token + `window.location` → /login; phát event đổi mật khẩu; ném `ApiError` | IO trình duyệt |
| `download(url, name)` / `upload(url, file)` | [api.ts:54](client/src/api.ts#L54) / L69 | tải file Excel / gửi file thô `octet-stream` | IO |
| `toQuery(params)` | [api.ts:89](client/src/api.ts#L89) | object → `?a=1&b=2` (bỏ giá trị rỗng) | — |
| `useFetch(url, initial)` | [hooks.ts:5](client/src/hooks.ts#L5) | `{data, loading, error, reload, setData}`; `url=null` = không gọi | network |
| `useLookups()` | [lookups.ts:8](client/src/lookups.ts#L8) | 5 `useFetch` song song theo quyền (classes, home-classes, subjects, teachers/options, academic-years) + helper tên | network |
| `AuthProvider` / `useAuth` | [AuthContext.tsx:18](client/src/auth/AuthContext.tsx#L18) / L58 | user, `login`, `logout`, `can` | localStorage |
| `RequireAuth` / `Guard` | [guards.tsx:15](client/src/auth/guards.tsx#L15) / L31 | chặn route khi chưa đăng nhập / sai role / thiếu quyền | — |
| `App` | [App.tsx:15](client/src/App.tsx#L15) | sinh route `/admin/*`, `/teacher/*`, `/student/*` từ `NAVIGATION` | — |
| `ResourcePage<T>` | [ResourcePage.tsx:105](client/src/components/ResourcePage.tsx#L105) | trang CRUD chung (bảng + form + lọc URL) cho Subjects, Classes, HomeClasses, Accounts | network |
| `useStudentActions(onChanged)` | [useStudentActions.tsx:64](client/src/pages/admin/students/useStudentActions.tsx#L64) | hộp thoại đổi lớp / trạng thái / reset mật khẩu / xóa | network |

### 3.5. Đồ thị gọi hàm phía server (✅ theo import thực tế)

```mermaid
flowchart LR
    subgraph routes
        RS["students.ts"]
        RT["teachers.ts"]
        RR["resources.ts"]
        RL["learning.ts"]
        RD["dashboard.ts"]
        RA["accounts.ts"]
        RN["notifications.ts"]
    end
    subgraph services
        SS["studentService"]
        SX["studentExcel"]
        TS["teacherService"]
        TX["teacherExcel"]
        EU["excelUtils"]
        TT["timetableService"]
        CM["classMemberService"]
        AT["attendanceService"]
        GR["gradeService"]
        TR["transcriptService"]
        CO["common"]
    end
    CR["crud.ts"]
    SC["scope.ts"]
    DB["db.ts"]
    ER["errors.ts"]
    AU["auth.ts"]

    RS --> SS & SX
    RT --> TS & TX
    RR --> CR & TT & CM & SS & SC
    RL --> AT & GR & TR & SC
    RD --> TT & SC
    RA --> DB
    RN --> SC
    SX --> SS & EU
    TX --> TS & EU
    CM --> SS & TT & SC
    TS --> TT & SC & CO
    AT --> SC & CO
    GR --> SC
    TR --> SC & CO
    SS --> CO
    CR --> AU & DB
    SC --> DB
    services --> DB
    services --> ER
    routes --> AU
```

Các mối liên hệ đáng chú ý:
- `findStudentClash` ([timetableService.ts:148](server/src/services/timetableService.ts#L148)) là điểm giao của 3 luồng: tạo/sửa buổi học, thêm SV vào lớp học phần, đổi thời gian lớp học phần.
- `toListItem` của studentService được `classMemberService.listMembers` dùng lại để trả cùng DTO.
- `createStudent` là "cửa ghi" duy nhất cho cả form và import Excel → rule nghiệp vụ được áp dụng đồng nhất.

---

## 4. Quan hệ giữa các file

### 4.1. Import phía server (✅ trích từ câu lệnh `import`)

| File | Import nội bộ | Dùng `@sm/shared` |
|---|---|---|
| `index.ts` | db, migrations, auth, routes/* (7 file) | ✔ |
| `auth.ts` | db | ✔ |
| `crud.ts` | db, auth | ✔ |
| `scope.ts` | db, auth (type) | |
| `db.ts`, `errors.ts` | — | ✔ (type) |
| `migrations.ts` | db, services/common | ✔ |
| `routes/students.ts` | auth, errors, studentService, studentExcel | ✔ |
| `routes/teachers.ts` | auth, errors, teacherService, teacherExcel | ✔ |
| `routes/resources.ts` | crud, errors, timetableService, classMemberService, studentService, db, auth, scope | ✔ |
| `routes/learning.ts` | db, auth, errors, scope, attendanceService, gradeService, transcriptService | ✔ |
| `routes/dashboard.ts` | timetableService, db, auth, scope | ✔ |
| `routes/accounts.ts` | db, auth | ✔ |
| `routes/notifications.ts` | db, auth, scope | ✔ |
| `services/studentService.ts` | db, errors, common | ✔ |
| `services/teacherService.ts` | db, errors, scope, timetableService, common | ✔ |
| `services/classMemberService.ts` | db, errors, scope, studentService, timetableService | ✔ |
| `services/attendanceService.ts` | db, errors, scope, common | ✔ |
| `services/gradeService.ts` | db, errors, scope | ✔ |
| `services/transcriptService.ts` | db, errors, scope, common | ✔ |
| `services/timetableService.ts` | db, errors | ✔ |
| `services/studentExcel.ts` | db, scope, errors, studentService, excelUtils | ✔ |
| `services/teacherExcel.ts` | db, errors, teacherService, excelUtils | ✔ |

Không có vòng phụ thuộc (import cycle) giữa các file server. `db.ts` là "đáy" của mọi chuỗi phụ thuộc.

### 4.2. Module được dùng chung nhiều nhất phía client (✅ đếm số file import)

| Module | Số file import | Ý nghĩa |
|---|---|---|
| `api.ts` | 20 | Mọi giao tiếp server |
| `hooks.ts` | 18 | `useFetch` là cách đọc dữ liệu mặc định |
| `lookups.ts` | 17 | Dữ liệu tra cứu chung |
| `components/Toast` | 15 | Thông báo |
| `auth/AuthContext` | 14 | user + quyền |
| `constants.ts` | 7 | format ngày, nhãn |
| `urlFilters.ts` | 6 | lọc trên URL |
| `@sm/shared` | 37 file client | kiểu + validate + hằng số |

Theo knowledge graph, các node có nhiều liên kết nhất là `@mui/material` (53), `react` (44), `logActivity()` (44), `useFetch()` (41), `useLookups()` (41), `useToast()` (36).

### 4.3. Phân tích ảnh hưởng khi thay đổi (impact analysis)

| Nếu thay đổi… | Bị ảnh hưởng trực tiếp (✅) | Ghi chú |
|---|---|---|
| Một interface trong `shared/src/types.ts` / `students.ts` / `teachers.ts` | `db.ts`, service tương ứng, route, mọi page dùng type đó; **dữ liệu cũ trong `db.json`** | Đổi cấu trúc dữ liệu ⇒ cần thêm migration mới trong `migrations.ts` |
| `ROLE_PERMISSIONS` / `PERMISSIONS` | `auth.ts` (mọi route), `AuthContext.can`, `routes.tsx` (menu + route), `lookups.ts` (quyết định có gọi API không) | Thay đổi ở một chỗ, có hiệu lực ở cả 2 phía |
| `validateStudentInput` | `StudentFormDialog` (client), `studentService.assertValid`, gián tiếp `importStudentsXlsx` | Client & server luôn cùng luật |
| `validatePassword` / `STUDENT_PASSWORD_MIN` | `index.ts` change-password, `validateStudentInput`, `validateTeacherInput`, `ChangePasswordPage`, 2 form dialog | **Không** ảnh hưởng `routes/accounts.ts` (dùng luật riêng ≥ 6 ký tự) |
| `logActivity` (chữ ký) | 13 file server (crud, index, migrations, accounts, 9 service/excel) | |
| `db` (tên/kiểu một collection) | gần như mọi file server; `initDatabase` đọc theo `Object.keys(db)` | |
| `scope.ts` (`teacherClassIds`, `sectionIdsOfStudent`…) | `routes/resources.ts`, `learning.ts`, `dashboard.ts`, `notifications.ts`, `attendanceService`, `gradeService`, `transcriptService`, `classMemberService`, `teacherService` | Ảnh hưởng **bảo mật dữ liệu** (ai thấy gì) |
| `findStudentClash` | `timetableService.validate`, `classMemberService.addMembers`, `classesCrud.validate` | |
| `studentService.toListItem` / `createStudent` | `routes/students.ts`, `studentExcel` (import/export), `classMemberService.listMembers` | |
| `api.ts` (`request`, `handleError`) | 20 file client | Thay đổi cách xử lý 401/lỗi ảnh hưởng toàn app |
| `useFetch` | 18 file + `useLookups` + `ResourcePage` | |
| `NAVIGATION` trong `routes.tsx` | `App.tsx` (router), `layout/Sidebar.tsx` | |
| `ResourcePage` (props) | `SubjectsPage`, `ClassesPage` (2 tab), `AccountsPage` | |
| Format response lỗi trong `errors.handle` | `api.handleError` → mọi form hiển thị `fieldErrors` | Hợp đồng ngầm, không có type chung cho body lỗi |

### 4.4. Thành phần dùng chung

- **Server:** `db`, `logActivity`, `newId`, `ServiceError` + `handle`, `requirePermission`/`can`, `scope.ts`, `services/common.ts`, `excelUtils.ts`, `createCrudRouter`.
- **Client:** `api`, `useFetch`, `useLookups`, `useAuth`, `useToast`, `DataTable`, `ResourcePage`, `ImportDialog`, `ConfirmDialog`, `ResetPasswordDialog`, `StatusBadge`, `PageHeader`, `States` (Empty/Error), `UserAvatar`, các component `timetable/*`.
- **Hai phía:** toàn bộ `@sm/shared`.

---

## 5. Đánh giá kiến trúc

### 5.1. Điểm tốt

1. ✅ **Shared làm "hợp đồng" duy nhất.** Kiểu dữ liệu, quyền, luật validate và công thức điểm đều nằm ở `@sm/shared`, không build riêng, client và server dùng cùng một hàm (`validateStudentInput`, `hasAnyPermission`, `sessionsOverlap`…). Luật kiểm tra ở hai phía khó lệch nhau.
2. ✅ **Phân quyền khai báo tập trung.** `ROLE_PERMISSIONS` + `requirePermission` + `NAVIGATION` cho phép thêm hoặc bớt quyền ở một chỗ. Ngoài quyền theo role còn có `scope.ts` giới hạn dữ liệu theo từng user.
3. ✅ **Một cấu hình cho cả menu và router** (`NAVIGATION`), nên sidebar không bị lệch khỏi route.
4. ✅ **Hợp đồng lỗi rõ ràng.** `ServiceError(status, message, fieldErrors)` đi qua `handle()` → `ApiError` → hiển thị lỗi dưới đúng ô form.
5. ✅ **Kiểm tra toàn bộ trước khi ghi** ở các thao tác hàng loạt quan trọng (`saveAttendance`, `saveClassGrades`, `addMembers`, `addHomeClassMembers`), đúng như README L119 mô tả.
6. ✅ **Migration có version.** Dữ liệu cũ được nâng cấp dần, không phải xóa file. Ghi file an toàn bằng file tạm + `rename`, kèm debounce và lưu khi tắt server.
7. ✅ **Giữ lịch sử.** Xóa mềm (`deletedAt`), lịch sử lớp (`classHistory`), nhật ký hoạt động (`activities`).
8. ✅ **Service thuần đồng bộ, route mỏng** ở các module mới (students, teachers, timetable, attendance, grades). Dễ đọc, nghiệp vụ tập trung một chỗ.
9. ✅ **Bảo mật cơ bản tốt:** scrypt + salt, so sánh `timingSafeEqual`, tự nâng cấp hash cũ, bắt đổi mật khẩu lần đầu, mật khẩu tạm chỉ trả về một lần, `toPublicUser` không trả hash.

### 5.2. Điểm chưa tốt (✅ có bằng chứng trong code)

| # | Vấn đề | Bằng chứng |
|---|---|---|
| 1 | **Ba kiểu viết route không đồng nhất** (CRUD factory / route→service / logic trong route). Vị trí validation và format lỗi khác nhau: `crud.ts` trả `{message}` không có `fieldErrors`, các route kiểu C không bọc `handle()`. | Mục 1.5 |
| 2 | **Luật mật khẩu không thống nhất:** tạo/sửa tài khoản ở `/accounts` chỉ yêu cầu ≥ 6 ký tự, trong khi `validatePassword` của shared yêu cầu ≥ 8 ký tự, có cả chữ và số. | [accounts.ts:28](server/src/routes/accounts.ts#L28), L59 vs [students.ts:198](shared/src/students.ts#L198) |
| 3 | **Kiểm tra trùng tài khoản không thống nhất:** `/accounts` so `username` phân biệt hoa thường và không kiểm tra email; `studentService.assertUnique` so không phân biệt hoa thường và kiểm tra cả email. | [accounts.ts:29](server/src/routes/accounts.ts#L29) vs [studentService.ts:204-216](server/src/services/studentService.ts#L204-L216) |
| 4 | **Code trùng lặp:** `listStudents` tự phân trang thay vì dùng `paginate()` (teacherService lại dùng); `studentExcel` không dùng `addSheet/xlsxBuffer` như `teacherExcel`; `sendXlsx` + `actor` copy ở 2 route; `idList`/`idsOf` và `names`/`describe` lặp giữa studentService và classMemberService; `actor`/`actorName` định nghĩa ở 3 nơi. | [studentService.ts:91-97](server/src/services/studentService.ts#L91-L97), [common.ts:27](server/src/services/common.ts#L27), [routes/students.ts:14-21](server/src/routes/students.ts#L14-L21) |
| 5 | **Service gắn chặt vào singleton `db` toàn cục** (`db.x.find/push/splice` khắp nơi), không có lớp repository. | Mọi file service |
| 6 | **Không có test** trong repo. | `git ls-files` không có file test/spec |
| 7 | **Response của `/dashboard/me` không có type chung:** server trả object tự do; client tự khai báo `interface StudentStats` cục bộ, **trùng tên** nhưng khác cấu trúc với `StudentStats` của shared. | [dashboard.ts:40-71](server/src/routes/dashboard.ts#L40-L71), [StudentDashboard.tsx:8](client/src/pages/student/StudentDashboard.tsx#L8) |
| 8 | **`unreadNotifications` thực chất đếm toàn bộ thông báo** của các lớp SV học, vì `Notification` không có trạng thái đã đọc. | [dashboard.ts:67](server/src/routes/dashboard.ts#L67), [types.ts:153](shared/src/types.ts#L153) |
| 9 | **Client không có cache dữ liệu dùng chung:** mỗi component gọi `useLookups()` tự phát tối đa 5 request riêng (`useFetch` giữ state cục bộ). Hook này được dùng ở 17 file. | [lookups.ts:8-16](client/src/lookups.ts#L8-L16), [hooks.ts:5](client/src/hooks.ts#L5) |
| 10 | **Cấu hình mặc định kém an toàn khi deploy:** `JWT_SECRET` fallback `'dev-secret-change-me'`; CORS cho phép mọi origin nếu không đặt `CORS_ORIGIN`. | [auth.ts:6](server/src/auth.ts#L6), [index.ts:21](server/src/index.ts#L21) |
| 11 | **Component rất lớn:** `ClassMembersDialog.tsx` 602 dòng, `StudentsPage.tsx` 541, `StudentDetailPage.tsx` 518, `TeachersPage.tsx` 510. | `wc -l` |
| 12 | Tên trường lịch sử gây nhầm: `ClassRoom.homeroomTeacherId` thực chất là **GV đứng lớp học phần** (comment trong code thừa nhận); khái niệm "lớp học phần" (`classes`) và "lớp học chung" (`homeClasses`) dễ lẫn. | [types.ts:33](shared/src/types.ts#L33) |
| 13 | `POST /notifications` không ghi `logActivity`, khác mọi thao tác ghi khác (💡 có thể là chủ ý). | [notifications.ts:35-43](server/src/routes/notifications.ts#L35-L43) |

### 5.3. Coupling, dependency và khả năng mở rộng (💡 nhận định)

- **Coupling với tầng dữ liệu là rủi ro lớn nhất.** Comment ở [db.ts:23-27](server/src/db.ts#L23-L27) nói có thể "thay bằng ORM/DB thật bằng cách giữ nguyên interface `db`". Nhưng thực tế service gọi trực tiếp các phương thức mảng một cách **đồng bộ**. Chuyển sang DB thật (vốn bất đồng bộ) gần như phải viết lại mọi service và route. Nên thêm một lớp repository (vd. `studentRepo.findLive(id)`) trước khi chuyển.
- **Không có transaction.** Mọi thay đổi diễn ra trực tiếp trên bộ nhớ. Nếu một handler ném lỗi **không phải** `ServiceError` giữa chừng (sau khi đã `push`), dữ liệu trong RAM đã bị sửa dở. Lần ghi thành công tiếp theo sẽ lưu luôn trạng thái đó xuống file. Các service quan trọng đã giảm rủi ro này bằng cách validate hết trước khi ghi.
- **Hiệu năng:** mỗi lần ghi đều ghi lại **toàn bộ** `db.json`. Nhiều phép tìm kiếm là O(n) lồng nhau (vd. `toListItem` gọi `find` trên users/homeClasses/academicYears cho từng dòng). Với dữ liệu demo thì ổn; khi lên hàng chục nghìn bản ghi sẽ chậm.
- **Một tiến trình duy nhất:** dữ liệu nằm trong RAM của một process nên **không thể chạy nhiều instance**. Nếu server chạy trên hosting có ổ đĩa tạm (workflow nhắc tới Render), `db.json` có thể mất khi redeploy hoặc restart (chưa kiểm chứng cấu hình hosting).
- **Mở rộng chức năng khá thuận lợi:** thêm một module theo khuôn shared type → service → route → page + mục `NAVIGATION`. README có hướng dẫn "Adding a New Module". Khuôn kiểu B (route mỏng → service) là khuôn nên theo.
- **Dependency ngoài ít và hợp lý:** server chỉ dùng express, cors, jsonwebtoken, exceljs; client dùng MUI, react-router, lucide-react. Không có thư viện quản lý state.

### 5.4. Gợi ý cải thiện (theo thứ tự ưu tiên, chỉ là đề xuất)

1. Thống nhất luật mật khẩu và kiểm tra trùng ở `/accounts` bằng `validatePassword` và `lower()` như service (sửa nhỏ, hết lệch nghiệp vụ).
2. Bắt buộc `JWT_SECRET` và `CORS_ORIGIN` khi `NODE_ENV=production`.
3. Chuyển các route kiểu C (accounts, notifications, dashboard, GET attendance/grades) sang kiểu B và bọc `handle()`. Cho `crud.validate` trả `FieldErrors`.
4. Gom code trùng (`paginate`, `sendXlsx`, `idList`, `actor`) vào `services/common.ts` và `excelUtils.ts`.
5. Thêm type shared cho response `/dashboard/me` và cho body lỗi `{message, fieldErrors, code}`.
6. Viết unit test cho các hàm thuần trong `shared` (transcript, timetable, validate) và cho service (cần tiêm `db` giả, gắn với gợi ý repository ở 5.3).
7. Cache `useLookups` bằng một Context (hoặc React Query) để không gọi lại API ở mỗi trang.

---

## Phụ lục A. Bảng endpoint API (✅)

Tất cả dưới `/api`, trừ `/auth/login` thì đều cần token và đã đổi mật khẩu.

| Prefix | File | Endpoint | Quyền |
|---|---|---|---|
| `/auth` | index.ts | `POST /login`, `GET /me`, `POST /change-password` | public / token |
| `/dashboard` | dashboard.ts | `GET /admin`, `GET /me` | STUDENTS_MANAGE\|ACCOUNTS_MANAGE / DASHBOARD_VIEW |
| `/students` | students.ts | `GET /`, `/stats`, `/next-code`, `/export`, `/import-template`, `POST /import`, `POST /bulk`, CRUD `/:id`, `GET /:id/class-history`, `POST /:id/class`, `/:id/status`, `/:id/reset-password`, `/:id/account-status` | STUDENTS_MANAGE |
| `/teachers` | teachers.ts | tương tự students + `GET /options`, `GET /:id/classes`, `PUT /:id/homeroom` | TEACHERS_MANAGE |
| `/classes` | resources.ts | `GET /:id/students`, `GET\|POST /:id/members`, `POST /:id/members/remove`, CRUD | xem bảng quyền trong file |
| `/home-classes` | resources.ts | `GET /` (kèm sĩ số), `GET /:id/students`, members, CRUD | CLASSES_MANAGE / VIEW / STUDENTS_MANAGE |
| `/subjects` | resources.ts | CRUD | SUBJECTS_MANAGE (ghi) |
| `/academic-years` | resources.ts | `GET /`, `GET /:id` (chỉ đọc) | ACADEMIC_VIEW |
| `/timetable` | resources.ts | `GET /view`, `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` | TIMETABLE_MANAGE / VIEW |
| `/attendance` | learning.ts | `GET /`, `GET /report`, `POST /bulk` | ATTENDANCE_* |
| `/grades` | learning.ts | `GET /`, `GET /transcript`, `POST /bulk` | GRADES_* |
| `/accounts` | accounts.ts | `GET /roles`, CRUD | ACCOUNTS_MANAGE |
| `/notifications` | notifications.ts | `GET /`, `POST /` | NOTIFICATIONS_VIEW / SEND |

## Phụ lục B. Lộ trình đọc code gợi ý cho người mới

1. [shared/src/permissions.ts](shared/src/permissions.ts) → [shared/src/types.ts](shared/src/types.ts): nắm từ vựng domain.
2. [server/src/index.ts](server/src/index.ts) → [auth.ts](server/src/auth.ts) → [errors.ts](server/src/errors.ts) → [db.ts](server/src/db.ts): khung server.
3. [routes/students.ts](server/src/routes/students.ts) → [services/studentService.ts](server/src/services/studentService.ts): module mẫu kiểu B.
4. [crud.ts](server/src/crud.ts) → [routes/resources.ts](server/src/routes/resources.ts): module kiểu A.
5. [client/src/main.tsx](client/src/main.tsx) → [App.tsx](client/src/App.tsx) → [routes.tsx](client/src/routes.tsx) → [api.ts](client/src/api.ts) → [hooks.ts](client/src/hooks.ts).
6. [StudentsPage.tsx](client/src/pages/admin/students/StudentsPage.tsx) + [StudentFormDialog.tsx](client/src/pages/admin/students/StudentFormDialog.tsx): đối chiếu với bước 3 để thấy trọn một luồng.
7. Dùng knowledge graph: `graphify query "<câu hỏi>"`, `graphify path "A" "B"`, `graphify explain "<hàm>"`.
