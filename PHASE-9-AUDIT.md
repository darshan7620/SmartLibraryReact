# PHASE 9 AUDIT - Dashboard & Reports LocalStorage Migration

Date: 2026-12-07
Scope audited: frontend dashboard/report API usage + original backend dashboard/report implementation.

## 1. Frontend pages/components inspected
- `frontend/src/pages/admin/AdminOverviewPage.jsx` (staff dashboard; uses `getDashboardStats()`)
- `frontend/src/pages/admin/AdminOverviewPage.test.jsx`
- `frontend/src/pages/librarian/LibrarianOverviewPage.jsx` (staff overview; computes from existing local list endpoints, no dashboard API)
- `frontend/src/pages/member/MemberOverviewPage.jsx` (member overview; computes from member-owned local list endpoints, no dashboard API)
- No `*Report*` pages/components found under `frontend/src/src/pages` (search for `Report` returned none).

## 2. Frontend API modules inspected
- `frontend/src/api/dashboard.js` **(backend-dependent before Phase 9)**
- `frontend/src/api/client.js` (Axios backend client)
- Other API modules already local-adapter based from prior phases: `auth.js`, `books.js`, `bookCopies.js`, `bookRequests.js`, `categories.js`, `fines.js`, `loans.js`, `reservations.js`, `users.js`.

## 3. Backend dashboard/report implementation inspected (source of truth)
- `backend/src/main/java/com/smartlibrary/controller/DashboardController.java`
- `backend/src/main/java/com/smartlibrary/service/DashboardService.java`
- `backend/src/main/java/com/smartlibrary/dto/dashboard/DashboardStatsResponse.java`
- No `ReportController` / report DTO/service/report query classes found in backend.

## 4. Backend endpoints used by dashboard/reporting pages
| Endpoint | Method | Used by | Phase 9 status |
|---|---|---|---|
| `/api/v1/dashboard/stats` | GET | `frontend/src/api/dashboard.js` -> `AdminOverviewPage.jsx` | Migrated to local service |

No other dashboard/report-specific backend endpoints are used by frontend pages.

## 5. Statistics calculated by backend (`DashboardService.stats`)
All values derived from DB at request time (`LocalDate.now(clock)` for overdue):

| Field | Backend calculation |
|---|---|
| `totalBooks` | `books.count()` |
| `totalBookCopies` | `copies.count()` |
| `availableCopies` | `copies.countByStatus(AVAILABLE)` |
| `borrowedCopies` | `copies.countByStatus(LOANED)` |
| `totalStudents` | `users.countByRole(MEMBER)` |
| `totalLibrarians` | `users.countByRole(LIBRARIAN)` |
| `pendingRequests` | `requests.countByStatus(PENDING)` |
| `activeLoans` | `loans.countByStatus(ACTIVE)` (unreturned; includes overdue subset) |
| `overdueLoans` | `loans.countByStatusAndDueDateBefore(ACTIVE, today)` (due date strictly before today) |
| `outstandingFines` | `fines.sumAmountByStatus(UNPAID)`; null treated as `BigDecimal.ZERO` |

Response shape is exactly `DashboardStatsResponse` (10 fields above). No pagination/filter/sort/date-range params.

## 6. Reports currently supported
- No dedicated report endpoints/pages/modules exist in the current frontend or backend codebase.
- `LibrarianOverviewPage.jsx` presents operational counts but it already uses migrated local list endpoints (`listBooks`, `listLoans`, `listOverdueLoans`, `listReservations`, `listFines`, `listUsers`) and does not call a report API.
- `AdminOverviewPage.jsx` is the only dashboard screen calling a backend endpoint (`/dashboard/stats`).

## 7. Response structure expected by frontend
`AdminOverviewPage.jsx` expects object with:
- `totalBooks`, `totalBookCopies`, `availableCopies`, `borrowedCopies`
- `pendingRequests`, `activeLoans`, `overdueLoans`
- `outstandingFines` (number/decimal formatted by `formatCurrency`)
- `totalStudents`, `totalLibrarians`

`AdminOverviewPage.test.jsx` locks this contract.

## 8. Role/visibility/permissions
- Backend: `/api/v1/dashboard/stats` restricted to staff (`LIBRARIAN`/`ADMIN`) via `SecurityConfig`.
- Frontend routes: admin/librarian overview pages already guarded by role-protected routes.
- Member overview uses only member-owned local endpoints (`listMyLoans/listMyReservations/listMyFines`) and must not access staff dashboard stats.
- No report-specific permissions beyond existing staff/member route/API guards.

## 9. Filters/date ranges/sorting/pagination
- Dashboard stats endpoint: none.
- No report filters/date ranges/sorting/pagination exist to preserve.

## 10. Migration plan (Phase 9)
1. Add `frontend/src/services/dashboardService.js` with `getDashboardStats()` using local storage DB (`requireDatabase`) and staff guard (`requireStaff`).
2. Compute the same 10 fields using existing repositories/data rules:
   - counts from stored records;
   - overdue uses local-date comparison (`dueDate` strictly before today) for loans with status `ACTIVE` (same as backend and existing loanService);
   - outstanding fines sum of `UNPAID` fine amounts rounded to 2 decimals (money helper) with zero for empty.
3. Replace `frontend/src/api/dashboard.js` backend HTTP call with local adapter preserving export name/signature and Axios-like error conversion.
4. Add `frontend/src/services/dashboardService.test.js` covering empty/populated data, calculations, overdue boundary, fine sum, permission denial for member/unauthenticated, and updates after CRUD/mutations.
5. Run full tests/lint/build and confirm no remaining dashboard/report backend dependency.

## 11. Risks / notes
- Do not double-count: use record counts directly (books/copies/loans/fines/requests/users are separate collections).
- Overdue must follow existing rule (ACTIVE + dueDate strictly before today), not `status === 'OVERDUE'` persisted value.
- Outstanding fines must include only UNPAID.
- `LibrarianOverviewPage` currently shows "Reservations total on record" and "Unpaid fines" count via list totals; these are already local and unchanged. Dashboard stats endpoint does not include reservation/fine-status breakdowns; avoid inventing fields.
