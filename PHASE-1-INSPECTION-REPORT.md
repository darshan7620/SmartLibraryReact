# Phase 1 — Inspection & Migration Assessment

**Project:** SmartLibrary (`D:\SmartLibrary`)
**Assessment date:** 2026-12-05
**Purpose:** Establish the verified baseline of the existing Spring Boot + MySQL + React application and define a safe, phased migration to a browser-only React + Vite application backed by Local Storage.

> **Phase 1 status:** inspection only. No source, configuration, database, or backend files were modified. The only deliverable is this report. No commits or pushes were made.

---

## 1. Verified Structure & Stack

### 1.1 Repository layout

| Path | Contents | Notes |
|---|---|---|
| `frontend/` | React SPA (Vite) | Source, tests, `dist/` build output, `node_modules/` |
| `backend/` | Spring Boot REST API | Source, tests, `target/` build output, Maven `pom.xml` |
| `docs/` | Existing phase reports `PHASE-1-REPORT.md` … `PHASE-8-REPORT.md` | Historical build documentation |
| `README.md` | Project overview, API/role/business-rule documentation | Authoritative but some counts are now stale (see §9) |
| `.project`, `.settings/` | Eclipse/IDE metadata | Not application code |
| `lint.out` | Captured ESLint output | 0 errors, 1 warning |
| `.gitignore` | Ignore rules | Present but untracked |

**Git state:** the repository has one commit (`217b852 first commit`) containing only `README.md`. All application directories and generated artifacts are currently untracked. This assessment did not alter that state.

### 1.2 Frontend stack (verified from `frontend/package.json`, `vite.config.js`, `vitest.config.js`)

| Item | Verified value |
|---|---|
| UI library | React `19.3.0`, React DOM `19.3.0` |
| Routing | `react-router-dom` `7.18.4` |
| HTTP client | `axios` `1.20.0` |
| Build tool | Vite `8.3.4` with `@vitejs/plugin-react` `6.1.2` |
| Test runner | Vitest `5.0.4`, jsdom `30.1.2` |
| Test utilities | Testing Library React `16.3.3`, user-event `14.6.7`, jest-dom `7.0.1` |
| Linting | ESLint `9.39.5`, react-hooks `5.2.0`, react-refresh `0.4.26` |
| Language | JavaScript / JSX only — **no TypeScript** |
| Entry point | `frontend/src/main.jsx` → `App.jsx` → `routes/AppRoutes.jsx` |
| API base URL | `VITE_API_BASE_URL`, fallback `http://localhost:8080/api/v1` |
| Styling | Hand-written CSS (no Tailwind/CSS framework) |
| State management | React Context + local component state (no Redux/Zustand) |

### 1.3 Backend stack (verified from `backend/pom.xml`)

| Item | Verified value |
|---|---|
| Framework | Spring Boot parent `4.1.1` |
| Java | `21` (local runtime `21.0.12`) |
| Build tool | Maven `3.9.16` |
| Web | `spring-boot-starter-webmvc` (Spring Boot 4 naming) |
| Persistence | Spring Data JPA / Hibernate, MySQL connector |
| Validation | `spring-boot-starter-validation` (Jakarta Bean Validation) |
| Security | `spring-boot-starter-security`, stateless JWT |
| JWT | JJWT `0.12.6` (`jjwt-api`, `jjwt-impl`, `jjwt-jackson`) |
| Utilities | Lombok |
| Tests | Spring Boot test starters, MockMvc, AssertJ, H2 (test only), Spring Security Test |
| Runtime port | `8080` |

### 1.4 Database and configuration

