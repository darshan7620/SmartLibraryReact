# Phase 7 — Integration and Regression Testing: Report

## 1. Phase Summary

Phase 7 verifies the **existing** Phase 1–6 implementation across multiple independent
layers and records the results honestly. It adds **no new business features**, changes
**no endpoint, DTO, entity, security rule, or frontend behaviour**, upgrades **no
dependency**, and introduces **no migrations**. Its deliverables are tests, a live
verification pass, and this report.

Work performed:

- Re-ran the full backend H2 regression suite and the frontend Vitest suite.
- Added targeted **backend integration tests** for cross-record consistency, state
  transitions, ownership, and clock-driven policy.
- Added an **opt-in MySQL 8 integration test** (`MySqlIntegrationTest`) that verifies
  the generated schema, constraints, decimal/enum storage, an end-to-end API workflow,
  and concurrency on real InnoDB row locks.
- Added **frontend component tests** for member reservation cancellation, member fine
  display, and librarian fine pay/waive flows.
- Ran a **live HTTP smoke test** against the packaged backend on MySQL.
- Updated `README.md` and added this report.

## 2. Scope and Constraints

Honored constraints:

- No Phase 8 work started.
- No new business features.
- No backend API-contract, DTO, security-policy, or schema changes (one test-only
  schema assertion was corrected — see §14).
- No dependency upgrades.
- No Flyway/Liquibase or other migrations.
- No test was silenced, skipped, or weakened to force a pass; the MySQL class is
  **intentionally opt-in** and reports as skipped when its environment is absent.
- Distinct verification layers are labelled distinctly throughout; a mocked frontend
  test or an H2 test is never described as a "live" or "MySQL" test.

## 3. Environment and Tooling

| Component | Version / detail |
| --------- | ---------------- |
| OS / shell | Windows 11, PowerShell 5.1 |
| Java | 21.0.12 |
| Maven | 3.9.16 |
| Node / npm | 24.17.0 / 11.13.0 |
| Spring Boot | 4.1.1 (Spring Framework 7.0.9, Hibernate 7.4.5.Final) |
| MySQL | 8.0.46 (service `MySQL80`), client `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe` |
| Frontend | React 19.3.0, Vite 8.3.4, Vitest 5.0.4 |

MySQL access uses the local `root` account. A **dedicated, disposable** database
`smart_library_phase7` (utf8mb4 / utf8mb4_unicode_ci) was created for verification.
Other databases on the instance were never touched.

## 4. Verification Approach

Four layers, each proving something the others do not:

| Layer | Mechanism | Requires |
| ----- | --------- | -------- |
| Backend H2 suite | Spring Boot Test + MockMvc, in-memory H2 (MySQL mode) | nothing |
| MySQL 8 integration test | Spring Boot Test + MockMvc with a real MySQL datasource | MySQL + env vars |
| Frontend suite | Vitest + React Testing Library, **mocked** API | nothing |
| Live HTTP smoke | `Invoke-WebRequest` against a running server + MySQL | backend + MySQL |

`MockMvc` exercises real controllers, filters, security, and transactions but not a
socket; the live smoke test is the only layer that drives the server over TCP/HTTP. A
scripted browser was **not** used (no E2E framework exists).

## 5. Baseline (pre-Phase-7)

Recorded before any Phase 7 additions and identical to the Phase 6 result:

- Backend H2: `Tests run: 168, Failures: 0, Errors: 0, Skipped: 0`.
- Frontend: `Test Files 11 passed (11)`, `Tests 43 passed (43)`.
- Frontend build: exit 0.

## 6. Backend Regression (H2) — PASS

Command:

```powershell
mvn -f "D:\SmartLibrary\backend\pom.xml" clean verify
```

Result: **BUILD SUCCESS**, `Tests run: 190, Failures: 0, Errors: 0, Skipped: 6`.

Of the 190, **184 executed** (168 baseline + 16 new H2 tests) and **6 were skipped**
(`MySqlIntegrationTest`, opt-in). No pre-existing test was modified or removed.

## 7. Backend Integration Tests Added (H2)

Four new classes, 16 tests total. All pass.

### 7.1 `controller/LoanWorkflowConsistencyTest` (4 tests)

