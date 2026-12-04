# Smart Library

A full-stack Library Management System for librarians and library members,
built incrementally across multiple phases.

> **Phase 8 (current): admin dashboard and request-approval workflow.** Building on
> Phases 1–7, the system now has a third role (`ADMIN`), a protected admin console
> with database-derived statistics, a student **book-request** workflow
> (student requests → librarian/admin approves or rejects → copy issued as a loan),
> and an idempotent, development-only demo data seeder. The full stack is verified:
> the H2-backed backend suite (**216 tests**), the Vitest frontend suite (**17 files /
> 68 tests**), the opt-in **real MySQL 8** integration test, and a **live HTTP smoke
> test** against a running server + MySQL. See "Admin dashboard and request workflow
> (Phase 8)".

## Technology stack

| Layer      | Technology                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| Backend    | Java 21, Spring Boot 4.1.1, Spring Web MVC, Spring Data JPA, Spring Validation, Spring Security |
| Security   | JWT (JJWT 0.12.6, HMAC-SHA), BCrypt password hashing, stateless sessions   |
| Database   | MySQL 8 (via `mysql-connector-j`); H2 (test-only)                          |
| Build      | Maven 3.9+                                                                 |
| Frontend   | React 19, Vite 8, React Router 7, Axios                                    |
| Testing    | JUnit 5, Spring Boot Test, MockMvc integration tests, Spring Security Test, Spring Data JPA slice (H2); opt-in **MySQL 8** integration test (opt-in env gate); Vitest + React Testing Library, Vite build; live HTTP smoke test |

### Verified versions

- Java 21, Spring Boot **4.1.1**, Spring Framework 7.0.9
- Spring Security **7.1.1**, JJWT **0.12.6**
- Vite **8.3.4**, `@vitejs/plugin-react` **6.1.2**
- React / React DOM **19.3.0**, React Router DOM **7.18.4**, Axios **1.20.0**
- Vitest **5.0.4**, jsdom **30.1.2**, `@testing-library/react` **16.3.3**, `@testing-library/jest-dom` **7.0.1**, `@testing-library/user-event` **14.6.7**

All versions above were verified to be mutually compatible before use. Lombok
(managed by Spring Boot as 1.18.46) is used for entity, DTO, and mapper
boilerplate.

## Directory structure

```
SmartLibrary/
├── backend/
│   ├── pom.xml
│   └── src/
│       ├── main/
│       │   ├── java/com/smartlibrary/
│       │   │   ├── SmartLibraryApplication.java
│       │   │   ├── controller/      (Health, Category, Book, BookCopy, BookRequest, Dashboard, User, Auth, Loan, Fine, Reservation)
│       │   │   ├── dto/             (auth/ book/ category/ bookcopy/ bookrequest/ dashboard/ user/ loan/ fine/ reservation/ common/ error/)
│       │   │   ├── entity/          (User, Category, Book, BookCopy, BookRequest, Loan, Reservation, Fine)
│       │   │   ├── enums/           (Role, BookCopyStatus, BookRequestStatus, LoanStatus, ReservationStatus, FineStatus)
│       │   │   ├── exception/       (5 custom exceptions + GlobalExceptionHandler)
│       │   │   ├── mapper/          (CategoryMapper, BookMapper, BookCopyMapper, BookRequestMapper, UserMapper, LoanMapper, FineMapper, ReservationMapper)
│       │   │   ├── repository/      (8 Spring Data JPA repositories + pessimistic lock queries)
│       │   │   ├── service/         (CategoryService, BookService, BookCopyService, BookRequestService, DashboardService, UserService, AuthService, LoanService, FineService, ReservationService, FinePolicy)
│       │   │   ├── seed/            (DemoDataSeeder + DemoDataCatalog — dev-only, idempotent)
│       │   │   ├── security/        (JwtService, JwtAuthenticationFilter, SecurityConfig, entry point/access-denied handler, ...)
│       │   │   └── config/          (LibraryProperties, LibraryConfig)
│       │   └── resources/application.properties
│       └── test/
│           ├── java/com/smartlibrary/
│           │   ├── SmartLibraryApplicationTests.java
│           │   ├── controller/      (Health + Category/Book/BookCopy/BookRequest/Dashboard/User/ErrorHandling/Auth/Authorization/Cors + Loan/LoanReturn/OverdueLoan/LoanWorkflowConsistency/Fine/FineTransition/Reservation/ReservationWorkflow API tests)
│           │   ├── dto/DtoValidationTest.java
│           │   ├── mysql/           (MySqlIntegrationTest — opt-in; skipped unless PHASE7_MYSQL_URL is set)
│           │   ├── repository/      (TestFixtures + 3 persistence tests)
│           │   ├── service/         (FinePolicyTest + LoanConcurrencyTest + FixedClockLoanPolicyTest)
│           │   └── support/ApiIntegrationTestSupport.java
│           └── resources/application.properties   (H2 test-only)
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── vitest.config.js
│   ├── index.html
│   ├── .env.example
│   └── src/
│       ├── api/         (client.js + auth, books, categories, bookCopies, bookRequests, dashboard, users, loans, fines, reservations)
│       ├── assets/logo.svg
│       ├── auth/        (tokenStorage, AuthContext, RequireAuth, RequireRole)
│       ├── components/  (Navbar, Footer, Hero, BookSearch, FeatureSection, FeatureCard)
│       │   └── ui/      (Spinner, EmptyState, Alert, StatusBadge, Modal, ConfirmDialog, Pagination, DataTable, FormField, PageHeader, AsyncSection, StatCard)
│       ├── hooks/useApiResource.js
│       ├── layouts/     (Layout, DashboardLayout)
│       ├── pages/       (HomePage, CatalogPage, BookDetailPage, LoginPage, RegisterPage, ForbiddenPage, NotFoundPage)
│       │   ├── member/    (MemberOverviewPage, MyLoansPage, MyReservationsPage, MyFinesPage)
│       │   └── librarian/ (LibrarianOverviewPage, CirculationPage, OverdueLoansPage, ManageBooksPage, ManageCopiesPage, ManageCategoriesPage, LibrarianReservationsPage, LibrarianFinesPage, ManageUsersPage)
│       ├── routes/AppRoutes.jsx
│       ├── test/        (setup.js, testUtils.jsx)
│       ├── utils/       (format.js, errors.js)
│       ├── App.jsx
│       ├── main.jsx
│       └── index.css
├── docs/
│   ├── PHASE-1-REPORT.md
│   ├── PHASE-2-REPORT.md
│   ├── PHASE-3-REPORT.md
│   ├── PHASE-4-REPORT.md
│   ├── PHASE-5-REPORT.md
│   ├── PHASE-6-REPORT.md
│   └── PHASE-7-REPORT.md
├── README.md
└── .gitignore
```

