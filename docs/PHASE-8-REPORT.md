# Phase 8 — Admin Dashboard and Request Approval Workflow

Date: 2026-10-17

## 1. Scope

This phase adds the administrative side of Smart Library on top of Phases 1–7:

- A third role, `ADMIN`, with administrator-only privileged account management.
- A protected **admin console** (sidebar + statistics overview) backed by live
  database counts.
- A **librarian dashboard** for daily operations (requests, circulation, fines).
- A student **book-request workflow**: request → pending → librarian/admin
  approves or rejects → an available copy is issued as a loan in one transaction.
- An idempotent, development-only **demo data seeder** that includes pending
  requests so the workflow can be demonstrated immediately.

No existing endpoint, DTO, or migration was rewritten; the work reuses the
existing entities, repositories, JWT/BCrypt security, and React design system.

## 2. Architecture decisions

| Decision | Rationale |
| -------- | --------- |
| New `BookRequest` entity instead of reusing `Reservation` | Reservations are a queue on a *title* managed by members; a request is a *decision* made by staff that issues a specific physical copy and creates a loan. Different lifecycle (`PENDING → APPROVED/REJECTED`, both terminal) and different authorization. |
| Approval delegates to `LoanService.issue` | The copy-availability, active-borrower, and duplicate-active-loan rules already exist there and run under a pessimistic copy-row lock. Approval, loan creation, and copy status change in **one transaction**. |
| Pessimistic lock on the request row (`findByIdForUpdate`) | Serialises concurrent decisions; a request cannot be approved twice or rejected after approval (`409`). |
| Members see `404` (not `403`) for another student's request | Avoids revealing that a record exists, consistent with loans/fines/reservations. |
| `GET /dashboard/stats` computes counts in `DashboardService` from repository queries | Statistics are always database-derived, never hardcoded arrays. Staff-only (`LIBRARIAN`/`ADMIN`). |
| Seeder behind `@ConditionalOnProperty(library.seed.enabled)` | Off by default in every environment including production; never active in the test suite. |

## 3. Files added (feature implementation)

### Backend (`backend/src/main/java/com/smartlibrary/`)

| File | Purpose |
| ---- | ------- |
| `entity/BookRequest.java` | `book_requests` table: user, book, status, requestedAt, decidedAt, decidedBy, decisionNote, loan; indexes on (user,status), (book,status), status |
| `enums/BookRequestStatus.java` | `PENDING`, `APPROVED`, `REJECTED` |
| `enums/Role.java` | extended with `ADMIN` |
| `repository/BookRequestRepository.java` | status/user listings, counts, duplicate guard, pessimistic-lock query |
| `service/BookRequestService.java` | create / list / get / approve / reject with availability + state-transition rules |
| `service/DashboardService.java` | read-only aggregate statistics |
| `controller/BookRequestController.java` | `/api/v1/book-requests` REST endpoints |
| `controller/DashboardController.java` | `GET /api/v1/dashboard/stats` |
| `mapper/BookRequestMapper.java`, `dto/bookrequest/*`, `dto/dashboard/DashboardStatsResponse.java` | DTOs and mapping (never expose credentials) |
| `seed/DemoDataSeeder.java`, `seed/DemoDataCatalog.java` | idempotent dev-only dataset |

### Frontend (`frontend/src/`)

| File | Purpose |
| ---- | ------- |
| `api/bookRequests.js`, `api/dashboard.js` | API modules matching the backend contracts |
| `pages/admin/AdminOverviewPage.jsx` (+ test) | statistics overview (10 stat cards) |
| `pages/librarian/BookRequestsPage.jsx` (+ test) | approve (issues a copy) / reject (note) |
| `pages/member/MyRequestsPage.jsx` (+ test) | student's own request statuses and outcomes |
| `routes/AppRoutes.jsx`, `layouts/DashboardLayout.jsx`, `components/Navbar.jsx`, `auth/AuthContext.jsx` | role-aware admin routes, sidebar links, navigation |

