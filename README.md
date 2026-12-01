# School Management System

Hệ thống quản lý đào tạo cho trường **cao đẳng / đại học** (sinh viên, giáo viên, lớp học phần, thời khóa biểu, điểm danh, điểm số).
Có 3 vai trò: **Quản trị viên**, **Giáo viên**, **Sinh viên**. Mỗi vai trò có sidebar và quyền riêng.

| Thành phần | Công nghệ |
|---|---|
| `shared/` | TypeScript thuần: kiểu dữ liệu, quyền, quy tắc nghiệp vụ / validation dùng chung |
| `server/` | Node.js + Express + TypeScript (`tsx`), JWT, mật khẩu hash scrypt, Excel bằng `exceljs` |
| `client/` | React 18 + Vite + TypeScript + Material UI 6 + Lucide Icons + React Router 6 |

Monorepo dùng **npm workspaces** (`@sm/shared`, `@sm/server`, `@sm/client`).

---

## Mục lục

1. [Chạy dự án](#1-chạy-dự-án)
2. [Cấu trúc thư mục](#2-cấu-trúc-thư-mục)
3. [Kiến trúc & quy ước code](#3-kiến-trúc--quy-ước-code)
4. [Danh sách module](#4-danh-sách-module)
5. [Dữ liệu & migration](#5-dữ-liệu--migration)
6. [Thêm một module mới](#6-thêm-một-module-mới)
7. [Roadmap](#7-roadmap)

---

## 1. Chạy dự án

```bash
npm install
npm run dev          # API: http://localhost:4000 · Web: http://localhost:5173
npm run typecheck    # kiểm tra kiểu cả 3 package (shared → server → client)
npm run db:reset     # xóa server/data/db.json — lần chạy server sau sẽ tạo lại dữ liệu mẫu
```

**Tài khoản demo**

| Vai trò | Đăng nhập | Ghi chú |
|---|---|---|
| Quản trị viên | `admin` / `admin123` | |
| Giáo viên | `teacher` / `teacher123` | Dạy lớp Lập trình Java-A, NMLT |
| Sinh viên | `student` / `student123` | |
| Sinh viên mock | mã SV viết thường (vd `sv0002`) / `Student@123` | Bắt buộc đổi mật khẩu ở lần đăng nhập đầu |
| Giáo viên mock | mã GV viết thường (vd `gv003`) / `Teacher@123` | Bắt buộc đổi mật khẩu ở lần đăng nhập đầu |

> **Chưa dùng database.** Toàn bộ dữ liệu nằm trong file `server/data/db.json`. Lần chạy đầu server tự tạo dữ liệu mẫu,
> sau đó chạy các migration ([mục 5](#5-dữ-liệu--migration)). Mọi thao tác thêm / sửa / xóa được ghi lại vào file này.

---

## 2. Cấu trúc thư mục

```text
school-management/
├── shared/src/                  # Dùng chung server + client (import từ '@sm/shared')
│   ├── permissions.ts           # Vai trò, quyền, ROLE_PERMISSIONS — nguồn duy nhất về phân quyền
│   ├── types.ts                 # Kiểu cốt lõi: ClassRoom (lớp học phần), Subject, Grade, AttendanceRecord…
│   │                            #   + trạng thái lớp, cột điểm & hệ số, validate môn học
│   ├── students.ts              # Sinh viên: kiểu, trạng thái học tập, validate form
│   ├── teachers.ts              # Giáo viên: kiểu, trạng thái công tác, validate form
│   ├── homeClasses.ts           # Lớp học chung: kiểu, trạng thái khóa, rule nhận sinh viên
│   ├── timetable.ts             # Thời khóa biểu: tiết / ca, buổi học, trùng lịch, ngày học cụ thể
│   ├── attendance.ts            # Chuyên cần: ngưỡng vắng, mức cảnh báo, kiểu báo cáo
│   ├── transcript.ts            # Kết quả học tập: tính điểm học phần, quy đổi hệ 4 / điểm chữ, xếp loại
│   └── index.ts
│
├── server/
│   ├── data/db.json             # Dữ liệu local (tự tạo, không commit)
│   └── src/
│       ├── index.ts             # Khởi tạo Express, đăng nhập / đổi mật khẩu, gắn router, tự lưu dữ liệu
│       ├── db.ts                # Kho dữ liệu trong bộ nhớ, lưu / đọc db.json, seed dữ liệu mẫu (schema v1)
│       ├── migrations.ts        # Nâng cấp dữ liệu theo version (v2 → v17)
│       ├── auth.ts              # JWT, requirePermission, chặn khi chưa đổi mật khẩu lần đầu
│       ├── scope.ts             # Phạm vi dữ liệu theo người dùng: SV của lớp, lớp GV dạy, học kỳ hiện tại…
│       ├── crud.ts              # Router CRUD dùng chung (môn học, lớp học phần, lớp học chung)
│       ├── errors.ts            # ServiceError (badRequest / notFound / conflict) + handle()
│       ├── routes/              # Chỉ khai báo endpoint + kiểm tra quyền, gọi sang services
│       └── services/            # Business logic (mọi rule nghiệp vụ nằm ở đây)
│
└── client/src/
    ├── main.tsx · App.tsx       # Khởi tạo React, theme, router
    ├── routes.tsx               # NAVIGATION: sidebar + route của từng vai trò (một nguồn cho cả hai)
    ├── api.ts                   # Gọi API (token, lỗi, upload / download file)
    ├── hooks.ts                 # useFetch, useDebounce, useLocalStorage
    ├── lookups.ts               # useLookups(): lớp, lớp chung, môn, GV, năm học / học kỳ dùng chung
    ├── urlFilters.ts            # Bộ lọc trên URL dạng dễ đọc (?class=DHCNTT21A thay vì ID)
    ├── constants.ts · theme.ts
    ├── auth/                    # AuthContext, guards (đăng nhập, quyền, bắt đổi mật khẩu)
    ├── layout/                  # AppLayout, Sidebar (thu gọn được, drawer trên mobile)
    ├── components/              # Component tái sử dụng (xem bên dưới)
    │   ├── timetable/           # Lưới tuần, bảng Tuần × Buổi, chọn tuần, dialog buổi học
    │   └── form/                # FormSection, AvatarUpload
    └── pages/
        ├── admin/               # Trang của Quản trị viên (students/, teachers/, classes/ là module lớn)
        ├── shared/              # Trang dùng chung Admin + Giáo viên (điểm danh, điểm số, TKB, thông báo)
        ├── teacher/ · student/  # Trang riêng theo vai trò
        └── common/              # Đăng nhập, đổi mật khẩu, 403, 404
```

**Component tái sử dụng** ([client/src/components/](client/src/components/)): `ResourcePage` (trang danh sách CRUD đơn giản có lọc
trên URL), `DataTable`, `PageHeader`, `StatCard`, `StatusBadge`, `UserAvatar`, `PersonChip`, `ConfirmDialog`, `ImportDialog`,
`ResetPasswordDialog`, `PasswordField`, `States` (loading / empty / error), `Toast`.

---

## 3. Kiến trúc & quy ước code

```text
client page ──api.ts──► server route ──► service ──► db (bộ nhớ) ──► server/data/db.json
     │                      │               │
     └──────── @sm/shared: kiểu dữ liệu, quyền, validate, công thức tính ────────┘
```

- **Quy tắc nghiệp vụ đặt ở `shared` khi cả hai phía cùng cần.** Ví dụ: validate form, trạng thái lớp, ngày học, quy đổi điểm.
  Server luôn kiểm tra lại, client dùng cùng hàm đó để hiện lỗi sớm.
- **Route chỉ kiểm tra quyền rồi gọi service.** Service ném `badRequest / notFound / conflict` ([server/src/errors.ts](server/src/errors.ts)),
  `handle()` sẽ trả JSON `{ message, fieldErrors }`.
- **Thao tác hàng loạt kiểm tra toàn bộ trước khi ghi.** Kết quả là thành công hết hoặc không ghi gì (thêm sinh viên vào lớp, lưu điểm danh, lưu bảng điểm).
- **Phân quyền:** khai báo một lần ở [shared/src/permissions.ts](shared/src/permissions.ts).
  - Server chặn bằng `requirePermission(...)`.
  - Client ẩn menu / route theo `perms` trong [client/src/routes.tsx](client/src/routes.tsx).
  - Phạm vi dữ liệu (giáo viên chỉ thấy lớp mình dạy, sinh viên chỉ thấy dữ liệu của mình) nằm ở [server/src/scope.ts](server/src/scope.ts).
- **Nhật ký hoạt động:** thao tác quan trọng gọi `logActivity(actor, action, target)` và hiển thị trên Dashboard Admin.
- **Lưu dữ liệu:** mỗi request ghi thành công sẽ tự lưu `db.json` sau 200 ms (`scheduleSave` trong [server/src/db.ts](server/src/db.ts)).
- **Ngày giờ:** dùng chuỗi `yyyy-mm-dd`, "hôm nay" tính theo giờ địa phương (`todayIso()` trong [server/src/services/common.ts](server/src/services/common.ts)).
- **Bộ lọc danh sách** lưu trên URL bằng giá trị đọc được (mã lớp, mã môn, mã GV…), xem [client/src/urlFilters.ts](client/src/urlFilters.ts).
- **Giao diện:** Material UI (không dùng Tailwind), icon Lucide, nội dung tiếng Việt.

---

## 4. Danh sách module

| # | Module | Vai trò | Mô tả ngắn |
|---|---|---|---|
| 4.1 | [Xác thực & tài khoản](#41-xác-thực--tài-khoản--phân-quyền) | Tất cả · Admin | Đăng nhập JWT, đổi mật khẩu lần đầu, quản lý tài khoản |
| 4.2 | [Tổng quan (Dashboard)](#42-tổng-quan-dashboard) | Tất cả | Số liệu tổng hợp theo vai trò, hoạt động gần đây |
| 4.3 | [Sinh viên](#43-quản-lý-sinh-viên) | Admin | Hồ sơ, tài khoản, phân lớp / chuyển lớp, trạng thái, Excel |
| 4.4 | [Giáo viên](#44-quản-lý-giáo-viên) | Admin | Hồ sơ, chuyên môn, phân công đứng lớp, Excel |
| 4.5 | [Lớp học](#45-lớp-học-lớp-học-phần--lớp-học-chung) | Admin | Lớp học phần + lớp học chung, thêm / xóa sinh viên |
| 4.6 | [Môn học](#46-môn-học) | Admin | Mã môn chuẩn CĐ/ĐH, số tín chỉ |
| 4.7 | [Thời khóa biểu](#47-thời-khóa-biểu) | Admin · GV · SV | Buổi học theo tiết, xem theo tuần có ngày cụ thể |
| 4.8 | [Điểm danh & Chuyên cần](#48-điểm-danh--chuyên-cần) | Admin · GV · SV | Điểm danh theo buổi học, báo cáo chuyên cần |
| 4.9 | [Điểm số & Kết quả học tập](#49-điểm-số--kết-quả-học-tập) | Admin · GV · SV | Nhập điểm theo lớp học phần, bảng điểm hệ 10 / hệ 4 |
| 4.10 | [Thông báo](#410-thông-báo) | GV · SV | Giáo viên gửi thông báo tới lớp học phần |
| 4.11 | [Năm học & học kỳ](#411-năm-học--học-kỳ-chỉ-đọc) | Dùng chung | Chỉ đọc, năm học / học kỳ hiện tại tính theo ngày |

**Sidebar theo vai trò** (cấu hình ở [client/src/routes.tsx](client/src/routes.tsx)):

- **Admin:** Tổng quan · Quản lý nhân sự (Sinh viên, Giáo viên) · Quản lý đào tạo (Lớp học, Môn học, Thời khóa biểu) ·
  Quản lý học tập (Điểm danh, Điểm số) · Quản trị (Tài khoản & phân quyền).
- **Giáo viên:** Tổng quan · Giảng dạy (Lịch dạy, Điểm danh, Nhập điểm) · Liên lạc (Thông báo).
- **Sinh viên:** Tổng quan · Học tập (Thời khóa biểu, Chuyên cần, Kết quả học tập) · Liên lạc (Thông báo).

### 4.1 Xác thực, tài khoản & phân quyền

Đăng nhập bằng username hoặc email, nhận JWT. Tài khoản được cấp mật khẩu tạm phải đổi mật khẩu trước khi dùng các API khác.
Admin quản lý mọi tài khoản và vai trò.

| | Vị trí code |
|---|---|
| Quyền & vai trò | [shared/src/permissions.ts](shared/src/permissions.ts) |
| Đăng nhập / `me` / đổi mật khẩu | [server/src/index.ts](server/src/index.ts) · [server/src/auth.ts](server/src/auth.ts) |
| API tài khoản `/api/accounts` | [server/src/routes/accounts.ts](server/src/routes/accounts.ts) |
| Giao diện | [client/src/auth/](client/src/auth/) · [client/src/pages/common/](client/src/pages/common/) · [client/src/pages/admin/AccountsPage.tsx](client/src/pages/admin/AccountsPage.tsx) |

### 4.2 Tổng quan (Dashboard)

- **Admin:** tổng số sinh viên / giáo viên / lớp / môn, tỉ lệ chuyên cần, năm học & học kỳ hiện tại, hoạt động gần đây.
- **Giáo viên / Sinh viên:** số liệu của chính mình.

Code: [server/src/routes/dashboard.ts](server/src/routes/dashboard.ts) (`/api/dashboard/admin`, `/api/dashboard/me`) ·
[AdminDashboard.tsx](client/src/pages/admin/AdminDashboard.tsx) · [TeacherDashboard.tsx](client/src/pages/teacher/TeacherDashboard.tsx) ·
[StudentDashboard.tsx](client/src/pages/student/StudentDashboard.tsx).

### 4.3 Quản lý sinh viên

**Màn hình**
- Danh sách có thẻ thống kê, tìm kiếm, lọc nâng cao, sắp xếp, chọn nhiều, tùy chỉnh cột.
- Trang chi tiết có 6 tab: Thông tin chung · Lịch sử lớp học · Điểm số · Điểm danh · Phụ huynh · Tài khoản.
- Thêm / sửa sinh viên kèm tài khoản (role STUDENT), import / export Excel.

**Quy tắc**
- Mã SV, username, email là duy nhất. Mã SV tính cả hồ sơ đã xóa mềm.
- Mỗi sinh viên thuộc tối đa **1 lớp học chung**. Phân lớp / chuyển lớp đều ghi lịch sử.
- Chỉ phân lớp cho sinh viên **đang học**, và không phân vào lớp đã kết thúc khóa.
- Xóa là xóa mềm: hồ sơ được gỡ khỏi các lớp học phần, tài khoản bị khóa.

| | Vị trí code |
|---|---|
| Kiểu & validate | [shared/src/students.ts](shared/src/students.ts) |
| Business logic | [server/src/services/studentService.ts](server/src/services/studentService.ts) (gồm cả thêm / xóa SV của lớp học chung) |
| Excel | [server/src/services/studentExcel.ts](server/src/services/studentExcel.ts) · [server/src/services/excelUtils.ts](server/src/services/excelUtils.ts) |
| API `/api/students` | [server/src/routes/students.ts](server/src/routes/students.ts) |
| Giao diện | [client/src/pages/admin/students/](client/src/pages/admin/students/): `StudentsPage` (danh sách), `StudentDetailPage`, `StudentFormDialog`, `useStudentActions` (phân lớp, đổi trạng thái, reset mật khẩu…) |

<details>
<summary>API chi tiết</summary>

| Method | Path | Mô tả |
|---|---|---|
| GET | `/` | Danh sách: `q, status, gender, academicYearId, classId (none = chưa phân lớp), enrolledFrom, enrolledTo, sort, order, page, pageSize` |
| GET | `/stats` · `/next-code` | Thống kê theo trạng thái · mã SV tiếp theo |
| GET | `/:id` · `/:id/class-history` | Chi tiết (kèm tài khoản) · lịch sử lớp |
| POST / PUT / DELETE | `/` · `/:id` | Tạo (kèm tài khoản) · cập nhật · xóa mềm |
| POST | `/:id/class` | Phân lớp / chuyển lớp / rút khỏi lớp |
| POST | `/:id/status` · `/:id/reset-password` · `/:id/account-status` | Trạng thái học tập · reset mật khẩu · khóa / mở tài khoản |
| POST | `/bulk` | `{ ids, action: 'delete' \| 'status', status }` |
| GET / POST | `/export` · `/import-template` · `/import` | Excel (.xlsx) |

</details>

### 4.4 Quản lý giáo viên

Cùng cấu trúc với module Sinh viên (không có thẻ thống kê).

**Màn hình**
- Form gồm 4 nhóm: Cá nhân · Công tác · Chuyên môn (môn giảng dạy) · Tài khoản (role TEACHER).
- Thao tác: phân công đứng lớp, đổi trạng thái công tác, reset mật khẩu, xóa mềm, Excel.

**Quy tắc**
- Không xóa / cho nghỉ việc khi giáo viên còn lịch dạy hoặc đang đứng lớp.
- Chỉ đứng lớp được lớp có môn thuộc chuyên môn của mình.

| | Vị trí code |
|---|---|
| Kiểu & validate | [shared/src/teachers.ts](shared/src/teachers.ts) |
| Business logic / Excel | [server/src/services/teacherService.ts](server/src/services/teacherService.ts) · [server/src/services/teacherExcel.ts](server/src/services/teacherExcel.ts) |
| API `/api/teachers` | [server/src/routes/teachers.ts](server/src/routes/teachers.ts) (`/options` trả danh sách gọn cho dropdown) |
| Giao diện | [client/src/pages/admin/teachers/](client/src/pages/admin/teachers/) |

### 4.5 Lớp học (lớp học phần & lớp học chung)

Trang có 2 tab (`?tab=lop-chung` cho tab thứ hai):

**Lớp học phần** — lớp dạy 1 môn, ví dụ *Lập trình Java-A*.
- Gồm: môn học, năm học + học kỳ, thời gian học (mặc định theo học kỳ), GV đứng lớp.
- Trạng thái tự tính theo ngày: Sắp mở / Đang diễn ra / Đã kết thúc.
- **Sinh viên được thêm / xóa trực tiếp** (`ClassRoom.studentIds`).
- Rule khi thêm sinh viên:
  - Chỉ thêm sinh viên đang học.
  - Không học 2 lớp cùng môn trong cùng học kỳ.
  - Không trùng lịch với các lớp học phần khác của sinh viên.

**Lớp học chung** — lớp sinh hoạt theo khóa, ví dụ *DHCNTT21A* (CNTT · K21 · lớp A).
- Gồm: khoa, ngành, khóa (năm nhập học → tốt nghiệp), GV chủ nhiệm.
- Trạng thái theo khóa: Chưa khai giảng / Đang đào tạo (năm x/y) / Đã kết thúc.
- Thêm sinh viên = phân lớp, hoặc chuyển lớp nếu sinh viên đang ở lớp khác. Xóa = rút khỏi lớp. Cả hai đều ghi lịch sử lớp.
- **Lớp đã kết thúc không nhận thêm sinh viên.**

| | Vị trí code |
|---|---|
| Kiểu lớp học phần, trạng thái lớp | [shared/src/types.ts](shared/src/types.ts) (`ClassRoom`, `classStatus`) |
| Kiểu lớp học chung, trạng thái khóa, rule | [shared/src/homeClasses.ts](shared/src/homeClasses.ts) |
| CRUD + API `/api/classes`, `/api/home-classes` | [server/src/routes/resources.ts](server/src/routes/resources.ts) |
| Thêm / xóa SV lớp học phần | [server/src/services/classMemberService.ts](server/src/services/classMemberService.ts) (`/api/classes/:id/members`) |
| Thêm / xóa SV lớp học chung | [server/src/services/studentService.ts](server/src/services/studentService.ts) (`/api/home-classes/:id/members`) |
| Giao diện | [client/src/pages/admin/ClassesPage.tsx](client/src/pages/admin/ClassesPage.tsx) · [client/src/pages/admin/classes/ClassMembersDialog.tsx](client/src/pages/admin/classes/ClassMembersDialog.tsx) (dialog dùng chung cho 2 loại lớp) |

### 4.6 Môn học

- Mã môn gồm 3 chữ in hoa + 4 chữ số (ví dụ `INT2204`). Số tín chỉ 1–10, mặc định 4.
- Mã và tên môn là duy nhất.
- Không xóa được môn đang dùng ở lớp, thời khóa biểu, chuyên môn GV hoặc đã có điểm.

Code: `validateSubject` trong [shared/src/types.ts](shared/src/types.ts) · `subjectsRouter` trong [server/src/routes/resources.ts](server/src/routes/resources.ts) ·
[client/src/pages/admin/SubjectsPage.tsx](client/src/pages/admin/SubjectsPage.tsx).

### 4.7 Thời khóa biểu

**Buổi học**
- Mỗi buổi học thuộc một lớp học phần: thứ, tiết bắt đầu, số tiết (1–6), giờ bắt đầu, giáo viên.
- Môn học tự lấy theo lớp.
- Một ngày có 16 tiết: Sáng 1–6 · Chiều 7–12 · Tối 13–16.

**Kiểm tra trùng lịch**
- Giáo viên phải đang công tác và dạy được môn của lớp.
- Không trùng lịch của lớp.
- Không trùng lịch giáo viên.
- Không trùng lịch của **sinh viên** học nhiều lớp học phần.

**Màn hình**
- **Admin:** bảng Tuần × Buổi (Sáng / Chiều / Tối) có **ngày cụ thể** và chọn tuần (`?week=`), lọc theo học kỳ / lớp / GV, thêm / sửa / xóa buổi học.
- **Giáo viên / Sinh viên:** lưới theo tuần, nhấn vào buổi học để xem chi tiết.
- Chỉ hiện buổi học trong thời gian học của lớp.

| | Vị trí code |
|---|---|
| Tiết, ca, trùng giờ, ngày học cụ thể | [shared/src/timetable.ts](shared/src/timetable.ts) (`sessionsOnDate`, `sessionDates`, `dayOfWeekOfIso`) |
| Business logic + API `/api/timetable` | [server/src/services/timetableService.ts](server/src/services/timetableService.ts) · `timetableRouter` trong [server/src/routes/resources.ts](server/src/routes/resources.ts) |
| Giao diện Admin | [client/src/pages/admin/TimetableManagePage.tsx](client/src/pages/admin/TimetableManagePage.tsx) · [ShiftBoard.tsx](client/src/components/timetable/ShiftBoard.tsx) |
| Giao diện GV / SV | [client/src/pages/shared/TimetableView.tsx](client/src/pages/shared/TimetableView.tsx) · [TimetableGrid.tsx](client/src/components/timetable/TimetableGrid.tsx) |
| Dùng chung | [client/src/components/timetable/](client/src/components/timetable/): `WeekNavigator`, `SessionFormDialog`, `SessionInfoDialog`, `timetableUtils` |

### 4.8 Điểm danh & Chuyên cần

**Điểm danh** (Admin, Giáo viên)
- Chọn ngày → chỉ hiện các lớp học phần **có buổi học vào ngày đó**.
- Server từ chối khi: lớp không tồn tại, ngày trong tương lai, ngày ngoài thời gian học, không có buổi học vào thứ đó, sinh viên không thuộc lớp.
- Một bản ghi = sinh viên + lớp học phần + ngày.

**Chuyên cần** (Sinh viên)
- Báo cáo theo lớp học phần: các buổi đi trễ / vắng (P / KP), số tiết vắng / tổng số tiết, tỉ lệ vắng.
- Vắng **từ 15%** số tiết thì cảnh báo, **trên 20%** thì không đủ điều kiện dự thi.

| | Vị trí code |
|---|---|
| Ngưỡng & kiểu báo cáo | [shared/src/attendance.ts](shared/src/attendance.ts) |
| Business logic | [server/src/services/attendanceService.ts](server/src/services/attendanceService.ts) |
| API `/api/attendance` (`/bulk`, `/report`) | `attendanceRouter` trong [server/src/routes/learning.ts](server/src/routes/learning.ts) |
| Giao diện | [client/src/pages/shared/AttendancePage.tsx](client/src/pages/shared/AttendancePage.tsx) · [client/src/pages/student/MyAttendancePage.tsx](client/src/pages/student/MyAttendancePage.tsx) |

### 4.9 Điểm số & Kết quả học tập

**Nhập điểm** (Admin, Giáo viên)
- Chọn học kỳ → **lớp học phần**. Môn và học kỳ tự lấy theo lớp.
- 4 cột điểm: Chuyên cần ×1 · Định kỳ ×1 · Giữa kỳ ×2 · Cuối kỳ ×3.
- Điểm 0–10, tối đa 2 chữ số thập phân. Giáo viên chỉ nhập được lớp mình dạy.

**Kết quả học tập** (Sinh viên)
- Bảng điểm theo học kỳ, chỉ gồm các học phần đã / đang học.
- Mỗi học phần có điểm hệ 10, hệ 4, điểm chữ, Đạt / Không đạt.
- Mỗi học kỳ có tổng kết học kỳ và tích lũy. Đầu trang có xếp loại học lực.
- Quy tắc tính:
  - Điểm học phần chỉ tính khi đã có điểm Cuối kỳ.
  - Quy đổi: A ≥ 8.5 … F < 4. Đạt từ 4.0.
  - Điểm TB tính theo tín chỉ.

| | Vị trí code |
|---|---|
| Cột điểm & hệ số | [shared/src/types.ts](shared/src/types.ts) (`GRADE_TYPES`, `GRADE_WEIGHTS`) |
| Quy đổi & tính điểm | [shared/src/transcript.ts](shared/src/transcript.ts) |
| Business logic | [server/src/services/gradeService.ts](server/src/services/gradeService.ts) (lưu bảng điểm) · [server/src/services/transcriptService.ts](server/src/services/transcriptService.ts) (bảng điểm SV) |
| API `/api/grades` (`/bulk`, `/transcript`) | `gradesRouter` trong [server/src/routes/learning.ts](server/src/routes/learning.ts) |
| Giao diện | [client/src/pages/shared/GradesPage.tsx](client/src/pages/shared/GradesPage.tsx) · [client/src/pages/student/MyGradesPage.tsx](client/src/pages/student/MyGradesPage.tsx) |

### 4.10 Thông báo

Giáo viên gửi thông báo tới lớp học phần mình dạy. Sinh viên xem thông báo của các lớp học phần đang học.
Admin không có quyền dùng module này (đã gỡ khỏi Admin theo yêu cầu).

Code: [server/src/routes/notifications.ts](server/src/routes/notifications.ts) · [client/src/pages/shared/NotificationsPage.tsx](client/src/pages/shared/NotificationsPage.tsx).

### 4.11 Năm học & học kỳ (chỉ đọc)

Module quản lý năm học / học kỳ đã gỡ khỏi Admin, chỉ còn API đọc (`/api/academic-years`).
Năm học và học kỳ hiện tại được **tính theo ngày hôm nay**, xem `currentYear()` / `currentTerm()` trong [server/src/scope.ts](server/src/scope.ts).

---

## 5. Dữ liệu & migration

- Dữ liệu được nạp từ `server/data/db.json` vào bộ nhớ khi server khởi động, ghi lại file sau mỗi thao tác thành công.
- Dữ liệu mẫu ban đầu (schema v1) được tạo trong `seed` của [server/src/db.ts](server/src/db.ts).
- Mỗi thay đổi cấu trúc dữ liệu là **một migration mới** trong [server/src/migrations.ts](server/src/migrations.ts).
  Migration chạy đúng một lần, theo thứ tự version, và ghi `_meta.schemaVersion` vào file.

| Version | Nội dung |
|---|---|
| v2 | Hồ sơ & tài khoản sinh viên |
| v3 | Bỏ khối lớp phổ thông, chuyển sang lớp CĐ/ĐH |
| v4 | Hồ sơ & tài khoản giáo viên |
| v5 | Lớp học phần: môn + học kỳ + thời gian học |
| v6 | Mã môn chuẩn CĐ/ĐH, số tín chỉ |
| v7 | Thời khóa biểu theo buổi học (tiết bắt đầu + số tiết) |
| v8 | Bỏ năm học 2025 - 2026 |
| v9 – v11 | Tách lớp học chung / lớp học phần, tính lại ngành / khóa từ mã lớp |
| v12 | Bỏ hệ đào tạo (Cao đẳng / Đại học) |
| v13 | Lớp học phần quản lý sinh viên trực tiếp (`studentIds`) |
| v14 | Cột điểm Chuyên cần / Định kỳ thay cho Miệng / 15 phút |
| v15 | Điểm danh theo buổi học (bỏ bản ghi không khớp lịch, tạo dữ liệu mẫu) |
| v16 – v17 | Điểm số theo lớp học phần (`Grade.classId`), điểm mẫu cho lớp đã bắt đầu |

> Đổi cấu trúc dữ liệu thì **thêm migration mới**, không sửa migration cũ: file `db.json` của người khác đã chạy migration cũ rồi.

---

## 6. Thêm một module mới

1. **shared:** khai báo kiểu, hằng số, validate trong một file mới (`shared/src/<module>.ts`), export ở `index.ts`.
   Thêm quyền vào `PERMISSIONS` và `ROLE_PERMISSIONS` nếu cần.
2. **server:** thêm collection vào `db` ([db.ts](server/src/db.ts)), nếu cần thì viết migration.
   Viết business logic ở `services/<module>Service.ts`, route ở `routes/` (chỉ kiểm tra quyền + gọi service), gắn router trong [index.ts](server/src/index.ts).
   CRUD đơn giản có thể dùng `createCrudRouter` ([crud.ts](server/src/crud.ts)).
3. **client:** tạo trang trong `pages/<role>/`, thêm mục vào `NAVIGATION` ([routes.tsx](client/src/routes.tsx)).
   Trang danh sách đơn giản có thể dùng `ResourcePage`.
4. Chạy `npm run typecheck`, rồi mở trình duyệt kiểm tra đủ các vai trò liên quan.

---

## 7. Roadmap

### Đã hoàn thành

- [x] Khung dự án: monorepo TypeScript, JWT, phân quyền 3 vai trò, sidebar theo vai trò, responsive
- [x] Quản lý sinh viên, giáo viên (hồ sơ, tài khoản, Excel, thao tác hàng loạt, lịch sử lớp)
- [x] Lớp học phần + lớp học chung, thêm / xóa sinh viên, trạng thái lớp và khóa
- [x] Môn học chuẩn CĐ/ĐH, tín chỉ
- [x] Thời khóa biểu theo buổi học, kiểm tra trùng lịch lớp / GV / sinh viên, xem theo tuần có ngày
- [x] Điểm danh theo buổi học, báo cáo chuyên cần sinh viên, điều kiện dự thi
- [x] Nhập điểm theo lớp học phần, bảng điểm hệ 10 / hệ 4 / điểm chữ, điểm tích lũy

### Tiếp theo (đề xuất)

**Giai đoạn 1 — Hoàn thiện nghiệp vụ**
- [ ] **Phòng học**: thêm phòng vào buổi học, kiểm tra trùng phòng, hiển thị trên thời khóa biểu và chuyên cần
- [ ] **Điểm rèn luyện** theo học kỳ (bảng điểm hiện chưa có)
- [ ] **Khóa bảng điểm** sau khi giáo viên nộp; admin mở lại khi cần
- [ ] **Học lại / cải thiện điểm**: tính điểm tích lũy theo lần học cao nhất
- [ ] Cập nhật dữ liệu mẫu các khóa mới (K19–K21 đều đã kết thúc khóa tính đến 12/2026)
- [ ] Quản lý năm học & học kỳ (hiện chỉ đọc)

**Giai đoạn 2 — Hạ tầng**
- [ ] Chuyển `db.json` sang database thật (ví dụ PostgreSQL + Prisma). Lớp `services/` đã tách sẵn nên chủ yếu thay phần truy cập dữ liệu
- [ ] Đưa cấu hình (JWT secret, cổng, đường dẫn dữ liệu) vào biến môi trường
- [ ] Kiểm thử tự động: unit test cho `shared/` và `services/`, e2e cho các luồng chính
- [ ] Quản lý mã nguồn bằng Git + CI (typecheck, test)

**Giai đoạn 3 — Mở rộng**
- [ ] Sinh viên tự đăng ký học phần (hiện admin thêm sinh viên vào lớp)
- [ ] Xuất bảng điểm / báo cáo chuyên cần ra PDF, Excel
- [ ] Thông báo tự động: cảnh báo chuyên cần, có điểm mới
- [ ] Triển khai (build client, chạy server production)