## Prerequisites

- JDK 21
- Maven 3.9+ (or use an IDE's bundled Maven)
- Node.js 20.19+ / 22.12+ (Node 24 recommended) and npm
- MySQL 8 running locally (only required to run the backend; **not** required for tests)

## Required environment variables

The backend reads its database and security configuration from environment
variables. Defaults are safe **local-development** examples and contain no real
credentials.

| Variable      | Purpose                          | Local example value                        |
| ------------- | -------------------------------- | ------------------------------------------ |
| `DB_URL`      | JDBC connection URL              | `jdbc:mysql://localhost:3306/smart_library` |
| `DB_USERNAME` | Database username                | `smart_library`                            |
| `DB_PASSWORD` | Database password                | _(set your own; empty by default)_         |
| `DB_DDL_AUTO` | Hibernate schema behavior        | `update` (local dev only)                  |

Security-related variables (see "Authentication and authorization"):

| Variable             | Purpose                                   | Default                        |
| -------------------- | ----------------------------------------- | ------------------------------ |
| `JWT_SECRET`         | HMAC signing key (≥ 32 bytes)             | dev-only placeholder (see note)|
| `JWT_EXPIRATION_MS`  | Access-token lifetime in milliseconds     | `3600000` (1 hour)             |
| `BCRYPT_STRENGTH`    | BCrypt cost factor                        | `10`                           |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:5173`        |

> `JWT_SECRET` falls back to a well-known development-only placeholder so a local
> run works out of the box. **Always set a real secret outside local development**
> (`openssl rand -base64 48`); startup fails if the effective key is shorter than
> 32 bytes.

Borrowing-policy variables (validated at startup; invalid values fail fast):

| Variable                  | Purpose                                              | Default |
| ------------------------- | ---------------------------------------------------- | ------- |
| `LOAN_DURATION_DAYS`      | Default loan length in days (1–365)                  | `14`    |
| `FINE_DAILY_RATE`         | Fine charged per overdue day (≥ 0, decimal)          | `0.50`  |
| `RESERVATION_HOLD_HOURS`  | Reservation hold window in hours (1–720)             | `48`    |

Development-only data seeding:

| Variable               | Purpose                                             | Default |
| ---------------------- | --------------------------------------------------- | ------- |
| `LIBRARY_SEED_ENABLED` | Seed the idempotent demo dataset at startup         | `false` |

See "Demo data (development only)" for the seeded dataset and sign-in accounts.

Generate a strong secret, for example:

```powershell
openssl rand -base64 48
```

The frontend reads one variable (see `frontend/.env.example`):

| Variable             | Purpose                | Default                       |
| -------------------- | ---------------------- | ----------------------------- |
| `VITE_API_BASE_URL`  | Backend API base URL   | `http://localhost:8080/api/v1` |

> **Never commit real credentials.** Use environment variables or a local `.env`
> file that is ignored by Git.

## How to run the backend

1. Create the database (example, adjust credentials as you prefer):

   ```sql
   CREATE DATABASE smart_library CHARACTER SET utf8mb4;
   ```

2. Set environment variables (PowerShell example):

   ```powershell
   $env:DB_URL      = "jdbc:mysql://localhost:3306/smart_library"
   $env:DB_USERNAME = "smart_library"
   $env:DB_PASSWORD = "your-password"
   $env:JWT_SECRET  = "replace-with-a-long-random-secret-at-least-32-bytes"
   ```

   > `JWT_SECRET` has **no default**. The application refuses to start if it is
   > missing or shorter than 32 bytes. Generate one with `openssl rand -base64 48`.

3. Run the application:

   ```powershell
   mvn -f backend/pom.xml spring-boot:run
   ```

   The API starts on `http://localhost:8080`.

> Hibernate `ddl-auto` defaults to `update` for local development. **Production
> must use controlled database migrations** (e.g. Flyway or Liquibase) instead of
> `update`.

## How to run backend tests

Tests use an in-memory H2 database and do **not** require a MySQL server:

```powershell
mvn -f backend/pom.xml clean verify
```

This runs the full H2 regression suite. The `MySqlIntegrationTest` class is gated by
the `PHASE7_MYSQL_URL` environment variable, so it is **skipped automatically** in a
normal run (you will see `Skipped: 6`).

To additionally run the real MySQL 8 integration test against a **dedicated, disposable**
database (never production), set the three variables and run just that class:

```powershell
$env:PHASE7_MYSQL_URL      = "jdbc:mysql://localhost:3306/smart_library_phase7?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
$env:PHASE7_MYSQL_USER     = "root"
$env:PHASE7_MYSQL_PASSWORD = "your-password"
mvn -f backend/pom.xml test -Dtest=MySqlIntegrationTest
```

The class creates its schema with `ddl-auto=create-drop` and drops it on shutdown. It
verifies the generated schema (tables, unique constraints, foreign keys, indexes,
string-backed enums, `decimal(12,2)` money), constraint enforcement, decimal/enum
round-tripping, an end-to-end API workflow, and concurrent issue on real InnoDB row
locks.

## How to run the frontend

```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```

The dev server starts on `http://localhost:5173`.

To produce a production build:

```powershell
npm --prefix frontend run build
```

Output is written to `frontend/dist`.

## How to run frontend tests

Frontend tests use Vitest + React Testing Library with a jsdom environment and do
**not** require a backend:

```powershell
npm --prefix frontend test
```

Use `npm --prefix frontend test:watch` for watch mode. The suite currently has
**17 test files / 68 tests**.

## Integration testing (Phase 7)

Phase 7 verifies the existing implementation across four **distinct** layers; none of
them replaces another. Exact commands and results are recorded in
`docs/PHASE-7-REPORT.md`.

| Layer | What it proves | Requires |
| ----- | -------------- | -------- |
| Backend H2 suite — `mvn -f backend/pom.xml clean verify` | Controllers, services, security, persistence (MockMvc) | nothing (H2) |
| MySQL 8 integration test — `MySqlIntegrationTest` | Generated schema, constraints, decimal/enum storage, API workflow, concurrency on real InnoDB | MySQL + `PHASE7_MYSQL_*` env vars (see above) |
| Frontend suite — `npm --prefix frontend test` | Component/route behaviour against a **mocked** API | nothing |
| Live HTTP smoke | Real responses over HTTP: health, auth, RBAC (`401`/`403`), CORS allow/deny | running backend + MySQL |

### Live HTTP smoke test

The packaged backend was started against the dedicated MySQL database and exercised over
HTTP. Results:

| Check | Result |
| ----- | ------ |
| `GET /health` (public) | `200` |
| `POST /auth/register` | `201` |
| `POST /auth/login` | `200` (token issued) |
| `GET /books` (member token) | `200` |
| `GET /loans/mine` (member token) | `200` |
| `GET /users` (member token) | `403` |
| `GET /loans` (no token) | `401` |
| CORS preflight, allowed origin (`http://localhost:5173`) | `200`, origin echoed |
| CORS preflight, disallowed origin | `403` |

> **Honest boundary:** the project has **no browser E2E framework**, so a
> scripted-browser run was not performed. The smoke test drives the real server over
> HTTP with `Invoke-WebRequest`, verifying the wire contract, authentication, RBAC, and
> CORS — but not rendering. This is stated plainly rather than implied.

## Health endpoint

`GET http://localhost:8080/api/v1/health`

Example response (`200 OK`, `application/json`):

```json
{
  "status": "UP",
  "service": "smart-library",
  "message": "Smart Library backend is running",
  "timestamp": "2026-10-12T10:15:30.123456789Z"
}
```

## Domain model (Phase 2)

All entities use `Long` identity primary keys, optimistic locking (`@Version`),
`snake_case` table/column names, and Bean Validation annotations. Enum values are
persisted as strings (`@Enumerated(EnumType.STRING)`). Relationships are
unidirectional — children reference their parent, and aggregate loading (for
example, a book's copies) is done through repository queries.

| Entity (table) | Key fields | Relationships |
| -------------- | ---------- | ------------- |
| `User` (`users`) | `fullName`, `email` (unique), `password` (BCrypt hash), `phoneNumber`, `role`, `active` | — |
| `Category` (`categories`) | `name` (unique), `description` | — |
| `Book` (`books`) | `isbn` (unique), `title`, `author`, `publisher`, `publicationYear`, `description` | `@ManyToOne` → `Category` |
| `BookCopy` (`book_copies`) | `copyCode` (unique), `status`, `acquiredAt` | `@ManyToOne` → `Book` |
| `BookRequest` (`book_requests`) | `status`, `requestedAt`, `decidedAt`, `decisionNote` | `@ManyToOne` → `User`, `Book`, `decidedBy` (`User`), `Loan` |
| `Loan` (`loans`) | `issueDate`, `dueDate`, `returnDate`, `status` | `@ManyToOne` → `User`, `BookCopy` |
| `Reservation` (`reservations`) | `reservationDate`, `status`, `queuePosition`, `expiresAt` | `@ManyToOne` → `User`, `Book` |
| `Fine` (`fines`) | `amount`, `status`, `assessedAt`, `paidAt` | `@OneToOne` → `Loan` (unique) |

Enums: `Role` (MEMBER, LIBRARIAN, ADMIN), `BookCopyStatus` (AVAILABLE, LOANED, RESERVED,
MAINTENANCE, LOST), `BookRequestStatus` (PENDING, APPROVED, REJECTED), `LoanStatus`
(ACTIVE, RETURNED, OVERDUE), `ReservationStatus` (WAITING, READY_FOR_PICKUP, FULFILLED,
CANCELLED, EXPIRED), `FineStatus` (UNPAID, PAID, WAIVED).

## REST API (Phase 3)

Base path: `/api/v1`. Request and response bodies are JSON. Responses never expose
JPA entities directly, and a user's password is never returned.

### Resources

| Resource | Endpoints | Access |
| -------- | --------- | ------ |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | register/login public; `/auth/me` authenticated |
| Books | `POST /books`, `GET /books`, `GET /books/{id}`, `PUT /books/{id}`, `DELETE /books/{id}` | `GET` public; writes librarian/admin |
| Categories | `POST /categories`, `GET /categories`, `GET /categories/{id}`, `PUT /categories/{id}`, `DELETE /categories/{id}` | `GET` public; writes librarian/admin |
| Book copies | `POST /book-copies`, `GET /book-copies`, `GET /book-copies/{id}`, `PUT /book-copies/{id}`, `DELETE /book-copies/{id}` | `GET` authenticated; writes librarian/admin |
| Book requests | `POST /book-requests`, `GET /book-requests/mine`, `GET /book-requests/{id}` | members create/read their own |
| | `GET /book-requests`, `POST /book-requests/{id}/approve`, `POST /book-requests/{id}/reject` | librarian/admin |
| Dashboard | `GET /dashboard/stats` | librarian/admin |
| Users (admin CRUD) | `POST /users`, `GET /users`, `GET /users/{id}`, `PUT /users/{id}`, `DELETE /users/{id}` | staff; privileged accounts admin-only |
| Loans | `POST /loans`, `POST /loans/{id}/return`, `GET /loans`, `GET /loans/mine`, `GET /loans/overdue`, `GET /loans/{id}` | issue/return librarian/admin; reads ownership-scoped |
| Fines | `GET /fines`, `GET /fines/mine`, `GET /fines/{id}`, `POST /fines/{id}/pay`, `POST /fines/{id}/waive` | pay/waive librarian/admin; reads ownership-scoped |
| Reservations | `POST /reservations`, `GET /reservations`, `GET /reservations/mine`, `GET /reservations/{id}`, `POST /reservations/{id}/cancel`, `POST /reservations/{id}/ready`, `POST /reservations/{id}/fulfill` | members manage their own; queue management librarian/admin |
| Health | `GET /health` | public |

See "Authentication and authorization" for the full permission matrix and JWT usage.

### Pagination, sorting, and search

All `GET` collection endpoints accept:

| Parameter | Default | Description |
| --------- | ------- | ----------- |
| `page` | `0` | Zero-based page index |
| `size` | `20` | Page size |
| `sort` | `id` | `field,asc` or `field,desc` (for example `sort=title,asc`) |

`GET /books` also supports `title`, `author` (case-insensitive contains), and
`isbn` (exact) query parameters. `GET /book-copies` supports `bookId` and `status`.

Paged responses have this shape:

```json
{
  "content": [ ],
  "page": 0,
  "size": 20,
  "totalElements": 42,
  "totalPages": 3,
  "first": true,
  "last": false
}
```

### Example: create a book

```
POST /api/v1/books
Content-Type: application/json

{
  "isbn": "978-0134685991",
  "title": "Effective Java",
  "author": "Joshua Bloch",
  "publisher": "Addison-Wesley",
  "publicationYear": 2018,
  "description": "Best practices for the Java platform.",
  "categoryId": 1
}
```

Response (`201 Created`, `Location: /api/v1/books/1`):

```json
{
  "id": 1,
  "isbn": "978-0134685991",
  "title": "Effective Java",
  "author": "Joshua Bloch",
  "publisher": "Addison-Wesley",
  "publicationYear": 2018,
  "description": "Best practices for the Java platform.",
  "categoryId": 1,
  "categoryName": "Programming",
  "createdAt": "2026-10-12T10:15:30.123",
  "updatedAt": "2026-10-12T10:15:30.123",
  "version": 0
}
```

### Example: create a user (librarian only; password is hashed and never returned)

```
POST /api/v1/users
Authorization: Bearer <librarian-jwt>
Content-Type: application/json

{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "change-me",
  "phoneNumber": "555-0101",
  "role": "MEMBER",
  "active": true
}
```

Response (`201 Created`):

```json
{
  "id": 1,
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "phoneNumber": "555-0101",
  "role": "MEMBER",
  "active": true,
  "createdAt": "2026-10-12T10:15:30.123",
  "version": 0
}
```

### Error response format

Errors use a consistent JSON shape. `validationErrors` appears only for validation
failures.

```json
{
  "timestamp": "2026-10-12T10:15:30.123Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/v1/categories",
  "validationErrors": [
    { "field": "name", "message": "must not be blank" }
  ]
}
```

| Status | When |
| ------ | ---- |
| `400 Bad Request` | Bean validation failure, malformed JSON, invalid enum value, or invalid reference to a category/book |
| `401 Unauthorized` | Missing/invalid/expired token, or bad login credentials |
| `403 Forbidden` | Authenticated but lacking the required role (for example, a member calling a librarian endpoint) |
| `404 Not Found` | Resource or route not found |
| `405 Method Not Allowed` | HTTP method not supported for the endpoint |
| `409 Conflict` | Duplicate ISBN/email/category name/copy code, duplicate active loan/reservation, invalid state transition, unsafe delete, or a concurrent-modification/lock conflict |
| `415 Unsupported Media Type` | Unsupported request `Content-Type` |
| `500 Internal Server Error` | Unexpected error (generic message, no internal details) |

## Authentication and authorization (Phase 4)

The API is stateless and JWT-based. Passwords are hashed with BCrypt; no password
or hash is ever returned. Protected requests send the token as a bearer header:

```
Authorization: Bearer <jwt>
```

### Auth endpoints

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| `POST` | `/api/v1/auth/register` | public | Self-register as a **member** (role is always `MEMBER`) |
| `POST` | `/api/v1/auth/login` | public | Exchange credentials for a JWT |
| `GET` | `/api/v1/auth/me` | authenticated | Return the current user's profile (identity from the token) |

Register request (`201 Created`, returns a safe `UserResponse`):

```json
{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "correct-horse-battery-staple",
  "phoneNumber": "555-0101"
}
```

Login request and response (`200 OK`):

```json
{ "email": "jane@example.com", "password": "correct-horse-battery-staple" }
```

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9....",
  "tokenType": "Bearer",
  "expiresIn": 3600000,
  "user": { "id": 1, "fullName": "Jane Doe", "email": "jane@example.com", "role": "MEMBER", "active": true, "createdAt": "...", "version": 0 }
}
```

Registering with an unknown extra field such as `"role": "LIBRARIAN"` is ignored —
self-registration always produces a member.

### JWT details

- HMAC-SHA (HS256) signed with the `JWT_SECRET` key; the key must be ≥ 32 bytes.
- Subject = user's email; claims: `uid` (user id) and `role`.
- Lifetime from `JWT_EXPIRATION_MS` (default 1 hour); `expiresIn` is milliseconds.
- Only signed tokens are accepted. Missing, malformed, tampered, or expired tokens
  yield `401`; missing tokens on public routes simply stay anonymous.

### Role-permission matrix

`ADMIN` can do everything `LIBRARIAN` can, plus manage privileged accounts. The
matrix below therefore groups them as **staff**; the one difference is called out
separately.

| Endpoint group | Anonymous | Member | Staff (Librarian / Admin) |
| -------------- | --------- | ------ | ------------------------- |
| `POST /auth/register`, `POST /auth/login` | ✅ | ✅ | ✅ |
| `GET /health` | ✅ | ✅ | ✅ |
| `GET /books`, `/books/{id}`, `/categories`, `/categories/{id}` | ✅ | ✅ | ✅ |
| `POST` / `PUT` / `DELETE` on `/books`, `/categories` | ❌ 401 | ❌ 403 | ✅ |
| `GET /book-copies`, `/book-copies/{id}` | ❌ 401 | ✅ | ✅ |
| `POST` / `PUT` / `DELETE` on `/book-copies` | ❌ 401 | ❌ 403 | ✅ |
| `POST /book-requests`, `GET /book-requests/mine` | ❌ 401 | ✅ (own only) | ✅ |
| `GET /book-requests`, `POST /book-requests/{id}/approve`, `/reject` | ❌ 401 | ❌ 403 | ✅ |
| `GET /dashboard/stats` | ❌ 401 | ❌ 403 | ✅ |
| `GET /users`, `/users/{id}` (list members, etc.) | ❌ 401 | ❌ 403 | ✅ |
| Create/edit/delete **privileged** accounts (LIBRARIAN/ADMIN) | ❌ 401 | ❌ 403 | ❌ 403 — **admin only** |
| `POST /loans`, `POST /loans/{id}/return` | ❌ 401 | ❌ 403 | ✅ |
| `GET /loans`, `GET /loans/overdue` | ❌ 401 | ❌ 403 | ✅ |
| `GET /loans/mine` | ❌ 401 | ✅ | ✅ |
| `GET /loans/{id}` | ❌ 401 | ✅ own only (else 404) | ✅ |
| `GET /fines`, `POST /fines/{id}/pay`, `POST /fines/{id}/waive` | ❌ 401 | ❌ 403 | ✅ |
| `GET /fines/mine` | ❌ 401 | ✅ | ✅ |
| `GET /fines/{id}` | ❌ 401 | ✅ own only (else 404) | ✅ |
| `POST /reservations`, `POST /reservations/{id}/cancel` | ❌ 401 | ✅ | ✅ |
| `GET /reservations/mine` | ❌ 401 | ✅ | ✅ |
| `GET /reservations` | ❌ 401 | ❌ 403 | ✅ |
| `GET /reservations/{id}` | ❌ 401 | ✅ own only (else 404) | ✅ |
| `POST /reservations/{id}/ready`, `POST /reservations/{id}/fulfill` | ❌ 401 | ❌ 403 | ✅ |
| `GET /auth/me` | ❌ 401 | ✅ | ✅ |

### Auth error responses

`401` and `403` use the same JSON envelope as other errors:

```json
{ "timestamp": "2026-10-12T10:15:30.123Z", "status": 401, "error": "Unauthorized", "message": "Authentication required", "path": "/api/v1/users" }
```

Invalid credentials return `401` with a generic `"Invalid email or password"`
message that does not reveal whether the account exists. Access with the wrong role
returns `403` with `"Access denied"`.

### CORS

Browser origins are restricted to `CORS_ALLOWED_ORIGINS` (default
`http://localhost:5173`, the Vite dev server). Credentials are not allowed and CORS
is configured for `Authorization`/`Content-Type` headers and the `Location`
response header.

## Borrowing, reservations, and fines (Phase 5)

Librarians issue and return copies; members reserve books and view their own loans,
reservations, and fines. Every state change that touches two records (a loan and its
copy, a return and its fine) runs in a single transaction, and rows are locked
(`SELECT ... FOR UPDATE`) to keep concurrent requests consistent.

### Endpoints

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| `POST` | `/api/v1/loans` | librarian | Issue an available copy to a member |
| `POST` | `/api/v1/loans/{id}/return` | librarian | Return a copy; assess a fine if late |
| `GET` | `/api/v1/loans/mine` | authenticated | The caller's own loans |
| `GET` | `/api/v1/loans/overdue` | librarian | All currently overdue loans |
| `GET` | `/api/v1/loans` | librarian | All loans (optional `status`, `userId` filters) |
| `GET` | `/api/v1/loans/{id}` | authenticated | One loan (own loan; librarians see any) |
| `GET` | `/api/v1/fines/mine` | authenticated | The caller's own fines |
| `GET` | `/api/v1/fines` | librarian | All fines (optional `status` filter) |
| `GET` | `/api/v1/fines/{id}` | authenticated | One fine (own fine; librarians see any) |
| `POST` | `/api/v1/fines/{id}/pay` | librarian | Mark an UNPAID fine PAID |
| `POST` | `/api/v1/fines/{id}/waive` | librarian | Mark an UNPAID fine WAIVED |
| `POST` | `/api/v1/reservations` | authenticated | Reserve a book for the caller |
| `GET` | `/api/v1/reservations/mine` | authenticated | The caller's own reservations |
| `GET` | `/api/v1/reservations` | librarian | All reservations (optional `status` filter) |
| `GET` | `/api/v1/reservations/{id}` | authenticated | One reservation (own; librarians see any) |
| `POST` | `/api/v1/reservations/{id}/cancel` | authenticated | Cancel an active reservation |
| `POST` | `/api/v1/reservations/{id}/ready` | librarian | WAITING → READY_FOR_PICKUP |
| `POST` | `/api/v1/reservations/{id}/fulfill` | librarian | Active → FULFILLED |

When a member requests another member's loan, fine, or reservation, the API returns
`404` (not `403`) so it does not reveal that the record exists.

### Example: issue a loan (librarian)

```
POST /api/v1/loans
Authorization: Bearer <librarian-jwt>
Content-Type: application/json

{ "userId": 2, "bookCopyId": 7 }
```

`dueDate` is optional; when omitted it defaults to issue date + `LOAN_DURATION_DAYS`
(14 days). Response (`201 Created`, `Location: /api/v1/loans/1`):

```json
{
  "id": 1, "userId": 2, "userFullName": "Jane Doe",
  "bookCopyId": 7, "copyCode": "COPY-7", "bookId": 3, "bookTitle": "Effective Java",
  "issueDate": "2026-10-12", "dueDate": "2026-10-26", "returnDate": null,
  "status": "ACTIVE", "overdue": false, "daysOverdue": 0,
  "createdAt": "2026-10-12T10:15:30.123", "version": 0
}
```

Issuing an inactive user, a non-available copy, a copy with an existing active loan,
or a due date not after the issue date returns `409` or `400` as appropriate. The copy
becomes `LOANED` in the same transaction.

### Example: return a loan (librarian)

```
POST /api/v1/loans/1/return
Authorization: Bearer <librarian-jwt>
```

On time (no fine, `fine` is `null`):

```json
{ "loan": { "id": 1, "status": "RETURNED", "returnDate": "2026-10-20", "...": "..." }, "fine": null }
```

Late (fine assessed; copy released to `AVAILABLE`):

```json
{
  "loan": { "id": 1, "status": "RETURNED", "returnDate": "2026-10-29", "...": "..." },
  "fine": { "id": 1, "loanId": 1, "amount": 1.50, "status": "UNPAID", "assessedAt": "2026-10-29T09:00:00", "paidAt": null }
}
```

Returning an already-returned loan returns `409`.

### Loan and reservation state transitions

- **Loan:** `ACTIVE → RETURNED` on return. `OVERDUE` is available as a status but
  overdue is normally **derived dynamically** (see below), so storing it is optional.
- **Reservation:** `WAITING → READY_FOR_PICKUP → FULFILLED`; `WAITING`/
  `READY_FOR_PICKUP → CANCELLED`; `WAITING`/`READY_FOR_PICKUP → EXPIRED` (derived).
  `FULFILLED`, `CANCELLED`, and `EXPIRED` are terminal. Every transition is explicit
  and validated; invalid transitions return `409`.
- **Fine:** `UNPAID → PAID` or `UNPAID → WAIVED`; `PAID`/`WAIVED` are terminal.

### Overdue and fine policy

Overdue is computed dynamically at read time, not by a background scheduler: a loan is
overdue when its due date is **strictly before** today (due today is not overdue).
`LoanResponse` therefore carries a derived `overdue` flag and `daysOverdue`.

Fines are assessed only on return: `fine = overdueDays × FINE_DAILY_RATE`, counting
whole calendar days only, never negative, rounded half-up to two decimals with
`BigDecimal`. Returning on time produces no fine. Paying or waiving a fine only
changes its status — there is **no real payment processing** and no notifications.

### Reservation policy (simplified queue)

A reservation is created as `WAITING` with `queuePosition = (highest active position
for the book) + 1`; the book row is locked so concurrent reservations get distinct
positions. Each member may hold at most one active reservation per book (otherwise
`409`). A reservation expires `RESERVATION_HOLD_HOURS` after creation (or after being
marked ready); expiry is derived on read so a waiting/ready reservation past its
window reports `effectiveStatus: "EXPIRED"`. Reservations are allowed even when copies
are currently available, and the queue is strictly first-come, first-served.

### Concurrency guarantees

- Issuing locks the copy row; two concurrent issues of the same copy yield exactly
  one loan.
- Returning locks the loan row, so a return cannot be applied twice.
- Reservation creation locks the book row, producing unique queue positions.
- Fine pay/waive and reservation transitions lock their rows.
- Optimistic-locking and pessimistic-lock failures map to `409` with a retry hint.

### Deliberately out of scope

No scheduler/materialised overdue job, no automatic reservation fulfilment on return,
no email/push notifications, no real payments, and no React pages for these workflows
(the API is fully covered by backend integration tests).

## Frontend (Phase 6)

The React single-page app is wired to the Phase 1–5 REST API. It reuses the existing
contracts exactly — no backend endpoint, path, payload, or response shape was changed
to accommodate the UI.

### Architecture

| Folder | Purpose |
| ------ | ------- |
| `src/api/` | One module per resource plus `client.js` (Axios instance, base URL, JWT request interceptor, 401 response interceptor). No API logic is duplicated in components. |
| `src/auth/` | `tokenStorage` (persisted session), `AuthContext` (current user, login/register/logout, `/auth/me` revalidation), and `RequireAuth` / `RequireRole` route guards. |
| `src/components/ui/` | Reusable design-system pieces (table, badge, modal, confirm dialog, pagination, form field, alert, spinner, empty state, stat card). |
| `src/layouts/` | `Layout` (public shell) and `DashboardLayout` (role-aware sidebar). |
| `src/pages/` | Public (`HomePage`, `CatalogPage`, `BookDetailPage`, `LoginPage`, `RegisterPage`, `ForbiddenPage`, `NotFoundPage`), `member/`, and `librarian/` screens. |
| `src/utils/` | Date/currency/status formatting and API-error extraction. |

### Authentication and session handling

- Login calls `POST /auth/login` and stores the JWT + user via `tokenStorage` (currently
  browser `localStorage`), then loads the profile defensively with `GET /auth/me`.
- Every request adds `Authorization: Bearer <token>` through the Axios request
  interceptor. A `401` on a protected request triggers the central unauthorized handler,
  which clears the session and returns the user to a signed-out state; login/register
  responses are excluded so a bad password does not clear an existing session.
- Logout clears client state only (the API is stateless — there is no server-side
  session to revoke, and no token-revocation endpoint exists).
- Routing is role-aware for **UX only** (`RequireAuth`, `RequireRole`). The client never
  trusts the stored role as a security boundary; the backend independently rejects
  unauthorized calls with `401`/`403`. Members hitting librarian routes see
  `ForbiddenPage`.

### Screens

- **Public:** landing page, catalog search by title / author / ISBN with pagination, and
  a book detail page. Book-copy availability is only fetched for authenticated users
  (the `/book-copies` read endpoint requires authentication); anonymous visitors see a
  sign-in prompt instead of fabricated data.
- **Member dashboard:** overview, my loans (due/overdue via the derived `overdue` /
  `daysOverdue` fields), my reservations (create / cancel where permitted), and my
  fines (status only).
- **Librarian console:** overview, catalogue CRUD (categories, books, copies),
  circulation (issue / return / overdue), reservation queue (mark ready / fulfill),
  fines (pay / waive), and user administration. Only API-backed actions are exposed;
  success messages appear only after the API confirms.

### Security notes

- Passwords are never stored or displayed; the client never logs tokens.
- The JWT is kept in `localStorage`, which is readable by scripts, so any XSS could
  exfiltrate it. This mirrors the current stateless design (no httpOnly cookie endpoint
  exists) and is documented in `docs/PHASE-6-REPORT.md`.
- No credentials or tokens are hardcoded; `VITE_API_BASE_URL` is the only frontend
  configuration value.

## Admin dashboard and request workflow (Phase 8)

Phase 8 adds the administrative role, the staff dashboards, and the student
book-request approval workflow on top of the existing Phase 1–7 API — reusing the
same entities, security, and UI design system.

### The `ADMIN` role

`Role` gained a third value, `ADMIN`. Administrators can do everything a librarian
can, **plus** manage privileged accounts (create/edit/delete librarians and other
administrators) — enforced in `UserService.requirePrivilege`, not only in the UI.
`SecurityConfig` protects every staff endpoint with `hasAnyRole("LIBRARIAN",
"ADMIN")`; the frontend mirrors this with role-aware routes (UX only — the backend
remains the authorization authority).

### Dashboard statistics

`GET /api/v1/dashboard/stats` (librarian/admin) returns **live database counts** —
never hardcoded arrays — computed by `DashboardService` from repository count/sum
queries:

```json
{
  "totalBooks": 50, "totalBookCopies": 149, "availableCopies": 108,
  "borrowedCopies": 16, "totalStudents": 12, "totalLibrarians": 2,
  "pendingRequests": 7, "activeLoans": 16, "overdueLoans": 6,
  "outstandingFines": 12.50
}
```

### Student book-request workflow

A separate entity from reservations: a student asks for a specific title and a
librarian/admin decides, issuing a copy at approval time.

1. A signed-in student opens a book in the catalogue and clicks **Request this
   book** (`POST /book-requests`, body `{"bookId": 3}`); the request is stored as
   `PENDING`. Duplicate open requests for the same title return `409`.
2. The request appears on the librarian/admin **Book Requests** screen
   (`GET /book-requests?status=PENDING`).
3. A librarian or admin **approves** (`POST /book-requests/{id}/approve`) or
   **rejects** (`POST /book-requests/{id}/reject`, optional note) it.
4. Approval verifies that an `AVAILABLE` copy of the book exists (an explicit
   `bookCopyId` may be supplied and must belong to that book) and delegates to
   `LoanService.issue`, so the copy becomes `LOANED` and the loan is created in
   the **same transaction**; the request is linked to the new loan.
5. Both decisions are terminal and guarded by a pessimistic row lock: a second
   approval, or a reject after approval, returns `409`; a title with no available
   copy returns `409` with a clear message.
6. The student sees the updated status, decision note, and loan due date under
   **My Requests** (`GET /book-requests/mine`).

Students can only read their own requests (any other id returns `404`, not `403`,
so the endpoint does not reveal that a record exists); listing every request and
deciding are staff-only.

### Admin console (frontend)

`DashboardLayout` renders a role-aware sidebar for `MEMBER`, `LIBRARIAN`, and
`ADMIN`. The admin console (`/admin`) shows the statistics overview plus screens
for book requests, books, copies, categories, students (members), librarians and
admins, circulation (issue/return), overdue loans, and fines. Librarians keep
their existing console (`/librarian`); students keep `/dashboard` with **My
Requests** added. Route guards (`RequireAuth`/`RequireRole`) keep students out of
staff areas; the backend independently rejects unauthorized calls.

### Demo data (development only)

`DemoDataSeeder` (activated only with `LIBRARY_SEED_ENABLED=true`) seeds an
idempotent, fictional dataset: 12 categories, 50 books with copies, 15 accounts
(12 members, 2 librarians, 1 admin), 40 loans (current, overdue, on-time, late),
fines in every status, 24 reservations, and **13 book requests** (7 pending, 3
approved, 3 rejected) so the approval workflow can be demonstrated immediately.
Every record is keyed on a natural identifier (email, ISBN, copy code, …), so
re-running skips existing rows and never deletes or modifies data.

| Demo account (password `Demo123!`) | Role |
| ---------------------------------- | ---- |
| `demo.admin@example.com`           | ADMIN |
| `demo.librarian1@example.com`      | LIBRARIAN |
| `demo.librarian2@example.com`      | LIBRARIAN |
| `demo.member01@example.com` … `demo.member12@example.com` | MEMBER |

## Current phase status

**Phase 1 — Foundation: complete.** Backend compiles, the health endpoint is
implemented and tested, and documentation is in place.
See `docs/PHASE-1-REPORT.md` for full verification results.

**Phase 2 — Persistence and domain layer: complete.** Seven JPA entities, five
enums, and seven Spring Data repositories define the library domain. The generated
schema (tables, unique constraints, foreign keys, indexes, string-backed enums)
was verified against the H2 test database, and all backend tests pass without
MySQL. See `docs/PHASE-2-REPORT.md` for full verification results.

**Phase 3 — Services and CRUD REST APIs: complete.** Books, categories, book
copies, and users are exposed through `/api/v1` CRUD endpoints backed by DTOs, a
mapper layer, and transactional services. Validation, pagination, sorting, search,
and centralized error handling are in place. All backend tests pass without MySQL
and the frontend still builds. See `docs/PHASE-3-REPORT.md` for full verification
results.

**Phase 4 — Authentication and authorization: complete.** Registration and login
issue signed JWTs; passwords are hashed with BCrypt; `/api/v1` endpoints enforce
public / authenticated / librarian rules and return JSON `401`/`403` responses;
CORS is restricted to the frontend origin. All backend tests pass and the frontend
still builds. See `docs/PHASE-4-REPORT.md` for full verification results.

**Phase 5 — Borrowing workflows: complete.** Librarians can issue and return copies;
members can reserve books and view their own loans, reservations, and fines; overdue
loans are detected dynamically and fines are assessed on late returns. Transactions
and pessimistic locking keep copy availability, queue positions, and fine transitions
consistent under concurrency. All backend tests pass and the frontend still builds.
See `docs/PHASE-5-REPORT.md` for full verification results.

**Phase 6 — Frontend and API integration: complete.** The React app implements
public catalog browsing, member registration/login with JWT session handling,
role-aware routing and navigation, a member dashboard, and a librarian console,
all against the existing Phase 1–5 API contracts (unchanged). The frontend test
suite passes (11 files / 43 tests) and the production build succeeds; the backend
regression suite still passes (168 tests). See `docs/PHASE-6-REPORT.md` for full
verification results.

**Phase 7 — Integration and regression testing: complete.** The existing implementation
is verified across layers: the H2 backend suite (**190 tests, 6 MySQL tests skipped**),
the Vitest frontend suite (**14 files / 54 tests**), an opt-in real **MySQL 8**
integration test (`MySqlIntegrationTest`, 6 tests) covering schema/constraints/
persistence/workflow/concurrency, and a **live HTTP smoke test** against a running
server + MySQL (health, auth, RBAC `401`/`403`, CORS). No production behavior,
endpoint, DTO, or security rule was changed; the only test correction was a MySQL
`enum`-vs-`varchar` schema assertion. A scripted-browser E2E run was **not** performed
(no framework). See `docs/PHASE-7-REPORT.md` for full verification, statuses, and the
honest boundary.

**Phase 8 — Admin dashboard and request workflow: complete.** A third role
(`ADMIN`), a staff-only `GET /dashboard/stats` backed by live repository counts, a
student **book-request** workflow (`POST /book-requests` → staff approve/reject →
copy issued as a loan in one transaction), an admin console with role-aware
navigation, and an idempotent development-only demo seeder. Hardening found during
review: user deletion now also guards `book_requests` references (`409` instead of
a raw FK error), and `application.properties` regained env-var indirection
(`DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`) with local-dev fallbacks. Verified:
backend H2 suite **216 tests (6 MySQL skipped)**, frontend **17 files / 68 tests**,
lint **0 errors**, production build OK. See `docs/PHASE-8-REPORT.md`.

## Features deliberately deferred to future phases

- Automatic reservation fulfilment on return, and a scheduler/materialised overdue job
- Email/push notifications and real payment processing for fines
- Token refresh / revocation and password-reset flows
- Database migrations (Flyway/Liquibase) to replace `ddl-auto`
- Additional deployment tooling

> **Completed in Phase 4:** authentication and authorization (Login/Register, JWT,
> Spring Security), password hashing (BCrypt), and role-based access control on the
> user/management endpoints. **Completed in Phase 5:** loan issue/return, dynamic
> overdue detection, fine assessment, reservations with queue positions, and
> transactional/pessimistic-locking concurrency guarantees. **Completed in Phase 6:**
> the React frontend (public catalog, member dashboard, librarian console) integrated
> with the existing API contracts, with frontend tests and a production build.
> **Completed in Phase 7:** cross-layer integration and regression verification —
> H2 backend suite, Vitest frontend suite, an opt-in real MySQL 8 integration test,
> and a live HTTP smoke test (no production behavior changed). **Completed in
> Phase 8:** the `ADMIN` role, the admin console, the database-backed dashboard
> statistics, the student book-request approval workflow (issue-on-approve), and
> the idempotent development-only demo seeder.

## Documentation

- `docs/PHASE-1-REPORT.md` — Phase 1 implementation and verification report
- `docs/PHASE-2-REPORT.md` — Phase 2 implementation and verification report
- `docs/PHASE-3-REPORT.md` — Phase 3 implementation and verification report
- `docs/PHASE-4-REPORT.md` — Phase 4 implementation and verification report
- `docs/PHASE-5-REPORT.md` — Phase 5 implementation and verification report
- `docs/PHASE-6-REPORT.md` — Phase 6 implementation and verification report
- `docs/PHASE-7-REPORT.md` — Phase 7 integration, regression, and live-verification report
- `docs/PHASE-8-REPORT.md` — Phase 8 admin dashboard and request-workflow report
