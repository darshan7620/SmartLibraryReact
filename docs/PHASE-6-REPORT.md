# Phase 6 — Frontend and API Integration: Implementation and Verification Report

## 1. Phase Summary

Phase 6 turns the Phase 1–5 backend into a usable full-stack application by
implementing the React frontend and wiring it to the existing REST API:

- **Public experience** — landing page, catalog search (title / author / ISBN) with
  pagination, and a book detail page.
- **Authentication** — member self-registration, login (JWT), current-user lookup via
  `GET /auth/me`, logout, and defensive revalidation of a persisted token.
- **Role-aware routing and navigation** — protected member and librarian areas with a
  shared dashboard shell; a non-matching role is sent to a `Forbidden` page.
- **Member dashboard** — own loans (with derived overdue info), own reservations
  (create / cancel), and own fines (status).
- **Librarian console** — catalogue CRUD (categories, books, copies), circulation
  (issue / return / overdue), reservation queue management (ready / fulfill), fine
  management (pay / waive), and user administration.
- **Reusable UI design system** — tables, status badges, forms, modals, confirm
  dialogs, pagination, spinners, empty states, and consistent date/currency/status
  formatting.

Every network call reuses the **existing** Phase 1–5 contracts. **No backend source
file, endpoint path, request/response shape, security rule, entity, or DTO was
modified** to accommodate the UI. All work was confined to the `frontend/` project
plus documentation.

A note on scope: the frontend was verified with an automated component/unit test
suite (Vitest + React Testing Library) that mocks the API, and with a production
build. A live end-to-end run against a running backend on MySQL was **not** performed
in this phase (see §11 for the honest verification boundary).

## 2. Implementation Details

### 2.1 Project layout

| Folder | Responsibility |
| ------ | -------------- |
| `src/api/` | One module per resource plus `client.js` (Axios instance, `VITE_API_BASE_URL`, JWT request interceptor, `401` response interceptor). Components never call Axios directly. |
| `src/auth/` | `tokenStorage` (persisted session), `AuthContext` (user, `login`/`register`/`logout`, startup revalidation), `RequireAuth`, `RequireRole`. |
| `src/components/ui/` | Design-system primitives: `Spinner`, `EmptyState`, `Alert`, `StatusBadge`, `Modal`, `ConfirmDialog`, `Pagination`, `DataTable`, `FormField`, `PageHeader`, `AsyncSection`, `StatCard`. |
| `src/components/` | Public chrome: `Navbar` (auth-aware), `Footer`, `Hero`, `BookSearch`, `FeatureSection`, `FeatureCard`. |
| `src/hooks/` | `useApiResource` — a small loader hook for list/detail fetching with loading/error/empty state. |
| `src/layouts/` | `Layout` (public shell) and `DashboardLayout` (role-aware sidebar). |
| `src/pages/` | Public, `member/`, and `librarian/` screens. |
| `src/utils/` | `format.js` (dates, currency, enum labels, counts) and `errors.js` (status/message/field-error extraction). |
| `src/test/` | `setup.js` (jest-dom, cleanup, `matchMedia` mock) and `testUtils.jsx` (`renderWithProviders` + session fixtures). |

### 2.2 API layer

`src/api/client.js` creates a single Axios instance using `VITE_API_BASE_URL`
(default `http://localhost:8080/api/v1`). A **request interceptor** attaches
`Authorization: Bearer <token>` whenever a session is stored. A **response
interceptor** invokes a centrally registered unauthorized handler on `401` responses,
**except** for `POST /auth/login` and `POST /auth/register`, so a failed login does not
tear down an unrelated session. There is **no retry loop**. Per-resource modules
(`auth`, `books`, `categories`, `bookCopies`, `users`, `loans`, `fines`,
`reservations`) export thin functions that call the client; this keeps endpoint
knowledge in one place.

### 2.3 Authentication and session lifecycle

- `AuthContext` exposes `user`, `token`, `role`, `isAuthenticated`, `isLibrarian`,
  `isMember`, `loading`, `login`, `register`, and `logout`.
- Login stores `{ token, user }` in `tokenStorage` (browser `localStorage` under the key
  `smartlibrary.auth`) and then **revalidates** the identity with `GET /auth/me`. On
  startup, a persisted token is revalidated; if it is invalid/expired the session is
  cleared. This avoids trusting a stale stored profile.