- Target database: MySQL 8 (`jdbc:mysql://localhost:3306/smart_library`).
- `spring.jpa.hibernate.ddl-auto=update` in the main profile; **no Flyway/Liquibase migrations exist**. The schema is generated from JPA entities.
- Tests use H2 in MySQL compatibility mode with `ddl-auto=create-drop`.
- Configuration is environment-driven: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRATION_MS`, `BCRYPT_STRENGTH`, `CORS_ALLOWED_ORIGINS`, `LOAN_DURATION_DAYS`, `FINE_DAILY_RATE`, `RESERVATION_HOLD_HOURS`, `LIBRARY_SEED_ENABLED`.
- Defaults in code: 14-day loans, `0.50` per overdue day, 48-hour reservation holds, seeding **off**.

### 1.5 Build artifacts observed

- `backend/target/smart-library-backend-0.1.0.jar` (last built 2026-10-17).
- `backend/target/surefire-reports/` — 29 suites.
- `frontend/dist/` — production build output (last built 2026-10-17).
- Existing `lint.out` — 0 errors, 1 `react-refresh/only-export-components` warning in `AuthContext.jsx`.

### 1.6 What the migration must ultimately remove

Spring Boot, Java, Maven, MySQL, JPA/Hibernate, Spring Security/JWT, backend REST APIs, Axios, CORS configuration, and all runtime dependency on a server. The React UI, routes, role model, business rules, and seed dataset must be preserved.

---

## 2. Modules & Features

### 2.1 User-facing modules

| Area | Features |
|---|---|
| Public site | Landing page, feature section, catalogue search/browse by title/author/ISBN, paginated book grid, book detail, copy availability for signed-in users, member registration, member sign-in, librarian sign-in, administrator sign-in |
| Member portal | Overview statistics (active loans, overdue, active reservations, outstanding fines), my loans, my reservations with cancel, my book requests and outcomes, my fines |
| Librarian console | Overview statistics, circulation (issue/return), overdue loans, book CRUD, physical copy CRUD, category CRUD, book-request approval/rejection, reservation queue management (mark ready, fulfill), fine payment/waiver, user management (members and staff) |
| Administrator console | Library-wide dashboard metrics, all librarian operations, separate student management, separate librarian/administrator account management, role-specific sign-in portal |

### 2.2 Functional domains

1. **Identity & access** — registration, login, current-user lookup, roles (`MEMBER`, `LIBRARIAN`, `ADMIN`), portal-specific login, route guards, ownership rules.
2. **Catalogue** — books, categories, search, pagination, sorting.
3. **Inventory** — physical copies and copy statuses.
4. **Circulation** — loans, due dates, returns, dynamic overdue state, fines.
5. **Requests** — member book requests and staff decisions; approval issues a loan atomically.
6. **Reservations** — FIFO queue, hold expiry, cancellation, ready/fulfill lifecycle.
7. **Finance** — fine assessment on late return, payment/waiver bookkeeping.
8. **Reporting** — database-derived dashboard statistics.
9. **Demo data** — opt-in, idempotent seed dataset.

### 2.3 Frontend architecture as it exists

```
main.jsx
  └─ App.jsx
       ├─ AuthProvider (JWT session in localStorage)
       └─ AppRoutes
            ├─ Layout (public Navbar + Footer)
            ├─ RequireRole → DashboardLayout (member / librarian / admin)
            └─ pages/* (feature screens)

pages → api/*.js (Axios) → backend REST API
pages → hooks/useApiResource.js (loading/error/reload)
pages → components/ui/* (presentation)
```

Reusable UI components: `Alert`, `AsyncSection`, `ConfirmDialog`, `DataTable`, `EmptyState`, `FormField`, `Modal`, `PageHeader`, `Pagination`, `Spinner`, `StatCard`, `StatusBadge`. Shared utilities: `formatDate/formatDateTime/formatCurrency/formatLabel/formatCount`, `getErrorMessage/getFieldErrors`.

### 2.4 Verified route map

**Public**
- `/` — home
- `/catalog` — catalogue
- `/catalog/:bookId` — book detail
- `/login` — member sign-in
- `/admin/login` — administrator portal
- `/librarian/login` — librarian portal
- `/register` — member registration
- `/forbidden`, `*` — error pages

**Member (role `MEMBER`)**
- `/dashboard`
- `/dashboard/loans`
- `/dashboard/reservations`
- `/dashboard/requests`
- `/dashboard/fines`

**Librarian (roles `LIBRARIAN`, `ADMIN`)**
- `/librarian/dashboard`
- `/librarian/circulation`
- `/librarian/overdue`
- `/librarian/books`
- `/librarian/book-copies`
- `/librarian/categories`
- `/librarian/requests`
- `/librarian/reservations`
- `/librarian/fines`
- `/librarian/users`

**Administrator (role `ADMIN`)**
- `/admin/dashboard`
- `/admin/requests`
- `/admin/books`
- `/admin/book-copies`
- `/admin/categories`
- `/admin/students`
- `/admin/librarians`
- `/admin/loans`
- `/admin/overdue`
- `/admin/fines`

Admin routes reuse the librarian page components with an `eyebrow` prop and, for user management, `presetRole` / `allowedRoles` props.

---

## 3. Backend API Inventory

Base path: `/api/v1`. All payloads are JSON. Successful lists use the `PageResponse` shape:

```json
{
  "content": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "first": true,
  "last": true
}
```

Errors use `ApiError`:

```json
{
  "timestamp": "...",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/v1/...",
  "validationErrors": [{ "field": "email", "message": "must be a well-formed email address" }]
}
```

### 3.1 Authentication and health

| Method | Path | Access | Request / response | Purpose |
|---|---|---|---|---|
| POST | `/auth/register` | Public | `RegisterRequest` → `UserResponse` | Self-register a member; role forced to `MEMBER` |
| POST | `/auth/login` | Public | `LoginRequest` (`email`, `password`, optional `expectedRole`) → `AuthResponse` (`token`, `tokenType`, `expiresIn`, `user`) | Authenticate and issue JWT |
| GET | `/auth/me` | Authenticated | — → `UserResponse` | Re-validate session / current profile |
| GET | `/health` | Public | — → `HealthResponse` | Liveness check |

### 3.2 Books

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/books` | Public | Filters `title`, `author`, `isbn`; pagination/sort |
| GET | `/books/{id}` | Public | Single book |
| POST | `/books` | Staff | Create book |
| PUT | `/books/{id}` | Staff | Update book |
| DELETE | `/books/{id}` | Staff | Blocked if copies or reservations reference it |

### 3.3 Categories

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/categories` | Public | Paginated list |
| GET | `/categories/{id}` | Public | Single category |
| POST | `/categories` | Staff | Create; name unique |
| PUT | `/categories/{id}` | Staff | Update; name unique |
| DELETE | `/categories/{id}` | Staff | Blocked if books reference it |

### 3.4 Book copies

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/book-copies` | Authenticated | Filters `bookId`, `status`; pagination/sort |
| GET | `/book-copies/{id}` | Authenticated | Single copy |
| POST | `/book-copies` | Staff | Create; copy code unique |
| PUT | `/book-copies/{id}` | Staff | Update; copy code unique |
| DELETE | `/book-copies/{id}` | Staff | Blocked if loans reference it |

### 3.5 Book requests

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/book-requests` | Authenticated | Body `{ bookId }`; requester from token; `PENDING` |
| GET | `/book-requests/mine` | Authenticated | Current user's requests; optional `status` |
| GET | `/book-requests` | Staff | All requests; optional `status` |
| GET | `/book-requests/{id}` | Authenticated | Owner or staff; non-owner member gets 404 |
| POST | `/book-requests/{id}/approve` | Staff | Optional `{ bookCopyId }`; issues a loan atomically |
| POST | `/book-requests/{id}/reject` | Staff | Optional `{ note }` |

### 3.6 Loans

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/loans` | Staff | Body `{ userId, bookCopyId, dueDate? }`; issues a copy |
| POST | `/loans/{loanId}/return` | Staff | Returns copy; response `{ loan, fine }` |
| GET | `/loans/mine` | Authenticated | Current user's loans; optional `status` |
| GET | `/loans/overdue` | Staff | ACTIVE loans with due date before today |
| GET | `/loans` | Staff | Filters `status`, `userId`; pagination/sort |
| GET | `/loans/{id}` | Authenticated | Owner or staff; non-owner member gets 404 |

### 3.7 Fines

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/fines/mine` | Authenticated | Current user's fines; optional `status` |
| GET | `/fines` | Staff | All fines; optional `status` |
| GET | `/fines/{id}` | Authenticated | Owner or staff; non-owner member gets 404 |
| POST | `/fines/{id}/pay` | Staff | `UNPAID` → `PAID`; sets `paidAt` |
| POST | `/fines/{id}/waive` | Staff | `UNPAID` → `WAIVED` |

### 3.8 Reservations

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/reservations` | Authenticated | Body `{ bookId }`; member from token |
| GET | `/reservations/mine` | Authenticated | Current user's reservations; optional `status` |
| GET | `/reservations` | Staff | All reservations; optional `status` |
| GET | `/reservations/{id}` | Authenticated | Owner or staff; non-owner member gets 404 |
| POST | `/reservations/{id}/cancel` | Authenticated | Owner or staff; active reservations only |
| POST | `/reservations/{id}/ready` | Staff | `WAITING` → `READY_FOR_PICKUP`, resets hold |
| POST | `/reservations/{id}/fulfill` | Staff | Active → `FULFILLED` |

### 3.9 Users

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/users` | Staff | Create user; admin required for privileged roles |
| GET | `/users` | Staff | Filters `role`, `search`; pagination/sort |
| GET | `/users/{id}` | Staff | Single user |
| PUT | `/users/{id}` | Staff | Update; no password change |
| DELETE | `/users/{id}` | Staff | Blocked by loans/reservations/book requests; admin required for privileged accounts |

### 3.10 Dashboard

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/dashboard/stats` | Staff | Database-derived aggregate metrics |

### 3.11 Pagination and sorting conventions

- Query parameters: `page` (0-based), `size` (default 20), `sort=field,asc|desc`.
- Controllers use `@PageableDefault` where applicable.
- The frontend relies on `content`, `page`, `totalPages`, `totalElements`, and stable sorting by fields such as `title`, `fullName`, `id`, `copyCode`, `dueDate`.
- Count-only dashboard widgets request `size=1` and read `totalElements`.

---

## 4. Database Tables & Relationships

All entities use `@Version` optimistic locking and `IDENTITY` numeric primary keys. The schema is generated by Hibernate; there is no migration tooling.

### 4.1 Tables

| Table | Columns / constraints |
|---|---|
| `users` | `id` PK; `version`; `full_name` ≤120 NOT NULL; `email` ≤180 NOT NULL **UNIQUE (`uk_users_email`)**; `password` ≤255 NOT NULL (BCrypt hash); `phone_number` ≤30; `role` enum string ≤20 NOT NULL; `active` boolean NOT NULL default true; `created_at` NOT NULL |
| `categories` | `id` PK; `version`; `name` ≤100 NOT NULL **UNIQUE (`uk_categories_name`)**; `description` ≤500; `created_at` NOT NULL |
| `books` | `id` PK; `version`; `isbn` ≤20 NOT NULL **UNIQUE (`uk_books_isbn`)**; `title` ≤255 NOT NULL; `author` ≤180 NOT NULL; `publisher` ≤180; `publication_year` 1450–2100; `description` ≤1000; `category_id` FK → `categories`; `created_at`/`updated_at` NOT NULL. Indexes on title, author, category |
| `book_copies` | `id` PK; `version`; `copy_code` ≤50 NOT NULL **UNIQUE (`uk_book_copies_copy_code`)**; `book_id` FK → `books` NOT NULL; `status` enum string ≤20 NOT NULL; `acquired_at`. Index `(book_id, status)` |
| `loans` | `id` PK; `version`; `user_id` FK → `users` NOT NULL; `book_copy_id` FK → `book_copies` NOT NULL; `issue_date` NOT NULL; `due_date` NOT NULL; `return_date`; `status` enum string ≤20 NOT NULL; `created_at` NOT NULL. Indexes on `(user_id,status)`, `book_copy_id`, `(status,due_date)` |
| `book_requests` | `id` PK; `version`; `user_id` FK → `users` NOT NULL; `book_id` FK → `books` NOT NULL; `status` enum string ≤30 NOT NULL; `requested_at` NOT NULL; `decided_at`; `decided_by_id` FK → `users`; `decision_note` ≤500; `loan_id` FK → `loans`. Indexes on `(user_id,status)`, `(book_id,status)`, `status` |
| `reservations` | `id` PK; `version`; `user_id` FK → `users` NOT NULL; `book_id` FK → `books` NOT NULL; `reservation_date` NOT NULL; `status` enum string ≤30 NOT NULL; `queue_position` positive integer; `expires_at`. Indexes on `(user_id,status)`, `book_id` |
| `fines` | `id` PK; `version`; `loan_id` FK → `loans` NOT NULL **UNIQUE** (one fine per loan); `amount` decimal(12,2) NOT NULL ≥0; `status` enum string ≤20 NOT NULL; `assessed_at` NOT NULL; `paid_at` |

### 4.2 Enumerations

| Enum | Values |
|---|---|
| `Role` | `MEMBER`, `LIBRARIAN`, `ADMIN` |
| `BookCopyStatus` | `AVAILABLE`, `LOANED`, `RESERVED`, `MAINTENANCE`, `LOST` |
| `BookRequestStatus` | `PENDING`, `APPROVED`, `REJECTED` |
| `LoanStatus` | `ACTIVE`, `RETURNED`, `OVERDUE` |
| `ReservationStatus` | `WAITING`, `READY_FOR_PICKUP`, `FULFILLED`, `CANCELLED`, `EXPIRED` |
| `FineStatus` | `UNPAID`, `PAID`, `WAIVED` |

> `LoanStatus.OVERDUE` exists but the service persists active loans as `ACTIVE` and derives `overdue`/`daysOverdue` at read time. `ReservationStatus.EXPIRED` is likewise derived as `effectiveStatus`, not persisted automatically.

### 4.3 Relationships

- `User` 1 → N `Loan` (borrower).
- `User` 1 → N `BookRequest` (requester) and 1 → N `BookRequest` (decider via `decided_by_id`).
- `User` 1 → N `Reservation`.
- `Book` 1 → N `BookCopy`.
- `Book` 1 → N `BookRequest`.
- `Book` 1 → N `Reservation`.
- `BookCopy` 1 → N `Loan` (application-enforced: at most one `ACTIVE` loan per copy).
- `Loan` 1 → 1 `Fine`.
- `BookRequest` N → 1 `Loan` when approved (nullable until then).
- `Category` 1 → N `Book`.

### 4.4 Referential-integrity rules

Deletes are refused with `409 Conflict` when depended upon:

- Category with books.
- Book with copies or reservations.
- Book copy with loans.
- User with loans, reservations, or book requests.

There are no database cascade deletes in the application services.

---

## 5. Authentication & Authorization Flow

### 5.1 Registration

1. Frontend `POST /auth/register` with `fullName`, `email`, `password`, optional `phoneNumber`.
2. Backend validates: full name required ≤120; valid email ≤180; password 8–100; phone ≤30; email unique.
3. Password is hashed with BCrypt; role is always forced to `MEMBER`; `active = true`.
4. Response is a safe `UserResponse` (never includes the password). **No token is returned**; the frontend redirects to `/login`.

### 5.2 Login

1. `POST /auth/login` with `email`, `password`, and optionally `expectedRole`.
2. Spring `AuthenticationManager` verifies the BCrypt password and that the account is active.
3. Invalid credentials → `401` with the deliberately generic message `"Invalid email or password"`.
4. If `expectedRole` is present (portal login pages), the **persisted user role** is compared to it:
   - Unknown role string → `400`.
   - Valid credentials but wrong portal → `403 RoleMismatchException` with an explicit message telling the user which portal to use.
5. A signed HMAC JWT is issued with subject = email, claims `uid` and `role`, default expiry 1 hour.
6. Response: `{ token, tokenType: "Bearer", expiresIn, user }`.

### 5.3 Token/session handling in the current frontend

- Session persisted in `localStorage` under **`smartlibrary.auth`** as `{ token, user }`.
- Axios request interceptor reads the token and sends `Authorization: Bearer <token>`.
- On startup `AuthContext` calls `GET /auth/me` to re-validate; failure clears the session.
- Any protected request returning `401` triggers a global unauthorized handler that clears the session. Login/register requests are excluded to avoid loops.
- Route guards (`RequireAuth`, `RequireRole`) are **UX only**; the backend is the authority.

### 5.4 Backend authorization matrix

Security is stateless and method-aware (`SecurityConfig`).

| Resource / operation | Anonymous | Member | Staff (`LIBRARIAN`/`ADMIN`) |
|---|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET /health` | ✅ | ✅ | ✅ |
| `GET /books`, `GET /books/**`, `GET /categories`, `GET /categories/**` | ✅ | ✅ | ✅ |
| Catalogue mutations (`POST/PUT/DELETE` books, categories) | ❌ | ❌ | ✅ |
| `GET /book-copies`, `GET /book-copies/**` | ❌ | ✅ | ✅ |
| Book-copy mutations | ❌ | ❌ | ✅ |
| `POST /book-requests`, `GET /book-requests/mine`, `GET /book-requests/{id}` | ❌ | ✅ (own) | ✅ |
| `GET /book-requests`, approve/reject | ❌ | ❌ | ✅ |
| `POST /loans`, `POST /loans/{id}/return` | ❌ | ❌ | ✅ |
| `GET /loans/mine`, `GET /loans/{id}` | ❌ | ✅ (own) | ✅ |
| `GET /loans`, `GET /loans/overdue` | ❌ | ❌ | ✅ |
| `GET /fines/mine`, `GET /fines/{id}` | ❌ | ✅ (own) | ✅ |
| `GET /fines`, pay/waive | ❌ | ❌ | ✅ |
| `POST /reservations`, `GET /reservations/mine`, `GET /reservations/{id}`, cancel | ❌ | ✅ (own) | ✅ |
| `GET /reservations`, ready, fulfill | ❌ | ❌ | ✅ |
| All `/users/**` | ❌ | ❌ | ✅ |
| `GET /dashboard/stats` | ❌ | ❌ | ✅ |
| `GET /auth/me` | ❌ | ✅ | ✅ |

Additional backend rules:

- **Ownership scoping:** members reading another member's loan, fine, reservation, or book request receive **404**, not 403, to avoid revealing existence. Staff can read all.
- **Privilege escalation guard:** only `ADMIN` may create, update, or delete an account whose current role or target role is `LIBRARIAN` or `ADMIN`. Staff can manage members.
- **CORS:** allowed origin defaults to `http://localhost:5173`; credentials disabled; `Authorization`/`Content-Type` allowed.
- **Password exposure:** the hash is never serialized into API responses.

### 5.5 Portal behavior in the UI

- `/login` is the member sign-in and does not send `expectedRole`.
- `/admin/login` and `/librarian/login` send `expectedRole` and redirect to the matching dashboard.
- If a user already signed in with a different role opens a portal page, the page shows an informational block and asks them to sign out rather than submitting credentials.
- `RequireRole` redirects unauthenticated users to the appropriate portal login and authenticated users without the role to `/forbidden`.

---

## 6. Business Rules & Validations

### 6.1 Overdue and fine policy (single source: `FinePolicy`)

- A loan is **overdue** when it is unreturned (`ACTIVE`) and `dueDate` is **strictly before** the reference date. A loan due today is not overdue.
- `overdueDays = max(ChronoUnit.DAYS.between(dueDate, referenceDate), 0)` — whole calendar days only.
- `fine = overdueDays × dailyRate`, rounded `HALF_UP` to 2 decimals, never negative.
- Default `dailyRate = 0.50`; configurable via `FINE_DAILY_RATE`.
- Overdue is **derived at read time** by `LoanMapper` (`overdue`, `daysOverdue`) and by the overdue list query; persisted statuses do not need to be refreshed.

### 6.2 Loan issuance

`POST /loans` (staff), one transaction:

1. Resolve borrower; reject missing or inactive user.
2. Lock the copy row; reject missing copy.
3. Copy must be `AVAILABLE`.
4. Copy must not already have an `ACTIVE` loan.
5. `issueDate = today`; `dueDate = supplied dueDate` or `today + 14 days` (configurable).
6. Supplied due date must be strictly after the issue date.
7. Create `Loan` with `status = ACTIVE`; set copy to `LOANED`.

### 6.3 Loan return

`POST /loans/{id}/return` (staff), one transaction:

1. Lock the loan; reject missing.
2. Reject if already `RETURNED`; only `ACTIVE` or `OVERDUE` may be returned.
3. `returnDate = today`; loan status → `RETURNED`.
4. Assess fine:
   - `overdueDays = days between dueDate and returnDate`, floored at 0.
   - If `> 0`, amount = days × rate, status `UNPAID`, `assessedAt = now`.
   - Existing fine: `UNPAID` is refreshed; `PAID`/`WAIVED` are never overwritten.
5. Copy → `AVAILABLE`.
6. Response `{ loan, fine }`, where `fine` is `null` for on-time returns.

### 6.4 Fine lifecycle

- Fines are created **only** by the return workflow.
- Allowed transitions: `UNPAID → PAID` (sets `paidAt`) and `UNPAID → WAIVED`.
- Any other source state → `409 Conflict`.
- Fine amounts are never edited by the fine service.
- Marking paid is bookkeeping only; no payment gateway exists.

### 6.5 Reservations

- Creation requires the authenticated user and a locked, existing book.
- A member may hold only one **active** reservation (`WAITING` or `READY_FOR_PICKUP`, non-expired) for the same book.
- Queue position = `max(active queue positions for the book) + 1`.
- New reservation: `WAITING`, `reservationDate = now`, `expiresAt = now + 48h` (configurable).
- Reservations are allowed even when copies are currently available; this is a queue, not a copy hold.
- `effectiveStatus` becomes `EXPIRED` when a `WAITING`/`READY_FOR_PICKUP` reservation's `expiresAt` is strictly before now. No background job is required.
- Cancel: only effective `WAITING`/`READY_FOR_PICKUP`; terminal/expired reservations → `409`.
- Mark ready: only effective `WAITING`; sets `READY_FOR_PICKUP` and resets `expiresAt = now + 48h`.
- Fulfill: effective `WAITING`/`READY_FOR_PICKUP` → `FULFILLED`; this is an explicit staff action and **does not** issue a loan or change a copy.
- Members may only see/manage their own; non-owners receive 404.

### 6.6 Book requests

- Creation: authenticated user, active account, locked book; one `PENDING` request per user+book.
- Created as `PENDING` with `requestedAt = now`.
- Approve:
  - Request must be `PENDING` (locked); otherwise `409`.
  - Copy selection: supplied `bookCopyId` must belong to the requested book; otherwise the first `AVAILABLE` copy is used; none → `409`.
  - Delegates to `LoanService.issue`, so all loan rules apply (active borrower, copy availability, no active loan, default 14-day due date).
  - Sets `APPROVED`, `decidedAt`, `decidedBy`, and links the created `loan_id` — all in the same transaction.
- Reject: `PENDING` only; sets `REJECTED`, `decidedAt`, `decidedBy`, optional note ≤500.
- Both decisions are terminal; re-deciding → `409`.
- Members see only their own; non-owner gets 404. Staff see all.

### 6.7 Catalogue rules

- Book ISBN unique; category name unique; copy code unique.
- Book update cannot collide with another book's ISBN; category update cannot collide with another category's name; copy update cannot collide with another copy's code.
- Publication year, when supplied, must be 1450–2100.
- Deleting a category/book/copy is guarded by references (see §4.4).
- Search is by optional `title`, `author`, `isbn`; blank values are treated as absent.

### 6.8 User administration

- Create requires full name, valid unique email, password 8–100, role; `active` defaults true.
- Update excludes password entirely; full name, email, phone, role, active.
- Email uniqueness is enforced on create and update.
- Delete is guarded by loans, reservations, and book requests.
- Privileged accounts (librarian/admin) are admin-managed only, as described in §5.4.

### 6.9 Validation summary

| DTO | Constraints |
|---|---|
| `RegisterRequest` | `fullName` @NotBlank ≤120; `email` @NotBlank @Email ≤180; `password` @NotBlank 8–100; `phoneNumber` ≤30 |
| `LoginRequest` | `email` @NotBlank @Email; `password` @NotBlank; `expectedRole` optional string |
| `BookRequest` (book payload) | `isbn` @NotBlank ≤20; `title` @NotBlank ≤255; `author` @NotBlank ≤180; `publisher` ≤180; `publicationYear` 1450–2100; `description` ≤1000; `categoryId` optional |
| `BookCopyRequest` | `copyCode` @NotBlank ≤50; `bookId` @NotNull; `status` @NotNull enum |
| `CategoryRequest` | `name` @NotBlank ≤100; `description` ≤500 |
| `LoanIssueRequest` | `userId` @NotNull; `bookCopyId` @NotNull; `dueDate` optional |
| `BookRequestCreateRequest` | `bookId` @NotNull |
| `BookRequestRejectRequest` | `note` ≤500 |
| `BookRequestApproveRequest` | `bookCopyId` optional |
| `ReservationRequest` | `bookId` @NotNull |
| `UserCreateRequest` | `fullName` @NotBlank ≤120; `email` @NotBlank @Email ≤180; `password` @NotBlank 8–100; `phoneNumber` ≤30; `role` @NotNull; `active` optional |
| `UserUpdateRequest` | `fullName` @NotBlank ≤120; `email` @NotBlank @Email ≤180; `phoneNumber` ≤30; `role` @NotNull; `active` optional |

Frontend validation mirrors the important cases: required fields, email pattern, password length, password confirmation, and create-user password length. Server-side field errors are mapped through `validationErrors` into per-field form messages.

### 6.10 Error semantics

| Status | Meaning in this app |
|---|---|
| 400 | Bean-validation failure, malformed JSON, invalid query value, unknown reference, bad due date / unknown portal role |
| 401 | Missing/invalid credentials or token |
| 403 | Role not allowed, portal role mismatch, privileged-account operation by non-admin |
| 404 | Missing resource, or member requesting another member's record |
| 409 | Duplicate resource, delete blocked by references, invalid state transition, concurrent modification/lock |
| 405 / 415 | Wrong HTTP method / media type |
| 500 | Unexpected server failure (generic message only) |

---

## 7. Seed Data

### 7.1 Activation and behavior

- Bean is created only when `library.seed.enabled=true` (e.g. `LIBRARY_SEED_ENABLED=true`); **off by default**, including production and tests.
- Runs once at application startup as an `ApplicationRunner` inside one transaction.
- **Idempotent:** keyed on natural identifiers — email, category name, ISBN, copy code, loan borrower+copy, fine loan id, reservation user+book, request user+book. Existing rows are skipped, never modified or deleted.
- Dates are relative to the application `Clock`, so the dataset stays plausible on any run.
- All passwords are BCrypt-hashed on write; the demo password is **`Demo123!`**.

### 7.2 Accounts (15)

| Role | Name | Email |
|---|---|---|
| ADMIN | Priya Raman | `demo.admin@example.com` |
| LIBRARIAN | Olivia Bennett | `demo.librarian1@example.com` |
| LIBRARIAN | Marcus Reed | `demo.librarian2@example.com` |
| MEMBER | Ava Mitchell | `demo.member01@example.com` |
| MEMBER | Noah Patel | `demo.member02@example.com` |
| MEMBER | Mia Kowalski | `demo.member03@example.com` |
| MEMBER | Ethan Berg | `demo.member04@example.com` |
| MEMBER | Sofia Alvarez | `demo.member05@example.com` |
| MEMBER | Liam O'Connor | `demo.member06@example.com` |
| MEMBER | Chloe Nakamura | `demo.member07@example.com` |
| MEMBER | Mason Delgado | `demo.member08@example.com` |
| MEMBER | Isabella Novak | `demo.member09@example.com` |
| MEMBER | Lucas Ferreira | `demo.member10@example.com` |
| MEMBER | Harper Lindqvist | `demo.member11@example.com` |
| MEMBER | Elijah Amin | `demo.member12@example.com` |

### 7.3 Catalogue (12 categories, 50 books, 173 copies)

Categories: Fiction, Science Fiction, Fantasy, Mystery & Thriller, Romance, History, Science & Technology, Computers & Programming, Business & Economics, Self-Help, Biography, Children's Literature.

Books are recognisable published titles (e.g. *To Kill a Mockingbird*, *1984*, *Dune*, *The Hobbit*, *The Lean Startup*) with fictional generated, checksum-valid ISBN-13 values. Copy counts per book follow `2 + ((bookNumber - 1) % 4)` → 2, 3, 4, or 5 copies. Copy codes are `COPY-<book 3 digits>-<copy 2 digits>`.

- Total physical copies: **173** (12 full cycles of 2+3+4+5 = 168, plus two books with 2 and 3).
- Special-status copies: **9**
  - `RESERVED`: 2 (`COPY-007-02`, `COPY-029-02`)
  - `MAINTENANCE`: 4 (`COPY-020-02`, `COPY-042-03`, `COPY-048-04`, `COPY-006-03`)
  - `LOST`: 3 (`COPY-034-03`, `COPY-045-02`, `COPY-028-05`)

### 7.4 Loans (40) and fines (10)

| Kind | Count | Behavior |
|---|---|---|
| Current active | 10 | Not yet due; copy `LOANED` |
| Active overdue | 6 | Past due, unreturned; reported overdue dynamically |
| Returned on time | 14 | `RETURNED`; no fine |
| Returned late | 10 | `RETURNED`; fine assessed by policy |

Late-return fines: 4 `UNPAID`, 4 `PAID`, 2 `WAIVED`. Fine amounts are computed from `overdueDays × dailyRate`, not hard-coded.

### 7.5 Reservations (24)

| Effective/kind | Count |
|---|---|
| `FULFILLED` | 6 |
| `CANCELLED` | 6 |
| `WAITING` (expired) | 3 |
| `WAITING` (active) | 7 |
| `READY_FOR_PICKUP` | 2 |

Queue positions are assigned per book and continue after terminal/expired entries, matching the service's `max + 1` rule. No member has two reservations for the same book.

### 7.6 Book requests (13)

| Status | Count | Notes |
|---|---|---|
| `PENDING` | 7 | Awaiting staff decision |
| `APPROVED` | 3 | Linked to an existing loan for the same member and book |
| `REJECTED` | 3 | Carry explanatory decision notes |

### 7.7 Expected fresh-seed dashboard baseline

With default policy values (14-day loans, `0.50`/day, 48-hour holds), a fresh seed should produce approximately:

- 50 titles
- 173 copies
- 148 available copies (173 − 16 `LOANED` − 2 `RESERVED` − 4 `MAINTENANCE` − 3 `LOST`)
- 16 borrowed (`LOANED`) copies
- 12 students, 2 librarians
- 7 pending requests
- 16 active loans (10 current + 6 overdue)
- 6 overdue loans
- **$14.00** total unpaid fines

These figures are useful as parity checks when the Local Storage seed is implemented.

---

## 8. Frontend → Backend Mapping

### 8.1 Route-level mapping

| Route | Component | Guard | Backend calls |
|---|---|---|---|
| `/` | `HomePage` | Public | None (static hero/features) |
| `/catalog` | `CatalogPage` | Public | `GET /books` with `title`/`author`/`isbn`, `page`, `size=12`, `sort=title,asc` |
| `/catalog/:bookId` | `BookDetailPage` | Public (actions require auth) | `GET /books/{id}`; if authenticated `GET /book-copies?bookId=…&size=50&sort=copyCode,asc`; member actions `POST /reservations` and `POST /book-requests` |
| `/login` | `LoginPage` | Public | `POST /auth/login` (no `expectedRole`) |
| `/admin/login` | `PortalLoginPage role="ADMIN"` | Public | `POST /auth/login` with `expectedRole=ADMIN` |
| `/librarian/login` | `PortalLoginPage role="LIBRARIAN"` | Public | `POST /auth/login` with `expectedRole=LIBRARIAN` |
| `/register` | `RegisterPage` | Public | `POST /auth/register` |
| `/forbidden`, `*` | `ForbiddenPage`, `NotFoundPage` | Public | None |
| App startup | `AuthProvider` | — | `GET /auth/me` when a persisted token exists |

### 8.2 Member pages

| Route | Component | Backend calls |
|---|---|---|
| `/dashboard` | `MemberOverviewPage` | `GET /loans/mine?size=100&sort=id,desc`; `GET /reservations/mine?size=100&sort=id,desc`; `GET /fines/mine?size=100&sort=id,desc` |
| `/dashboard/loans` | `MyLoansPage` | `GET /loans/mine?status=…&page=…&size=20&sort=id,desc` |
| `/dashboard/reservations` | `MyReservationsPage` | `GET /reservations/mine?status=…&page=…&size=20&sort=id,desc`; `POST /reservations/{id}/cancel` |
| `/dashboard/requests` | `MyRequestsPage` | `GET /book-requests/mine?status=…&page=…&size=20&sort=id,desc` |
| `/dashboard/fines` | `MyFinesPage` | `GET /fines/mine?status=…&page=…&size=20&sort=id,desc` |

### 8.3 Librarian console

| Route | Component | Backend calls |
|---|---|---|
| `/librarian/dashboard` | `LibrarianOverviewPage` | `GET /books?size=1`; `GET /loans?status=ACTIVE&size=1`; `GET /loans/overdue?size=1`; `GET /reservations?size=1`; `GET /fines?status=UNPAID&size=1`; `GET /users?size=1` |
| `/librarian/circulation` | `CirculationPage` | `GET /users?size=100&sort=fullName,asc`; `GET /book-copies?status=AVAILABLE&size=100&sort=copyCode,asc`; `GET /loans?status=…&userId=…&page=…&size=20&sort=id,desc`; `POST /loans`; `POST /loans/{id}/return` |
| `/librarian/overdue` | `OverdueLoansPage` | `GET /loans/overdue?page=…&size=20&sort=dueDate,asc`; `POST /loans/{id}/return` |
| `/librarian/books` | `ManageBooksPage` | `GET /books` (paged), `GET /categories`; `POST/PUT/DELETE /books` |
| `/librarian/book-copies` | `ManageCopiesPage` | `GET /book-copies` (paged, filter status), `GET /books?size=100&sort=title,asc`; `POST/PUT/DELETE /book-copies` |
| `/librarian/categories` | `ManageCategoriesPage` | `GET /categories` (paged); `POST/PUT/DELETE /categories` |
| `/librarian/requests` | `BookRequestsPage` | `GET /book-requests?status=…&page=…&size=20`; `POST /book-requests/{id}/approve`; `POST /book-requests/{id}/reject` |
| `/librarian/reservations` | `LibrarianReservationsPage` | `GET /reservations?status=…&page=…&size=20`; `POST /reservations/{id}/ready`; `POST /reservations/{id}/fulfill` |
| `/librarian/fines` | `LibrarianFinesPage` | `GET /fines?status=…&page=…&size=20&sort=id,desc`; `POST /fines/{id}/pay`; `POST /fines/{id}/waive` |
| `/librarian/users` | `ManageUsersPage` | `GET /users?page=…&size=20&sort=fullName,asc`; `POST/PUT/DELETE /users` |

### 8.4 Administrator console

`AdminOverviewPage` (`/admin/dashboard`) calls `GET /dashboard/stats` and renders ten metrics: titles, copies, available, on loan, pending requests, active loans, overdue, outstanding fines, students, librarians.

The remaining admin routes reuse the librarian components listed above, with the same API calls:

- `/admin/requests` → `BookRequestsPage`
- `/admin/books` → `ManageBooksPage`
- `/admin/book-copies` → `ManageCopiesPage`
- `/admin/categories` → `ManageCategoriesPage`
- `/admin/students` → `ManageUsersPage presetRole="MEMBER"`
- `/admin/librarians` → `ManageUsersPage presetRole="LIBRARIAN" allowedRoles={['LIBRARIAN','ADMIN']}`
- `/admin/loans` → `CirculationPage`
- `/admin/overdue` → `OverdueLoansPage`
- `/admin/fines` → `LibrarianFinesPage`

### 8.5 API client modules to replace

| Module | Endpoints wrapped |
|---|---|
| `api/client.js` | Axios instance, base URL, bearer interceptor, 401 handler |
| `api/auth.js` | login, register, me |
| `api/books.js` | list/get/create/update/delete |
| `api/categories.js` | list/get/create/update/delete |
| `api/bookCopies.js` | list/get/create/update/delete |
| `api/bookRequests.js` | create, mine, list, get, approve, reject |
| `api/loans.js` | issue, return, mine, overdue, list, get |
| `api/fines.js` | mine, list, get, pay, waive |
| `api/reservations.js` | create, mine, list, get, cancel, ready, fulfill |
| `api/users.js` | list/get/create/update/delete |
| `api/dashboard.js` | stats |

Every one of these calls must be replaced by a service/repository call with the same response shape, or the pages must be updated consistently. The UI should not be redesigned.

### 8.6 Frontend behavior coupling to preserve

- `useApiResource` expects loaders returning promises and exposes `{ data, error, loading, reload, setData }`. Keeping service calls asynchronous minimizes page changes and preserves loading/error UX.
- `getErrorMessage` expects Axios-like errors: `error.response.data.message`, `error.response.status`, `error.response.data.validationErrors`. The local service layer should either reproduce this shape or the utility must be adapted once, centrally.
- Pages expect server-side pagination objects with `content`, `page`, `totalPages`, `totalElements`.
- Pages expect derived fields `loan.overdue`, `loan.daysOverdue`, `reservation.effectiveStatus`.
- `StatusBadge` renders the enum strings directly; the enum vocabulary must not change.
- Date-only API values (`YYYY-MM-DD`) are parsed as local dates by `formatDate` to avoid timezone shifts; Local Storage must keep date-only strings for `issueDate`, `dueDate`, `returnDate`.

---

## 9. Test & Build Status

### 9.1 Frontend — freshly verified

Executed in this phase:

```
npm test  (vitest run)
Test Files  18 passed (18)
Tests       78 passed (78)
Duration    11.36s
```

This is **ahead of** the figures quoted in `README.md` (17 files / 68 tests), so the README counts are stale. Lint output (`lint.out`) reports **0 errors, 1 warning**: `react-refresh/only-export-components` in `AuthContext.jsx` (the file exports both the provider component and the `useAuth` hook). This warning is cosmetic.

### 9.2 Backend — existing recorded results

The existing Surefire reports (last run 2026-10-17) cover **29 suites, 222 tests, 0 failures, 0 errors, 6 skipped**. The only skipped suite is `MySqlIntegrationTest` (6 tests), which is disabled unless `PHASE7_MYSQL_URL` is set and normally runs on H2 in MySQL mode.

Test coverage groups:

- API/controller: auth, authorization matrix, books, book copies, book requests, categories, CORS, dashboard, error handling, fines, fine transitions, health (two styles), loans, loan returns, loan workflow consistency, overdue loans, reservations, reservation workflow, users.
- DTO validation.
- Repository constraints, persistence, repository discovery.
- Service policy: fine policy, fixed-clock loan policy, loan concurrency.
- Application context load.
- MySQL integration (conditional).

> These backend tests were **not re-executed** during this read-only inspection; the numbers come from the existing `backend/target/surefire-reports/` artifacts. The current source tree is the one those reports were generated from (no source edits were made in Phase 1). A fresh `mvn test` should be a Phase 2 entry check.

### 9.3 Build artifacts

- Backend JAR: `backend/target/smart-library-backend-0.1.0.jar` (2026-10-17).
- Frontend production build: `frontend/dist/` (2026-10-17).
- Both are generated artifacts and are untracked. They should not be treated as source or committed accidentally.

### 9.4 Tests that encode migration-critical behavior

The following backend tests are especially valuable as a specification to port or replace:

- `FinePolicyTest`, `FixedClockLoanPolicyTest` — overdue/fine formulas.
- `LoanApiTest`, `LoanReturnApiTest`, `OverdueLoanApiTest`, `LoanWorkflowConsistencyTest`, `LoanConcurrencyTest` — issue/return, derived overdue, concurrency assumptions.
- `ReservationApiTest`, `ReservationWorkflowApiTest` — queue positions, expiry, transitions.
- `BookRequestApiTest` — pending/approve/reject, loan creation on approval.
- `FineApiTest`, `FineTransitionApiTest` — pay/waive only from `UNPAID`.
- `AuthorizationApiTest`, `ErrorHandlingApiTest` — role matrix, 401/403/404/409 semantics.
- `EntityConstraintsTest`, `EntityPersistenceTest` — uniqueness/reference rules.
- `DtoValidationTest` — field constraints.

Frontend tests already cover auth context/guards/token storage, API client interceptors, login/register/portal pages, catalogue, admin overview, key librarian and member pages, and format/error utilities. These will need adaptation when the API layer is replaced.

---

## 10. Phased Local Storage Roadmap

### 10.1 Target architecture

```
React pages/components (unchanged UI)
        ↓
React Context / hooks (AuthContext, resource loading, notifications)
        ↓
Service layer (business rules, transactions, DTO shaping, authorization)
        ↓
Repository interfaces (users, categories, books, copies, loans,
                       requests, reservations, fines)
        ↓
Local Storage adapter (namespaced keys, JSON, schema version, seed/init)
```

No backend, HTTP, JWT, database, or Axios in the final runtime.

### 10.2 Recommended design decisions

1. **Keep the public service API asynchronous.** Services return `Promise` values with the same DTO/`PageResponse` shapes. This lets `useApiResource` and almost all pages remain unchanged; only the `api/*` imports are swapped.
2. **Preserve response shapes exactly.** Keep field names, enum strings, `PageResponse` metadata, derived `overdue`/`daysOverdue`, and `effectiveStatus`.
3. **Keep numeric IDs and a sequence counter.** Seed records should keep stable IDs so cross-entity references remain valid; new records use `max(id) + 1` or a dedicated counter.
4. **Persist dates the same way.** `LocalDate` fields remain `YYYY-MM-DD`; `LocalDateTime`/timestamps remain ISO strings. Compute overdue/expiry at read time using a single clock utility.
5. **Version the store.** Use a top-level key such as `smartlibrary.store.v1` containing `{ schemaVersion, seedVersion, sequences, users, categories, ... }`, or one key per collection with a `meta` record. Refuse/migrate on version mismatch.
6. **Reuse the existing session key.** `smartlibrary.auth` can remain the session key, but its contents become `{ user }` (and a local session identifier/expiry if desired). Do not persist a fake JWT.
7. **Hash local passwords.** In a browser-only demo, use Web Crypto (e.g. PBKDF2-SHA-256 with a per-user salt) rather than storing plaintext. This is still not a real security boundary; document that clearly.
8. **Preserve authorization semantics in the service layer.** Route guards are UX only; services must enforce owner-only access and staff/admin operations, returning the same `404`/`403`/`409` style outcomes where the UI depends on them.
9. **Reproduce the error contract centrally.** A local `AppError` (or Axios-shaped error) with `response.data.message`, `response.status`, and `response.data.validationErrors` keeps `getErrorMessage`/`getFieldErrors` working. Alternatively, adapt those two utilities once and update tests.
10. **Single clock utility.** All “today”, “now”, expiry, and fine calculations go through one module so tests can freeze time.
11. **Seed only once.** Initialize the store from the extracted demo catalog when absent. Provide an internal versioned re-seed path for development; do not add user-facing features beyond existing behavior.
12. **Multi-tab awareness.** At minimum, re-read before writes and listen to the `storage` event to refresh the auth/session and visible data. Local Storage has no cross-tab transaction guarantee; document that limitation.
13. **No new runtime dependencies.** Implement storage, hashing, sorting, filtering, and pagination in plain JavaScript. Remove Axios in the cleanup phase.

### 10.3 Phase plan

#### Phase 2 — Data layer foundation and seed extraction

**Goal:** create the browser data model without changing any visible behavior.

- Define collection schemas, field types, enum constants, and storage keys.
- Extract the demo catalog (15 users, 12 categories, 50 books, 173 copies, 40 loans, 24 reservations, 13 requests, 10 fines) from `DemoDataCatalog`/`DemoDataSeeder` into a plain JS seed module with preserved relationships and stable IDs.
- Define repository interfaces for all eight collections.
- Define `PageResponse` and query helpers (filter, sort, paginate) matching Spring semantics.
- Add schema/seed version metadata.
- **Exit criteria:** seed module is deterministic; relationship counts match §7; no page imports changed yet; unit tests for seed integrity.

#### Phase 3 — Local Storage adapter and repository implementations

**Goal:** make persistence work entirely in the browser.

- Implement the storage adapter: JSON read/write, namespace, version check, corruption fallback, atomic-ish write ordering, quota handling.
- Implement repository implementations for users, categories, books, copies, loans, requests, reservations, fines.
- Implement ID sequences, timestamps, uniqueness checks, and reference checks.
- Implement data reset/initialization for development.
- **Exit criteria:** repositories can CRUD and query all collections; seeded store matches the baseline in §7; persistence survives reload; repository tests pass.

#### Phase 4 — Authentication and session replacement

**Goal:** remove the backend/JWT login while preserving portal UX.

- Implement local `AuthService`: register, login (with optional `expectedRole`), current user, logout.
- Hash/verify passwords with Web Crypto; enforce active accounts; preserve generic invalid-credentials behavior and portal mismatch messaging.
- Replace `AuthContext` API calls with `AuthService`; keep the `smartlibrary.auth` session concept and startup re-validation (local lookup).
- Remove token attachment/401 interceptor logic or replace with local unauthorized handling.
- Keep route guards and redirect behavior unchanged.
- **Exit criteria:** all three portals work; register/login/logout/refresh work; role mismatch behaves as before; auth tests updated and passing.

#### Phase 5 — Domain services and business-rule parity

**Goal:** port every backend rule into the service layer.

- Implement `BookService`, `CategoryService`, `BookCopyService`, `LoanService`, `FineService`, `ReservationService`, `BookRequestService`, `UserService`, `DashboardService`.
- Port the exact rules from §6: overdue/fine calculation, due-date validation, issue/return transitions, one-active-loan check, fine transitions, reservation queue/expiry/transitions, request approval/loan issuance, deletion guards, privileged-account rule, ownership scoping, pagination/sorting.
- Reproduce `400/401/403/404/409` outcomes where the UI or tests depend on them.
- Port or replace the backend unit/API tests as Vitest service tests, using a fixed clock.
- **Exit criteria:** policy tests pass; seed-derived dashboard baseline matches; conflict/validation paths return expected messages/statuses.

#### Phase 6 — Feature wiring, slice by slice

**Goal:** switch the UI from Axios modules to services with minimal component changes.

Suggested order (each slice independently verifiable):

1. Public catalogue and book detail.
2. Member dashboard, loans, reservations, requests, fines.
3. Librarian dashboard, circulation, overdue.
4. Catalogue administration (books, copies, categories).
5. Requests, reservations, fines management.
6. User administration and admin dashboard.

- Replace `api/*.js` imports with service calls; update `useApiResource` loaders only.
- Keep loading/error/empty states, tables, modals, confirmations, and messages intact.
- **Exit criteria:** every route works from seeded data; no Axios imports remain; frontend tests pass; manual smoke of all personas.

#### Phase 7 — Remove backend coupling and clean up

**Goal:** make the app fully standalone.

- Delete/replace `api/client.js` and all Axios usage; remove `axios` from `package.json`.
- Remove `VITE_API_BASE_URL`, backend proxy/CORS assumptions, and JWT/token code.
- Remove backend-only references from scripts/docs; update README and the footer text if it still claims Spring Boot.
- After explicit approval, archive or remove backend/DB assets; **do not do this before the browser-only app is verified**.
- Ensure `npm run build` produces a static bundle that runs from any static file host.
- **Exit criteria:** no network requests to `/api`; app runs with backend stopped; production build works; no backend directories required at runtime.

#### Phase 8 — Full verification and documentation

**Goal:** prove parity and leave a maintainable codebase.

- Run the full frontend test suite plus new service/repository/auth tests.
- Add an end-to-end smoke test (or scripted manual checklist) for: register, login (all portals), catalogue search, reserve, request, approve/reject, issue/return, overdue fine, pay/waive, queue ready/fulfill, CRUD, role denial, refresh persistence, multi-tab behavior.
- Verify seed reset/version behavior and corrupt-storage handling.
- Verify date/timezone edge cases (due today, due yesterday, expiry boundary).
- Update `README.md` with the browser-only architecture and accurate test counts.
- **Exit criteria:** all acceptance criteria below pass and the migration is documented.

### 10.4 Final acceptance criteria

- The app runs with `npm run dev` / a static build and **without** Java, Maven, MySQL, Spring Boot, or any backend process.
- No Axios, `fetch`, XHR, or `/api` calls exist in the runtime.
- All routes and role guards behave as before.
- Seed data and all derived dashboard figures match §7.
- Business rules in §6 are preserved, including edge cases and error semantics.
- Data persists across reloads and survives a browser restart; corrupt/missing storage initializes safely.
- Existing UI layout, labels, tables, forms, dialogs, and navigation are preserved.
- No extra user-facing features or dependencies were added.

---

## 11. Risks & Mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | **Security theater:** browser-only auth has no real trust boundary; passwords and data are user-editable in DevTools | High | High (expectations) | State clearly that this is a demo/local app; hash passwords with Web Crypto; never claim production security; keep role enforcement in services but document it as UX/data-integrity, not a security control |
| 2 | **No transactions / partial writes** across multiple Local Storage keys | Medium | High | Store related mutations in one top-level document, or write in a deterministic order with a rollback snapshot; keep operations small; validate before write |
| 3 | **Concurrent tabs overwrite each other** (lost updates) | Medium | High | Re-read before write; compare `version`; listen to `storage` events; display retry/conflict messages; document single-user assumption |
| 4 | **Business-rule drift** while porting services (overdue, fines, queue, transitions) | High | High | Port rules from §6 and the existing backend tests; use a fixed clock; build a parity checklist; compare seeded dashboard figures |
| 5 | **DTO/response-shape drift** breaks pages (`PageResponse`, `overdue`, `effectiveStatus`, `validationErrors`) | Medium | High | Define shared types/shapes up front; keep service async; adapt `getErrorMessage`/`getFieldErrors` centrally; snapshot-test key responses |
| 6 | **Authorization/ownership regressions** (member sees another member's data; staff-only mutation allowed) | Medium | High | Enforce in services, not only route guards; port `AuthorizationApiTest` scenarios; test 404-vs-403 and admin-only privileged accounts |
| 7 | **Date/timezone bugs** (date-only values shifting a day; due-today treated as overdue; expiry boundary) | High | Medium | Keep `YYYY-MM-DD` strings; one clock module; parse date-only as local dates; test due-today, due-yesterday, exact-expiry cases |
| 8 | **Pagination/sorting differences** from Spring Data | Medium | Medium | Implement page/size/sort parsing with stable tie-breakers (usually `id`); test multi-field and case behavior; keep default size 20 |
| 9 | **Seed-data drift or broken references** when extracting from Java | Medium | High | Generate/validate counts and foreign keys; deterministic IDs; integrity tests; compare against §7 baseline |
| 10 | **Local Storage quota/performance** as data grows | Low–Medium | Medium | Dataset is small (~173 copies, 40 loans); store compact JSON; avoid rewriting unrelated collections; handle `QuotaExceededError` with a clear message |
| 11 | **Stale data after deployment** (old schema in a user's browser) | Medium | Medium | Version the schema/seed; migrate or reset on mismatch; keep a one-time initialization guard |
| 12 | **Removing the backend too early** leaves no reference implementation | Low | High | Keep backend untouched until parity is verified; use it as the oracle for tests; remove only in Phase 7 after approval |
| 13 | **Test coverage loss** when backend tests are not ported | High | High | Treat the 222 backend tests as a specification; port critical policy/workflow tests to Vitest; track a coverage matrix |
| 14 | **Scope creep / UI redesign** while replacing the API layer | Medium | Medium | Change only data access and session plumbing; keep components, labels, CSS, and flows; review diffs per slice |
| 15 | **Leftover Axios/env/backend references** after cleanup | Medium | Low–Medium | Add a CI/grep check for `axios`, `/api/`, `VITE_API_BASE_URL`, `Bearer`, `localhost:8080`; remove dependency from `package.json` |
| 16 | **Stale documentation** (README test counts, “Built with React and Spring Boot” footer, old phase reports) | High | Low | Update README/footer in Phase 7–8; add a migration note; keep historical docs but label them |
| 17 | **Uncommitted/untracked baseline** makes it hard to review migration diffs | Medium | Medium | Create a clean baseline commit (with user approval) before Phase 2; add generated directories to `.gitignore` |
| 18 | **No MySQL-backed run available** (6 integration tests skipped) | Medium | Low | Rely on H2 parity tests; optionally run the conditional MySQL suite before migration if a local MySQL instance is available |

### 11.1 Decisions required before Phase 2

1. **Password storage:** Web Crypto PBKDF2/SHA-256 with salts (recommended) vs. plaintext demo passwords. This affects seed initialization and login tests.
2. **Session shape:** keep `smartlibrary.auth` with `{ user }` only, or add a local expiry/session id. Expiry would be new behavior and should be confirmed.
3. **Storage layout:** single versioned document vs. one key per collection. A single document simplifies atomic-ish writes; per-collection keys simplify diffs but complicate transactions.
4. **Seed activation:** initialize automatically on first run (best for a demo) vs. a development flag equivalent to `LIBRARY_SEED_ENABLED`.
5. **Data reset:** provide an internal reset/“restore demo data” path only for development, or require clearing Local Storage manually. The latter avoids adding a feature.
6. **Baseline commit:** whether to commit the current working tree (including generated artifacts or with `.gitignore` cleanup) before implementation begins.
7. **Backend disposition:** archive, keep in the repository but unused, or delete after parity. Phase 1 makes no change; this needs explicit approval later.

---

## Approval Gate

Phase 1 is complete. The verified baseline, business rules, seed dataset, API surface, test status, and migration plan are documented above. **No implementation should begin until Phase 2 is approved.** On approval, the recommended first step is Phase 2 (data layer foundation and seed extraction), starting with a clean baseline commit and a parity checklist derived from §6 and §7.