All screens reuse the existing UI kit (`DataTable`, `StatCard`, `AsyncSection`,
`Modal`, `ConfirmDialog`, `StatusBadge`, `Pagination`) with loading, empty,
success, and error states.

## 4. Files changed in the review/verification pass

| File | Change |
| ---- | ------ |
| `backend/.../service/UserService.java` | **Bug fix:** user deletion now also rejects users referenced by **book requests** (`409` with a clear message). Previously only loans and reservations were guarded; a member with only book requests would hit a raw FK violation surfaced as `500`. |
| `backend/src/test/.../controller/UserApiTest.java` | Added regression test `deleteReferencedByBookRequestReturns409`. |
| `backend/src/main/resources/application.properties` | Restored env-var indirection documented in the README: `spring.datasource.username=${DB_USERNAME:root}`, `spring.datasource.password=${DB_PASSWORD:root}`, `app.security.jwt.secret=${JWT_SECRET:<dev placeholder>}` (a stray leading quote was also removed). Added documented `library.seed.enabled=${LIBRARY_SEED_ENABLED:false}`. Local behaviour is unchanged (same fallbacks), but real env vars now take effect again. |
| `README.md` | Phase 8 documentation: directory structure, domain model, API and permission matrices, seed/demo accounts, new "Admin dashboard and request workflow (Phase 8)" section, phase status. |

## 5. Database and migrations

- **No migration files exist or were added.** The project intentionally relies on
  Hibernate `ddl-auto` (`update` locally) and the README defers Flyway/Liquibase
  to a future phase; the review did not rewrite that policy.
- The schema change introduced by this feature (`book_requests` table plus
  `users.role` now including `ADMIN`) is additive; existing tables were not
  modified and no existing data is touched.
- Seeder safety: natural-key idempotency (email, ISBN, copy code, user+book),
  skip-if-exists, one transaction (rollback on failure), nothing deleted.

## 6. Security verification

- Students cannot call staff endpoints: `GET /book-requests` (list-all),
  approve/reject, `GET /dashboard/stats`, loans/fines/users administration all
  require `LIBRARIAN`/`ADMIN` (backend `SecurityConfig`; covered by
  `BookRequestApiTest.memberCannotListAllRequests`, `memberCannotApprove`,
  `AuthorizationApiTest`, `DashboardStatsApiTest`).
- Librarians cannot manage privileged accounts (`UserService.requirePrivilege` →
  `403`; `UserApiTest.librarianCannotCreatePrivilegedAccount`,
  `librarianCannotPromoteMemberToLibrarian`, `librarianCannotDeleteLibrarian`).
- Frontend routes are guarded per role (`RequireRole`), but the client role is
  treated as UX only — the backend is the authority.
- Responses never include password hashes; user DTOs omit the password field
  entirely (asserted in tests with `not(containsString("password"))`).
- Approve/reject/issue/return all use the existing BCrypt + JWT stack unchanged.

## 7. Verification results

| Layer | Command | Result |
| ----- | ------- | ------ |
| Backend H2 suite | `mvn -f backend/pom.xml clean verify` | **BUILD SUCCESS — 216 tests, 0 failures, 0 errors, 6 skipped** (the 6 skips are the opt-in `MySqlIntegrationTest`, gated on `PHASE7_MYSQL_URL`) |
| Frontend lint | `npm --prefix frontend run lint` | **0 errors**, 1 pre-existing warning (`AuthContext.jsx` react-refresh/only-export-components) |
| Frontend tests | `npm --prefix frontend test` | **17 files / 68 tests passed** |
| Frontend build | `npm --prefix frontend run build` | **Success** (399 kB JS, 18 kB CSS) |
| Live HTTP smoke (real MySQL 8.0.46) | packaged jar + disposable DB `smart_library_phase8_verify`, seed enabled | **18/18 checks passed** (see below) |

Workflow behaviours covered by `BookRequestApiTest` (MockMvc, H2):