- The `401` handler registered by `AuthContext` clears the session and returns the app
  to a signed-out state, satisfying the "handle expired/invalid tokens" requirement.
- `logout` clears client state and storage only. The API is **stateless**, so there is
  no server-side session to revoke and no token-revocation endpoint exists (documented
  as a contract limitation, not simulated).

### 2.4 Routing and guards

`routes/AppRoutes.jsx` defines:

- Public: `/`, `/catalog`, `/catalog/:bookId`, `/login`, `/register`, `/forbidden`, `*`.
- Member: `RequireRole role="MEMBER"` wrapping `DashboardLayout role="MEMBER"` with
  `/dashboard`, `/dashboard/loans`, `/dashboard/reservations`, `/dashboard/fines`.
- Librarian: `RequireRole role="LIBRARIAN"` wrapping `DashboardLayout
  role="LIBRARIAN"` with `/librarian`, `/librarian/circulation`, `/librarian/overdue`,
  `/librarian/books`, `/librarian/copies`, `/librarian/categories`,
  `/librarian/reservations`, `/librarian/fines`, `/librarian/users`.

`RequireAuth` redirects anonymous visitors to `/login`; `RequireRole` sends an
authenticated user with the wrong role to `/forbidden`. Guards are **UX only** — the
backend independently enforces every rule.

### 2.5 Pages and behaviour

- **`CatalogPage`** — search with a Title/Author/ISBN selector that maps to the correct
  query parameter, paginated via the shared `Pagination` component; loading, empty, and
  error states are distinct.
- **`BookDetailPage`** — shows book metadata; copy **availability is only fetched for
  authenticated users** (reading `/book-copies` requires authentication), otherwise a
  sign-in prompt is shown instead of fabricated availability. Members can create a
  reservation.
- **`LoginPage` / `RegisterPage`** — inline validation (required fields, password length,
  matching confirmation), readable backend errors (including field-level
  `validationErrors`), and success only after the API confirms.
- **Member pages** — `MyLoansPage` uses the derived `overdue`/`daysOverdue`;
  `MyReservationsPage` supports create/cancel where permitted; `MyFinesPage` is
  status-only.
- **Librarian pages** — catalogue CRUD, circulation issue/return, overdue list,
  reservation ready/fulfill, fine pay/waive, and user administration. Destructive
  actions use `ConfirmDialog`; errors surface the API message.

## 3. Files Created / Modified / Deleted

### Created (frontend source)

- `frontend/vitest.config.js`
- `frontend/src/api/client.js`, `auth.js`, `books.js`, `categories.js`, `bookCopies.js`,
  `users.js`, `loans.js`, `fines.js`, `reservations.js`
- `frontend/src/auth/tokenStorage.js`, `AuthContext.jsx`, `RequireAuth.jsx`,
  `RequireRole.jsx`
- `frontend/src/hooks/useApiResource.js`
- `frontend/src/utils/format.js`, `errors.js`
- `frontend/src/components/ui/` — `Spinner.jsx`, `EmptyState.jsx`, `Alert.jsx`,
  `StatusBadge.jsx`, `Modal.jsx`, `ConfirmDialog.jsx`, `Pagination.jsx`,
  `DataTable.jsx`, `FormField.jsx`, `PageHeader.jsx`, `AsyncSection.jsx`, `StatCard.jsx`
- `frontend/src/layouts/DashboardLayout.jsx`
- `frontend/src/pages/CatalogPage.jsx`, `BookDetailPage.jsx`, `ForbiddenPage.jsx`,
  `NotFoundPage.jsx`
- `frontend/src/pages/member/MemberOverviewPage.jsx`, `MyLoansPage.jsx`,
  `MyReservationsPage.jsx`, `MyFinesPage.jsx`
- `frontend/src/pages/librarian/LibrarianOverviewPage.jsx`, `CirculationPage.jsx`,
  `OverdueLoansPage.jsx`, `ManageBooksPage.jsx`, `ManageCopiesPage.jsx`,
  `ManageCategoriesPage.jsx`, `LibrarianReservationsPage.jsx`, `LibrarianFinesPage.jsx`,
  `ManageUsersPage.jsx`
