# PHASE 10 FINAL AUDIT - SmartLibrary

Date: 2026-12-07
Scope: full repository audit after Phases 1-9. Audit/verification only. No backend/DB/Java/Maven files deleted. No Phase 11 started.

## Overall migration status
**Conditionally migration-complete for frontend business functionality, with legacy backend artifacts still present.**

- All in-scope business modules used by the React UI (auth/session, catalog/categories/books/copies, users/members, book requests, loans/returns, fines, reservations, admin dashboard stats) are backed by the browser Local Storage service/repository layer.
- No active frontend page/component imports `frontend/src/api/client.js` or makes direct HTTP/fetch/XHR/WebSocket calls.
- The only remaining HTTP backend client is legacy `frontend/src/api/client.js` (Axios + `VITE_API_BASE_URL`), which is unused by active app code but still present and still covered by a unit test; `axios` remains in `package.json`.
- The Spring Boot backend, DB config/migrations, and Maven/Java files remain in the repo by design (not removed).

## Completed modules (Phases 1-9 evidence + current audit)

| Module | Frontend API adapter | Local service/storage backing | Status |
|---|---|---|---|
| Auth/session | `src/api/auth.js` | `src/services/authService.js`, `src/storage/session.js`, `src/lib/password.js`, Local Storage users | Complete (local) |
| Books | `src/api/books.js` | `src/services/bookService.js`, `src/repositories/books.js`, `src/storage/db.js` | Complete (local) |
| Book copies | `src/api/bookCopies.js` | `src/services/bookCopyService.js`, `src/repositories/bookCopies.js` | Complete (local) |
| Categories | `src/api/categories.js` | `src/services/categoryService.js`, `src/repositories/categories.js` | Complete (local) |
| Users/members | `src/api/users.js` | `src/services/userService.js`, `src/repositories/users.js` | Complete (local) |
| Book requests | `src/api/bookRequests.js` | `src/services/bookRequestService.js`, `src/repositories/bookRequests.js` | Complete (local) |
| Loans/borrowing | `src/api/loans.js` | `src/services/loanService.js`, `src/repositories/loans.js` | Complete (local) |
| Loan returns | `src/api/loans.js` (`returnLoan`) | `src/services/loanService.js` atomic return + fine assessment | Complete (local) |
| Fines | `src/api/fines.js` | `src/services/fineService.js`, `src/repositories/fines.js` | Complete (local) |
| Reservations | `src/api/reservations.js` | `src/services/reservationService.js`, `src/repositories/reservations.js` | Complete (local) |
| Dashboard stats (admin) | `src/api/dashboard.js` | `src/services/dashboardService.js` | Complete (local) |
| Librarian/member overview pages | no dashboard API / local list APIs | existing local list services | Complete (local) |

## STEP 1 - Frontend dependency audit

### Search findings (active source)
Searched `frontend/src/**/*.{js,jsx}` for Axios/HTTP/backend/fetch/WebSocket patterns.

- `axios` import / client creation: **only** `src/api/client.js` (and test `src/api/client.test.js`).
- `VITE_API_BASE_URL` / `localhost:8080`: **only** `src/api/client.js` and `.env.example`.
- `apiClient` usage: **only** `src/api/client.js` and `src/api/client.test.js`. No active API module/page/component imports it.
- Direct HTTP from components/pages: **none found**.
- `fetch()`, `XMLHttpRequest`, `EventSource`, `WebSocket`, `sendBeacon`: **none found** in frontend source.
- `api/v1` string appears in local adapters/services/tests as a path label for Axios-shaped error compatibility (not a network call). This is compatibility metadata.

### API module classification (`frontend/src/api`)

| File | Classification | Evidence / notes |
|---|---|---|
| `auth.js` | Fully localStorage-backed | Delegates to `services/authService.js`; uses `toApiError`; no HTTP client. |
| `books.js` | Fully localStorage-backed | Delegates to `services/bookService.js`. |
| `bookCopies.js` | Fully localStorage-backed | Delegates to `services/bookCopyService.js`. |
| `bookRequests.js` | Fully localStorage-backed | Delegates to `services/bookRequestService.js`. |
| `categories.js` | Fully localStorage-backed | Delegates to `services/categoryService.js`. |
| `dashboard.js` | Fully localStorage-backed | Delegates to `services/dashboardService.js` (Phase 9). |
| `fines.js` | Fully localStorage-backed | Delegates to `services/fineService.js`. |
| `loans.js` | Fully localStorage-backed | Delegates to `services/loanService.js` (includes return). |
| `reservations.js` | Fully localStorage-backed | Delegates to `services/reservationService.js`. |
| `users.js` | Fully localStorage-backed | Delegates to `services/userService.js`. |
| `client.js` | Unused legacy code (backend-dependent implementation) | Axios client, reads `VITE_API_BASE_URL`, defaults to `http://localhost:8080/api/v1`; **not imported by active app code**. |
| `client.test.js` | Legacy test tied to unused legacy client | Tests axios interceptor behavior of `client.js`; only import of `client.js`. |
| `catalogAdapters.test.js` | Test (local adapter contract) | Verifies local adapters; no backend dependency. |
| `borrowingAdapters.test.js` | Test (local adapter contract) | Verifies local adapters; no backend dependency. |
| `userAdapters.test.js` | Test (local adapter contract) | Verifies local adapters; no backend dependency. |