- Issuing an unavailable copy returns `409` and leaves the copy `MAINTENANCE` with zero
  loans created (atomic rollback).
- An invalid due date returns `400` and leaves the copy `AVAILABLE` with no loan.
- Returning a loan twice does not create a second fine (fine count stays 1).
- Overdue boundary: a return one day past due is overdue; a future return is not;
  `daysOverdue` is correct and the overdue list contains exactly that loan.

### 7.2 `controller/ReservationWorkflowApiTest` (6 tests)

- A member cannot cancel another member's reservation (`404`, not `403`).
- The owner can cancel a `READY_FOR_PICKUP` reservation.
- Marking an already-ready reservation ready returns `409`.
- Fulfilling a cancelled reservation returns `409`.
- Creating a reservation sets `expiresAt` to reservation time + configured hold hours
  (48 h) with `queuePosition` 1.
- A member cannot fulfill a reservation (`403`).

### 7.3 `controller/FineTransitionApiTest` (4 tests)

- A member cannot waive a fine (`403`).
- Waiving an already-waived fine returns `409`.
- Waiving after payment returns `409`.
- A late return produces a fine at the configured rate with `BigDecimal` scale 2
  (`7 × 0.50 = 3.50`), status `UNPAID`, `paidAt` null.

### 7.4 `service/FixedClockLoanPolicyTest` (2 tests)

Registers a `@Primary` fixed `Clock` (2026-06-10) to prove time-dependent behavior is
driven by the injected `Clock`, not the system clock:

- Returning a loan overdue by 7 days stamps the fixed return date and assesses `3.50`.
- Overdue evaluation reflects the fixed date (`daysOverdue` 10).

## 8. MySQL Integration Testing — PASS (opt-in)

Class: `com.smartlibrary.mysql.MySqlIntegrationTest`, gated by
`@EnabledIfEnvironmentVariable(named = "PHASE7_MYSQL_URL", matches = ".+")` with
`@DynamicPropertySource` supplying the MySQL datasource and `ddl-auto=create-drop`.

Command (dedicated DB; password supplied out-of-band, not committed):

```powershell
$env:PHASE7_MYSQL_URL      = "jdbc:mysql://localhost:3306/smart_library_phase7?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
$env:PHASE7_MYSQL_USER     = "root"
$env:PHASE7_MYSQL_PASSWORD = "<local password>"
mvn -f "D:\SmartLibrary\backend\pom.xml" test -Dtest=MySqlIntegrationTest
```

Result: `Tests run: 6, Failures: 0, Errors: 0, Skipped: 0`, **BUILD SUCCESS**.

Coverage (6 tests):

1. Schema exists with the expected tables, unique constraints (`users.email`,
   `books.isbn`, `categories.name`, `book_copies.copy_code`, `fines.loan_id`), the
   composite `idx_loans_status_due` index, all expected foreign keys, string-backed
   enum columns, and `fines.amount` as `decimal(12,2)`.
2. Duplicate email is rejected by the database (`DataIntegrityViolationException`).
3. `decimal`/enum values round-trip: `3.50` persists with scale 2; raw SQL returns
   `MEMBER` / `UNPAID` strings.
4. End-to-end API workflow via MockMvc: register → login → librarian creates
   category/book/copy → issue → member sees the loan → return → reserve → member sees
   the reservation → `401` unauthenticated → `403` for a member calling `/users`.
5. Concurrent issue of the same copy from two threads yields **exactly one** loan on
   real InnoDB row locks (one success, one failure, copy `LOANED`).
6. A failed issue leaves no partial state (rollback).

> When `PHASE7_MYSQL_URL` is unset the class is disabled and the context is never
> created, so `mvn verify` runs entirely on H2 with these 6 reported as skipped.

## 9. Live HTTP Smoke Test — PASS

The packaged jar (`backend/target/smart-library-backend-0.1.0.jar`) was started against
`smart_library_phase7` (`ddl-auto=create-drop`, `JWT_SECRET` set, port 8085) and driven
with `Invoke-WebRequest`.