- `frontend/src/test/setup.js`, `testUtils.jsx`

### Created (frontend tests)

- `frontend/src/utils/format.test.js` (4)
- `frontend/src/utils/errors.test.js` (5)
- `frontend/src/auth/tokenStorage.test.js` (4)
- `frontend/src/api/client.test.js` (4)
- `frontend/src/auth/AuthContext.test.jsx` (5)
- `frontend/src/auth/guards.test.jsx` (4)
- `frontend/src/pages/LoginPage.test.jsx` (4)
- `frontend/src/pages/RegisterPage.test.jsx` (4)
- `frontend/src/pages/CatalogPage.test.jsx` (4)
- `frontend/src/pages/member/MyLoansPage.test.jsx` (2)
- `frontend/src/pages/librarian/CirculationPage.test.jsx` (3)

### Modified

- `frontend/package.json` — added dev-dependencies and the `test` / `test:watch`
  scripts.
- `frontend/src/components/Navbar.jsx` — auth-aware links, user display, logout.
- `frontend/src/components/Footer.jsx` — links real routes.
- `frontend/src/components/BookSearch.jsx` — navigates to `/catalog?q=…`.
- `frontend/src/App.jsx` — wraps the route tree in `AuthProvider`.
- `frontend/src/routes/AppRoutes.jsx` — full public/member/librarian route tree.
- `frontend/src/index.css` — appended styles for the new components/pages (~880 lines)
  using the existing design tokens.
- `README.md` — Phase 6 sections, structure, test instructions, status.
- `docs/PHASE-6-REPORT.md` — this report.

### Deleted

- None.

**Backend:** no source files created, modified, or deleted in Phase 6.

## 4. Dependencies and Configuration

### 4.1 Dependencies added (dev only)

| Package | Version | Purpose |
| ------- | ------- | ------- |
| `vitest` | 5.0.4 | Test runner |
| `jsdom` | 30.1.2 | DOM environment |
| `@testing-library/react` | 16.3.3 | Component testing |
| `@testing-library/jest-dom` | 7.0.1 | DOM matchers |
| `@testing-library/user-event` | 14.6.7 | User interaction simulation |

No runtime dependency was added; the app still uses React 19.3.0, React Router DOM
7.18.4, and Axios 1.20.0 only.

### 4.2 Configuration

- `frontend/.env.example` documents `VITE_API_BASE_URL=http://localhost:8080/api/v1`
  (no secrets).
- `vitest.config.js` is kept **separate** from `vite.config.js` so the production build
  configuration is untouched. It sets `environment: 'jsdom'`, `globals: true`,
  `setupFiles: ['./src/test/setup.js']`, `css: false`,
  `include: ['src/**/*.test.{js,jsx}']`, and `restoreMocks: true`.

## 5. Exact Verification Commands and Results

### Frontend tests

```powershell
npm --prefix frontend test
```

Run in `D:\SmartLibrary\frontend`. Result: **exit 0**, **Test Files 11 passed (11)**,
**Tests 43 passed (43)**, duration ~6.9 s.

Per-file results:

| Test file | Tests |
| --------- | ----: |
| `src/utils/format.test.js` | 4 |
| `src/utils/errors.test.js` | 5 |
| `src/auth/tokenStorage.test.js` | 4 |
| `src/api/client.test.js` | 4 |
| `src/auth/AuthContext.test.jsx` | 5 |
| `src/auth/guards.test.jsx` | 4 |
| `src/pages/LoginPage.test.jsx` | 4 |
| `src/pages/RegisterPage.test.jsx` | 4 |
| `src/pages/CatalogPage.test.jsx` | 4 |
| `src/pages/member/MyLoansPage.test.jsx` | 2 |
| `src/pages/librarian/CirculationPage.test.jsx` | 3 |
| **Total** | **43** |

### Frontend production build

```powershell
npm --prefix frontend run build
```

Result: **exit 0**, **136 modules transformed**, `built in 415ms`:
`dist/index.html 0.53 kB`, `dist/assets/index-*.css 17.79 kB` (gzip 4.22 kB),
`dist/assets/index-*.js 387.75 kB` (gzip 117.42 kB).

### Backend regression (unchanged in Phase 6)

```powershell
mvn -f "D:\SmartLibrary\backend\pom.xml" clean verify
```