### External integrations
- **None identified.** No third-party runtime API integrations beyond browser Local Storage / Web Crypto (used by local password hashing). No maps/payments/email/analytics HTTP integrations found.

## STEP 2 - Business module verification (code audit)

Verified by inspecting services, adapters, repositories, routes, and existing tests:
- **Auth/session**: local login/register/me against Local Storage users; PBKDF2 password hashing/verification; session stored in `smartlibrary.auth` with expiry; startup re-validation; expired/invalid sessions cleared. No JWT/backend/Axios interceptor in active path.
- **Users/members**: local CRUD/list/get with role/search/pagination and validation; staff guards.
- **Catalog/categories/books/copies**: local CRUD/list/get/filter/pagination with referential integrity and validation.
- **Book requests**: local create/list/approve/reject/cancel rules preserved by service/repo logic and tests.
- **Loans/issue/return**: local issue/list/get plus return flow; return is atomic via single `mutate()` (clone+validate+write only on success). Overdue/fine assessment follows backend rules (due date strictly before today; whole days; `0.50/day`; HALF_UP 2dp; no overwrite of PAID/WAIVED).
- **Fines**: local list/get/pay/waive; statuses `UNPAID|PAID|WAIVED`; only UNPAID -> PAID/WAIVED; member ownership guarded (non-owner gets 404).
- **Reservations**: local create/list/get/cancel/ready/fulfill; 48h hold; queue `max active + 1`; one active reservation per member/book; effective expiry derived for WAITING/READY_FOR_PICKUP past `expiresAt`.
- **Dashboard stats**: local staff-only computation matching backend fields/rules.
- **Role-based access**: route guards (`RequireRole`) + service guards (`requireSession/requireStaff`) + ownership checks in services. Browser-side checks are usability only (documented).

No working modules were rewritten in this phase.

## STEP 3 - Storage architecture audit

Inspected: `src/storage/*`, `src/services/*`, `src/api/*`, auth context/provider, error handling, validation, repositories.

Findings:
- **Schema/bootstrap**: `storage/db.js` owns key access, schema-versioned document, backup (`smartlibrary.db.backup`), validation, migration hook (`applyMigrations`), and first-run async seed build. `App.jsx` gates rendering until `initializeDb()` completes.
- **Validation/corruption handling**: stored data parsed/validated (`storage/validate.js` + repository validators). Corrupted/invalid/unavailable/quota/unsupported-schema cases surface as typed storage errors (`StorageCorruptionError`, `StorageUnavailableError`, `StorageQuotaError`, `UnsupportedSchemaVersionError`) and are rendered by existing error UI (`App.jsx` / `getErrorMessage`).
- **Atomicity**: mutations go through synchronous `mutate()` (read -> clone -> callback -> validate -> write). A thrown error prevents write; no partial committed write from a failed mutation callback. Loan return/fine/copy update uses this pattern.
- **IDs/counters**: repositories use stored counters (`db.counters`) via repository helpers; tests cover CRUD/id behavior.
- **Consistency**: referential integrity checks in validation/repository logic (book/category/copy/loan/fine/reservation/request links). Services enforce business-state transitions.
- **Session persistence**: session stored separately (`smartlibrary.auth`) with expiry (`SESSION_DURATION_MS`), cleared on expiry/invalid shape; startup re-validates against local users.
- **Duplication**: adapters are thin wrappers over services (expected). Business rules are centralized in services/repositories; no unexpected duplicate backend-calculation path found in UI.
- **Limitations (browser localStorage)**:
  - Capacity limited by browser quota (typically a few MB per origin); large datasets/media unsuitable.
  - No cross-device sync, no multi-user server concurrency, no server-side audit trail.
  - Data is client-editable/clearable (DevTools, browser clear-data). Auth/role checks are not production security.
  - Single-browser-profile persistence only; private mode/cleared storage resets data.
  - No transactional durability beyond JS single-threaded mutate + localStorage write; power loss mid-write is still a browser-storage risk (backup key mitigates some corruption cases).

## STEP 4 - Runtime independence verification

### Commands / setup
- Built frontend: `npm run build` (pass).
- Started static preview server: `npm run preview -- --host 127.0.0.1 --port 4173` (local static server for `dist`).
- Confirmed backend port not listening: no process on localhost:8080/5173 before check.
- Browser smoke check: headless Microsoft Edge (CDP) against `http://127.0.0.1:4173`.