| # | Check | Expected | Actual |
| - | ----- | -------- | ------ |
| 1 | `GET /api/v1/health` (public) | 200 | 200 |
| 2 | `POST /api/v1/auth/register` | 201 | 201 |
| 3 | `POST /api/v1/auth/login` | 200 + token | 200 + token |
| 4 | `GET /api/v1/books` (member token) | 200 | 200 |
| 5 | `GET /api/v1/loans/mine` (member token) | 200 | 200 |
| 6 | `GET /api/v1/users` (member token) | 403 | 403 |
| 7 | `GET /api/v1/loans` (no token) | 401 | 401 |
| 8 | CORS preflight from `http://localhost:5173` | 200 + `Access-Control-Allow-Origin` | 200, origin echoed |
| 9 | CORS preflight from a disallowed origin | 403, no allow-origin | 403, no allow-origin |

This confirms the real HTTP contract, JWT authentication, RBAC (`401` vs `403`), and CORS
enforcement end-to-end against MySQL. The dedicated database was emptied afterward (the
smoke server was force-stopped, so its residual tables were dropped manually and the
count re-verified as 0).

## 10. Frontend Regression (Vitest) — PASS

Command:

```powershell
npm --prefix frontend test
```

Result: `Test Files 14 passed (14)`, `Tests 54 passed (54)`, **exit 0**. Baseline was
11 files / 43 tests; three files / eleven tests were added.

## 11. Frontend Integration Tests Added

| File | Tests | Focus |
| ---- | ----: | ----- |
| `pages/member/MyReservationsPage.test.jsx` | 4 | List with queue/status; cancel after confirmation; dialog stays open with error on failure; empty state |
| `pages/member/MyFinesPage.test.jsx` | 3 | Amount/status/loan reference; paid fine settles; empty state |
| `pages/librarian/LibrarianFinesPage.test.jsx` | 4 | Pay-after-confirm + reload; waive-after-confirm; error surfaced; actions only for `UNPAID` |

These are **component tests against a mocked API**; they verify UI behaviour and contract
usage, not a live server.

## 12. Frontend Production Build — PASS

Command: `npm --prefix frontend run build`.
Result: exit 0, **136 modules transformed**, built in ~570 ms; `dist/assets/index-*.js`
387.75 kB (gzip 117.42 kB).

## 13. Per-Category Status

| Category | Status | Notes |
| -------- | ------ | ----- |
| Backend unit/service (H2) | **PASS** | 184 executed, 0 failures |
| Backend integration (H2, MockMvc) | **PASS** | Includes 16 new Phase 7 tests |
| MySQL 8 integration | **PASS** | 6 tests; opt-in, verified against MySQL 8.0.46 |
| Frontend component (mocked API) | **PASS** | 14 files / 54 tests |
| Frontend production build | **PASS** | exit 0 |
| Live HTTP smoke (server + MySQL) | **PASS** | 9/9 checks |
| Browser end-to-end | **NOT RUN** | No browser/E2E framework in the project |
| Load / performance testing | **NOT RUN** | Out of scope for Phase 7 |
| Security penetration testing | **NOT RUN** | Out of scope; RBAC/CORS only smoke-tested |
| Database migrations (Flyway/Liquibase) | **N/A** | Deliberately deferred (unchanged) |

There are **no FAIL** or **BLOCKED** items.

## 14. Defects and Observations

No **functional** defect was found in the backend, frontend, or their contract.

| # | Item | Classification | Detail | Severity |
| - | ---- | -------------- | ------ | -------- |
| 1 | MySQL enum columns are native `ENUM`, not `VARCHAR` | Test-only (corrected) | The first MySQL schema assertion expected `varchar`; MySQL 8 + Hibernate create native `ENUM(...)` string columns (values are enum names, never ordinals). The assertion was broadened to accept `varchar` or `enum` and value round-tripping is asserted separately. No production code changed. | None |
| 2 | Force-stopping the smoke server skipped Hibernate's `create-drop` | Environment/process (cleaned up) | `Stop-Process -Force` bypassed graceful shutdown, leaving 7 tables in the dedicated DB. The tables were dropped and the DB re-verified empty. No code impact. | None |
| 3 | Browser E2E not available | Verification gap | The project contains no browser E2E runner; a rendering-level test was not performed. | Low (documented) |