Result: **BUILD SUCCESS**, `Tests run: 168, Failures: 0, Errors: 0, Skipped: 0`;
executable jar built at `backend/target/smart-library-backend-0.1.0.jar`.

## 6. Frontend Routes and Role Access

| Route | Area | Access (UX) |
| ----- | ---- | ----------- |
| `/` | Landing | public |
| `/catalog`, `/catalog/:bookId` | Catalog / detail | public |
| `/login`, `/register` | Auth | public |
| `/forbidden` | 403 page | public |
| `*` | Not found | public |
| `/dashboard`, `/dashboard/loans`, `/dashboard/reservations`, `/dashboard/fines` | Member | `MEMBER` |
| `/librarian`, `/librarian/circulation`, `/librarian/overdue` | Librarian | `LIBRARIAN` |
| `/librarian/books`, `/librarian/copies`, `/librarian/categories` | Librarian | `LIBRARIAN` |
| `/librarian/reservations`, `/librarian/fines`, `/librarian/users` | Librarian | `LIBRARIAN` |

Route guards are for navigation/UX only; server-side `SecurityConfig` remains the
authority.

## 7. API Integration Map

| Screen / feature | Endpoint(s) consumed |
| ---------------- | -------------------- |
| Login | `POST /auth/login`, `GET /auth/me` |
| Register | `POST /auth/register` |
| Session revalidation | `GET /auth/me` |
| Catalog | `GET /books` (`title`/`author`/`isbn`, `page`, `size`, `sort`), `GET /categories` |
| Book detail | `GET /books/{id}`; copies `GET /book-copies?bookId=…` (authenticated) |
| Member loans | `GET /loans/mine` |
| Member reservations | `GET /reservations/mine`, `POST /reservations`, `POST /reservations/{id}/cancel` |
| Member fines | `GET /fines/mine` |
| Circulation | `POST /loans`, `POST /loans/{id}/return`, `GET /users`, `GET /book-copies` |
| Overdue | `GET /loans/overdue` |
| Catalogue admin | `POST|PUT|DELETE /categories|/books|/book-copies`, `GET` lists |
| Reservations admin | `GET /reservations`, `POST /reservations/{id}/ready`, `/fulfill` |
| Fines admin | `GET /fines`, `POST /fines/{id}/pay`, `/waive` |
| User admin | `GET|POST|PUT|DELETE /users` |

No endpoint outside the existing inventory is called, and no endpoint is faked.

## 8. Authentication and Session Handling

- The JWT is obtained from `POST /auth/login` and sent as `Authorization: Bearer <jwt>`
  on every subsequent request via the request interceptor.
- A stored session is revalidated with `GET /auth/me` at startup and after login; an
  invalid/expired token is cleared rather than trusted.
- A `401` on a protected request triggers a single centralized handler that clears the
  session (no retry storm). Failed `login`/`register` calls are excluded so they do not
  disturb an existing session.
- `logout` clears client-side state/storage only, because the API is stateless and
  exposes no revocation endpoint. This is documented, not simulated.
- The client **never trusts** the stored role as a security control; it only shapes
  navigation. Authorization is enforced by the backend.

## 9. Backend Contract Limitations (documented, not worked around)

- **Stateless tokens** — no refresh/revocation endpoint exists; the UI can only clear
  the session locally on logout/`401`.
- **`/book-copies` reads require authentication** — anonymous catalog visitors cannot
  see copy availability, so `BookDetailPage` shows a sign-in prompt instead of inventing
  availability.
- **No librarian self-registration** — `POST /auth/register` always creates a `MEMBER`;
  the UI does not offer librarian sign-up.
- **Pagination/sorting defaults** — collection endpoints are pageable with
  `size` default 20; the UI passes explicit `page`/`size`/`sort`.
- **Derived states** — `overdue`/`daysOverdue` (loans) and `effectiveStatus`
  (reservations) are computed server-side; the UI displays these fields rather than
  recomputing them.
- **No payment/notification** — fine `pay`/`waive` are bookkeeping transitions only.

None of these were changed on the backend; they are reflected in the UI and documented
here as required.

## 10. Security Notes

- Passwords are never stored, logged, or displayed; the client only sends them to
  `/auth/login` and `/auth/register` over the configured API.