### Observed results
- Login page loaded (`/login`, HTTP 200, app rendered). No requests to `localhost:8080` / `127.0.0.1:8080`.
- **Admin login (local demo):** `demo.admin@example.com` / `Demo123!` signed in; redirected to `/admin/dashboard`; dashboard rendered library totals (titles/copies/available/on loan/pending requests/active loans/overdue/outstanding fines/students/librarians).
- **Librarian login (local demo):** `demo.librarian1@example.com` / `Demo123!` signed in from `/login`; redirected to `/librarian/dashboard`; dashboard rendered counts.
- **Member login (local demo):** `demo.member01@example.com` / `Demo123!` signed in; redirected to `/dashboard`; member overview rendered active/overdue/reservations/outstanding fines.
- **Network verification:** captured browser requests during the smoke run; `bad` (localhost:8080/127.0.0.1:8080) = `[]`. Requests observed were only local preview assets/pages (`127.0.0.1:4173/...`) and an inline `data:` SVG favicon.

### Evidence-bound caveat
- This was a runtime smoke (login + dashboard load + network capture) against the production build with backend stopped. It did **not** click through every CRUD form in-browser during this phase.
- Functional CRUD behavior is covered by the automated test suite (307 passing) and prior phase verifications; no backend endpoints were contacted during the smoke run.
- One scripted navigation to `/login/librarian` after forced storage clear rendered the app's 404 during static-preview automation timing; a normal librarian login via `/login` succeeded and loaded `/librarian/dashboard`. This did not indicate backend dependency.

## STEP 5 - Legacy dependency investigation

### `frontend/src/api/client.js`
- **Purpose now:** legacy Axios backend client (base URL env/default, bearer-token interceptor, 401 handler hook).
- **Imported by active app code:** no.
- **Imported by:** `frontend/src/api/client.test.js` only.
- **Active modules depending on it:** none.
- **Env vars used:** `VITE_API_BASE_URL` (default `http://localhost:8080/api/v1`). `.env.example` still documents it.
- **Would removal affect existing functionality?** Not active runtime functionality. Removal would break `client.test.js` and require removing/adjusting `axios` dependency and `.env.example` comment; no page/service/adapter runtime path depends on it.

### Other legacy backend-config/dependency candidates (not removed)
- `frontend/package.json` dependency: `axios` (unused by active runtime; used by legacy client/test).
- `frontend/.env.example`: contains `VITE_API_BASE_URL=http://localhost:8080/api/v1`.
- `frontend/src/api/client.js`, `frontend/src/api/client.test.js`.
- Footer/static text "Built with React and Spring Boot" appears in UI shell (cosmetic text only, not a dependency).

## STEP 6 - Regression verification

Run in `frontend/`:

| Command | Phase 10 result | Phase 9 result (recorded) | Comparison |
|---|---|---|---|
| `npm test -- --run` | PASS (38 files, 307 tests) | PASS (38 files, 307 tests) | Same pass count; no regression |
| `npm run lint` | PASS (0 errors, 2 warnings) | PASS (0 errors, 2 warnings) | Same warnings (pre-existing): `src/auth/AuthContext.jsx`, `src/pages/PortalLoginPage.jsx` (`react-refresh/only-export-components`) |
| `npm run build` | PASS (`vite build`, built successfully) | PASS | Pass/no regression |

No tests were removed or weakened. No production code changes were required for Phase 10.

## STEP 7 - Backend removal candidates (summary)
See `PHASE-10-BACKEND-REMOVAL-PLAN.md` for full manifest/classification.

High-level candidates after explicit approval:
- Spring Boot/Java/Maven: `backend/`, `pom.xml` (if only backend), Maven wrapper files.
- DB/migrations: `backend/src/main/resources/db/migration/*`, `application*.yml/properties`, docker-compose DB services if present.
- Frontend legacy backend remnants: `frontend/src/api/client.js`, `frontend/src/api/client.test.js`, `axios` dependency, `VITE_API_BASE_URL` in `.env.example`.
- Must preserve: frontend app/source/tests/build config, storage/services/repositories, docs, git history.

## STEP 8 - Known limitations / files requiring attention
- `frontend/src/api/client.js` + `client.test.js` + `axios` + `.env.example` backend URL remain (legacy/cleanup candidates).
- Auth/permissions are client-side only (localStorage is user-editable); not production-grade security.
- LocalStorage capacity/single-browser/no-sync limitations apply.
- Dashboard "reports" do not exist as separate report endpoints/screens; only dashboard stats were required and migrated.
- No browser-level automated E2E suite in repo; runtime smoke was performed manually via CDP and functional coverage relies on Vitest suite.

## Final recommendation
**Ready for a controlled Phase 11 cleanup/removal planning execution only after explicit approval.** Before destructive removal, remove/retire legacy frontend backend client+test+env+axios dependency together, and re-run tests/lint/build.