## 15. Real MySQL-8 Schema Observation

On MySQL 8, Hibernate renders `@Enumerated(EnumType.STRING)` columns as native
`ENUM('MEMBER','LIBRARIAN')` etc., while H2 uses `VARCHAR`. Both are string-backed, so
stored values remain readable enum names — verified directly with raw SQL
(`SELECT role FROM users`, `SELECT status FROM fines`). `fines.amount` is created as
`decimal(12,2)` on MySQL, matching the entity's `precision = 12, scale = 2`.

## 16. Verification Boundary (what was and was not tested)

- **Tested:** H2 backend suite (184 executed), MySQL 8 integration (6 tests), frontend
  component suite (mocked API), production build, and a live HTTP smoke test against a
  running server + MySQL.
- **Not tested:** browser rendering / real DOM interaction end-to-end, load and
  performance characteristics, and security penetration. The frontend tests mock the
  API layer; the live smoke test uses HTTP requests, not a browser.

## 17. Files Created / Modified

Created (tests):

- `backend/src/test/java/com/smartlibrary/controller/LoanWorkflowConsistencyTest.java`
- `backend/src/test/java/com/smartlibrary/controller/ReservationWorkflowApiTest.java`
- `backend/src/test/java/com/smartlibrary/controller/FineTransitionApiTest.java`
- `backend/src/test/java/com/smartlibrary/service/FixedClockLoanPolicyTest.java`
- `backend/src/test/java/com/smartlibrary/mysql/MySqlIntegrationTest.java`
- `frontend/src/pages/member/MyReservationsPage.test.jsx`
- `frontend/src/pages/member/MyFinesPage.test.jsx`
- `frontend/src/pages/librarian/LibrarianFinesPage.test.jsx`

Created (docs): `docs/PHASE-7-REPORT.md` (this file).

Modified: `README.md` (Phase 7 status, integration-testing section, test counts, docs
list). The live smoke script lives only in the OS temp directory and is not part of the
repository.

**No production (`src/main`) file was created, modified, or deleted.** Phase 1–6 reports
are unchanged.

## 18. Exact Commands and Results

| Command | Result |
| ------- | ------ |
| `mvn -f D:\SmartLibrary\backend\pom.xml clean verify` | BUILD SUCCESS — 190 run, 0 failures, 0 errors, 6 skipped |
| `mvn ... test -Dtest=MySqlIntegrationTest` (env set) | BUILD SUCCESS — 6 run, 0 failures |
| `npm --prefix frontend test` | exit 0 — 14 files / 54 tests passed |
| `npm --prefix frontend run build` | exit 0 — 136 modules, ~570 ms |
| Live smoke (`Invoke-WebRequest` vs server on MySQL) | 9/9 checks as expected |

## 19. Acceptance Criteria Checklist

- [x] Full backend regression re-run and green (184 executed, 0 failures).
- [x] Frontend suite re-run and green (54 tests).
- [x] Production build succeeds.
- [x] Real MySQL 8 schema, constraints, decimal/enum storage, and workflow verified.
- [x] Concurrency behavior verified on real InnoDB locks (exactly one loan).
- [x] Rollback on failed transitions verified.
- [x] Ownership and `401`/`403` distinctions verified (H2 and live).
- [x] CORS allow/deny verified over real HTTP.
- [x] Cross-record consistency (copy state, single fine) verified.
- [x] No production behavior, contract, security rule, or schema changed.
- [x] Verification layers clearly distinguished; no test silenced or weakened.
- [x] README updated and this report written.

## 20. Final Assessment

Phase 7 is **complete and verified**. Every category is **PASS**; two out-of-scope
categories (browser E2E, load testing) are explicitly **NOT RUN**. The implementation
behaves correctly on H2 and on **real MySQL 8**, under concurrency, and over live HTTP,
with authentication, RBAC, and CORS all confirmed. No functional defect was found; the
single correction was a test-only MySQL `enum`-vs-`varchar` schema assertion.

**Next phase (awaiting explicit approval):** none started. Candidate future work remains
browser E2E automation, database migrations (Flyway/Liquibase), and token hardening —
all deliberately deferred.