- The JWT lives in `localStorage`, which is readable by JavaScript, so any XSS could
  exfiltrate it. This matches the current stateless design (no httpOnly-cookie auth
  endpoint exists). A future hardening phase could move to httpOnly cookies with CSRF
  protection, or use short-lived tokens plus refresh.
- No secrets or tokens are hardcoded; only `VITE_API_BASE_URL` is configurable.
- Client-side role checks are explicitly **not** a security boundary.

## 11. Verification Boundary (what was and was not tested)

- **Automated:** frontend unit/component tests (mocked API) — 43 passing; production
  build — exit 0; backend regression suite — 168 passing.
- **Not automated in Phase 6:** a live end-to-end run of the browser app against a
  running backend on MySQL. The component tests mock the API layer, so they verify UI
  behaviour against the documented contracts but not a live server. This is stated
  plainly rather than implied.

## 12. Outstanding Issues

- Live E2E/browser verification against a running backend + MySQL remains outstanding
  (§11).
- `localStorage` token storage carries XSS exposure (§10); no refresh/revocation exists.
- Catalog copy availability is hidden from anonymous users because the backend requires
  authentication for `/book-copies`.
- No delete/optimistic-locking conflict handling beyond surfacing the API `409`
  message; there is no automated conflict-resolution UI.

## 13. Test Coverage Summary

Frontend tests intentionally target the highest-risk logic:

- **Auth infrastructure** — token storage, request/response interceptors (bearer header,
  no header without a session, `401` handler, login exclusion), and `AuthContext`
  lifecycle (signed-out start, login, revalidation, invalid-token clearing, logout).
- **Guards** — `RequireAuth` redirect/render and `RequireRole` allow/deny.
- **Forms** — login validation/error mapping and register validation/error mapping.
- **Data screens** — catalog search wiring/empty/error states, member loan listing,
  and circulation issue/validation/error flows.
- **Utilities** — date/currency/label formatting and API error extraction.

During this phase two **test-only** issues were fixed (no production code changed):
a seed fixture that overwrote `content` with an empty page, and label queries that did
not account for the required-field marker.

## 14. Acceptance Criteria Checklist

- [x] Users can log in and members can register.
- [x] JWT is attached via an Axios interceptor using the existing login contract.
- [x] Current user is loaded from `/auth/me`, with persisted tokens revalidated.
- [x] Protected routes and role-aware navigation for `MEMBER` / `LIBRARIAN`.
- [x] Logout clears client state and returns to the public experience.
- [x] `401`/`403` and expired/invalid tokens are handled (redirect / session clear).
- [x] Passwords are never stored or displayed; token/role are not treated as a security
      boundary.
- [x] Public catalog search (title/author/ISBN), pagination, detail, and loading/empty/
      error states, without fabricating availability.
- [x] Member dashboard: own loans, fine status, reservations (create/cancel).
- [x] Librarian console: catalogue CRUD, circulation, overdue, reservation
      ready/fulfill, fine pay/waive, user admin — all API-backed.
- [x] Reusable tables/badges/forms/modals/confirm dialogs/pagination and inline
      validation with readable API errors; confirmations for destructive actions.
- [x] Consistent date/currency/status formatting; responsive layout.
- [x] No backend contract, security rule, entity, or endpoint was changed.
- [x] No out-of-scope integrations (payments/email/notifications) added.
- [x] Frontend tests pass (43) and the production build succeeds; backend suite still
      passes (168).
- [x] README and this report document the work.

## 15. Final Assessment

Phase 6 is **complete and verified** against the stated requirements. The React
frontend implements the public catalog, authenticated member dashboard, and librarian
console on top of the unchanged Phase 1–5 API. The frontend test suite passes (**11
files / 43 tests**), the production build succeeds (exit 0), and the backend regression
suite still passes (**168 tests, 0 failures**). Reusable components, centralized API
access, a single auth/session path, and role-aware routing are in place, and the honest
verification boundary (mocked component tests + build, not a live E2E run) is
documented.

**Next phase (awaiting explicit approval):** live end-to-end verification against a
running backend on MySQL, and/or backend migrations (Flyway/Liquibase) to replace
`ddl-auto`, and/or token hardening (httpOnly cookies or refresh/revocation).