- member creates a pending request; duplicate pending request → `409`
- member sees only own requests; another member's request → `404`; list-all → `403`
- approve assigns an available copy, creates the loan, links it to the request
- second approve → `409`; reject after approve → `409`
- approve with no available copy → `409`; explicit copy selection; copy of a
  different book → `400`
- reject sets status + note; staff can filter by status

Demo accounts (seed with `LIBRARY_SEED_ENABLED=true`, password `Demo123!`):

| Account | Role |
| ------- | ---- |
| `demo.admin@example.com` | ADMIN |
| `demo.librarian1@example.com`, `demo.librarian2@example.com` | LIBRARIAN |
| `demo.member01@example.com` … `demo.member12@example.com` | MEMBER |

The seed creates 7 **pending** requests (plus 3 approved, 3 rejected), 16 active
loans (6 overdue), fines in UNPAID/PAID/WAIVED, and 24 reservations.

## 8. Live HTTP smoke test (real MySQL 8.0.46)

The packaged jar was run against a **dedicated, disposable** database
(`smart_library_phase8_verify`, dropped afterwards) with seeding enabled, and the
full workflow was exercised over HTTP:

| # | Check | Result |
| - | ----- | ------ |
| 1 | `GET /health` (public) | `200 UP` |
| 2 | Logins for seeded member / librarian / admin | correct roles returned |
| 3 | `GET /dashboard/stats` (librarian) | `200` — books=50, copies=173, available=148, loaned=16, students=12, librarians=2, pending=7, active=16, overdue=6, outstanding fines=14.00 |
| 4 | Member → stats / list-all / approve; anon → stats / requests | `403`, `403`, `403`, `401`, `401` |
| 5 | Member submits a request (`bookId` 10) | `201` — `PENDING`, correct title |
| 6 | Duplicate pending request for the same book | `409` |
| 7 | Librarian lists `status=PENDING` | `200` — 8 pending after the new one |
| 8 | Librarian approves a seeded pending request | `200` — `APPROVED`, decider recorded, loan `ACTIVE` with copy code + due date |
| 9 | Copy of that book flipped to `LOANED` | confirmed |
| 10 | Second approval of the same request | `409` |
| 11 | Librarian rejects the member's request with a note | `200` — `REJECTED`, note stored |
| 12 | Second rejection of the same request | `409` |
| 13 | Member reads own requests | statuses show `APPROVED` / `REJECTED` |
| 14 | Member reads own loans | new loan present, `ACTIVE` |
| 15 | Another member reads someone else's request | `404` (not `403`) |
| 16 | Librarian creates an `ADMIN` account | `403` |
| 17 | Admin creates a librarian account | `201`; response contains no password field |
| 18 | Admin deletes a user referenced by a book request | `409` (the fix from §4, clear message instead of a raw FK/`500`) |

Seed log (idempotent, first run): `users: 15 created / 0 skipped, categories: 12,
books: 50, book copies: 173, loans: 40, fines: 10, reservations: 24, book
requests: 13`.

## 9. Honest boundaries and remaining issues

- **No browser E2E run.** As in Phase 7, there is no browser automation
  framework; verification is MockMvc/integration-test level, a production
  frontend build, and the live HTTP smoke test above. UI rendering was reviewed
  manually, not scripted.
- **The opt-in `MySqlIntegrationTest` was still skipped** (env-gated). The live
  smoke test in §8 covers real MySQL behaviour for this feature, but the formal
  integration-test class itself was not run in this phase.
- **JWT secret fallback.** `application.properties` now carries a *well-known
  development-only* placeholder so local runs start without configuration. The
  README documents that a real secret must be set outside local development;
  the project still has no startup failure for a missing secret in dev.
- **No migration framework.** Schema evolution still depends on `ddl-auto`;
  adopting Flyway/Liquibase remains deferred, as before.
- **Pre-existing lint warning** in `AuthContext.jsx` (react-refresh) predates
  this phase and is harmless.
- **Approve does not yet let staff pick the copy in the UI** (the API supports an
  explicit `bookCopyId`; the UI approves with automatic selection). A copy-picker
  would be a small follow-up.
