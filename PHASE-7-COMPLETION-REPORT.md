# Phase 7 — Book Requests and Borrowing Migration Completion Report

**Date:** 2026-12-06  
**Scope:** move book-request management and borrowing/book-issuance management from the Spring Boot API to the Phase 3 Local Storage foundation, preserving the existing pages, routes, layouts, forms, tables, styling, statuses, roles, validation, and response shapes.  
**Status:** Complete. Phase 8 was not started. No dependency, UI, route, backend, database, Java/Maven, or seed-data file was changed. No commit or push was made.

---

## 1. Summary

Book requests and loan issuance now run entirely in the browser against the existing `smartlibrary.db` document:

```
BookDetailPage / MyRequestsPage / BookRequestsPage
CirculationPage / MyLoansPage / OverdueLoansPage / overview pages
        ↓
api/bookRequests.js + api/loans.js (same exports)
        ↓
services/bookRequestService.js + services/loanService.js
        ↓
repositories/bookRequests.js, loans.js, bookCopies.js, books.js, users.js
        ↓
storage/db.js readDb/mutate → window.localStorage
```

The services reuse the Phase 3 repositories, the Phase 4 `support.js` guards (`requireSession`, `requireStaff`, `requireDatabase`), the Phase 4 `Validator`, the Spring-compatible `paginate()` helper, and the shared `clock` utilities.

The exported functions in `api/bookRequests.js` and `api/loans.js` are unchanged, so every existing page and page test keeps the same contract. Adapter errors are converted with `toApiError` into the Axios-shaped envelope (`error.response.status`, `error.response.data.message`, `validationErrors`) that `getErrorMessage`/`getFieldErrors` already consume.

Approval is the critical path: choosing the copy, issuing the loan, marking the copy `LOANED`, and updating the request to `APPROVED` all happen in **one synchronous `mutate()` callback**, so a failure at any step leaves Local Storage untouched.

---

## 2. Files

### Added

| File | Purpose |
| --- | --- |
| `frontend/src/services/bookRequestService.js` | Local create/list/get/approve/reject, visibility rules, duplicate pending rule, status filter, pagination, `BookRequestResponse` mapper, atomic approval. |
| `frontend/src/services/loanService.js` | Local issue/list/listMine/listOverdue/get, availability and duplicate-active-loan checks, default due date, ownership rules, live overdue derivation, `LoanResponse` mapper, reusable synchronous `issueWithinDraft`. |
| `frontend/src/services/bookRequestService.test.js` | Request workflow tests: permissions, creation, duplicate/invalid requests, listing/filtering/pagination, visibility, approval/rejection, atomic rollback, persistence. |
| `frontend/src/services/loanService.test.js` | Loan workflow tests: permissions, issuance, default/explicit due dates, availability checks, inactive users, duplicate active loans, validation, overdue reads, ownership, persistence. |
| `frontend/src/api/borrowingAdapters.test.js` | Adapter tests: `PageResponse` shape, safe responses, 401/403/404/409 envelopes, create/approve/reject, atomic loan creation, overdue rows. |
| `PHASE-7-COMPLETION-REPORT.md` | This report. |

### Replaced (same exports, now local)

| File | Before | After |
| --- | --- | --- |
| `frontend/src/api/bookRequests.js` | Axios calls to `/book-requests`, `/book-requests/mine`, approve, reject | `bookRequestService` calls wrapped by `run()` + `toApiError` |
| `frontend/src/api/loans.js` | Axios calls to all `/loans` endpoints | `loanService` for issue, list, mine, overdue, get; **`returnLoan` intentionally remains on `apiClient`** because returns/fines are out of Phase 7 scope |

### Reused without modification

| File | Role in Phase 7 |
| --- | --- |
| `frontend/src/repositories/bookRequests.js` | Normalization, pending lookup, status/user search, referential validation. |
| `frontend/src/repositories/loans.js` | Insert/find/active/overdue helpers, loan validation. |
| `frontend/src/repositories/bookCopies.js` | `findByBookIdAndStatus`, availability lookup, copy updates. |
| `frontend/src/repositories/books.js`, `users.js` | Book/user lookups for response DTOs and active-borrower checks. |
| `frontend/src/services/support.js` | `requireSession` / `requireStaff` / `requireDatabase`. |
| `frontend/src/lib/validation.js` | DTO-style `Validator` rules. |
| `frontend/src/lib/pagination.js` | Spring-compatible paging/sorting. |
| `frontend/src/lib/clock.js` | Local dates, default due date, overdue comparison, day differences. |
| `frontend/src/storage/db.js` | Atomic read-modify-write via `mutate()`. |

### Unchanged

All pages and routes were left untouched: `BookDetailPage`, `MyRequestsPage`, `MyLoansPage`, `BookRequestsPage`, `CirculationPage`, `OverdueLoansPage`, the member/librarian overview pages, layouts, CSS, and navigation. Auth/session, seed data, backend, and database files were not modified.

---

## 3. Book-Request Features Migrated

### Creation

- Any authenticated user can request a book with `{ bookId }`; the request starts `PENDING`.
- The requesting user must still exist and be active; inactive users receive `409 User {id} is inactive and cannot request books`.
- A missing book returns `400 Book not found with id {id}`.
- A second `PENDING` request for the same user and book returns `409 You already have a pending request for book {bookId}`.
- `requestedAt` is set from the local clock; decision fields and `loanId` start empty.

### Listing, filtering, pagination, details

- `GET /book-requests/mine` returns only the authenticated user’s requests, with optional `status` and pagination/sorting.
- `GET /book-requests` is staff-only and lists every request, with the same optional `status` filter.
- Invalid status values return `400`.
- `GET /book-requests/{id}` returns `404 Book request not found with id {id}` when missing.
- A `MEMBER` reading another member’s request receives `404` (not `403`), matching the backend’s privacy behaviour; staff can read any request.

### Approval

- Staff-only and only valid from `PENDING`; otherwise `409 Book request {id} cannot be approved from status {status}`.
- If `bookCopyId` is supplied, the copy must exist and belong to the requested book:
  - missing copy → `400 Book copy not found with id {id}`
  - wrong book → `400 Book copy {id} does not belong to book {bookId}`
- If omitted, the first `AVAILABLE` copy of the book is chosen.
- No available copy → `409 No copies of "{title}" are currently available for approval`.
- The borrower’s active state, copy availability, duplicate-active-loan rule, and due-date rule are all re-checked by the shared issuance logic.
- On success the request becomes `APPROVED` with `decidedAt`, `decidedById`, and `loanId`, and the response exposes `loanDueDate`/`loanStatus`.

### Rejection

- Staff-only and only valid from `PENDING`; otherwise `409 Book request {id} cannot be rejected from status {status}`.
- Stores `REJECTED`, `decidedAt`, `decidedById`, and the optional note (≤ 500 characters).
- An approval followed by a rejection is refused, and vice versa.

### Response shape

`BookRequestResponse` fields are preserved:

```
id, userId, userFullName, bookId, bookTitle, bookIsbn, status,
requestedAt, decidedAt, decidedById, decidedByName, decisionNote,
loanId, loanDueDate, loanStatus, version
```

No credential/password field can leak because the mapper only reads the safe user fields.

---

## 4. Borrowing / Loan Features Migrated

### Issuance

- Staff-only (`LIBRARIAN`/`ADMIN`); members receive `403`, unauthenticated callers `401`.
- Validates `{ userId, bookCopyId, dueDate? }`; ids are required and due date is optional `YYYY-MM-DD`.
- Missing user → `400 User not found with id {id}`.
- Inactive user → `409 User {id} is inactive and cannot borrow`.
- Missing copy → `400 Book copy not found with id {id}`.
- Copy not `AVAILABLE` → `409 Book copy {id} is not available for loan (status: {status})`.
- Copy already has an `ACTIVE` loan → `409 Book copy {id} already has an active loan`.
- Due date must be after the issue date → `400 Due date must be after the issue date`.
- When omitted, the due date defaults to the issue date + 14 days (the backend default `library.loan.default-duration-days`).
- On success the copy becomes `LOANED`, a new `ACTIVE` loan is stored, and its response is returned.

### Listing, filtering, pagination, details

- `GET /loans/mine` returns only the authenticated user’s loans.
- `GET /loans` is staff-only with optional `status` and `userId`.
- `GET /loans/overdue` is staff-only and returns `ACTIVE` loans whose due date is before today.
- `GET /loans/{id}` enforces ownership: a `MEMBER` reading another member’s loan receives `404`; staff can read any loan.
- `OVERDUE` is **derived at read time** (`status === 'ACTIVE' && today > dueDate`), exactly like `LoanMapper`; `daysOverdue` is the whole-day difference. The persisted status is never rewritten to `OVERDUE`.
- `status=OVERDUE` on the staff list filters active, past-due loans; `userId` combines with it as in `LoanService.listAll`.
- Spring `PageResponse` shape and sorting are preserved.

### Response shape

`LoanResponse` fields are preserved:

```
id, userId, userFullName, bookCopyId, copyCode, bookId, bookTitle,
issueDate, dueDate, returnDate, status, overdue, daysOverdue,
createdAt, version
```

### Deliberately not migrated

Returns and fines remain on the backend for a later phase. `returnLoan` in `api/loans.js` still calls `POST /loans/{id}/return`; the issue and read endpoints it sits beside are local.

---

## 5. Backend Rules Preserved

| Rule | Local behaviour |
| --- | --- |
| Statuses | Requests stay `PENDING`/`APPROVED`/`REJECTED`; loans stay `ACTIVE`/`RETURNED` (plus derived `OVERDUE`). |
| Decision transitions | Only `PENDING` requests can be approved or rejected; terminal requests return `409` with the backend message. |
| Duplicate requests | One `PENDING` request per user/book; `409` on a second attempt. |
| Duplicate active loans | A copy cannot have a second `ACTIVE` loan. |
| Availability | Only `AVAILABLE` copies can be issued; approval defaults to the first available copy. |
| Explicit copy choice | A supplied `bookCopyId` must exist and belong to the requested book. |
| Borrower state | Inactive users cannot borrow or request books (`409`). |
| Due date | Default is issue date + 14 days; an explicit due date must be later than the issue date. |
| Overdue derivation | `ACTIVE && referenceDate > dueDate`; `daysOverdue` is computed, not stored. |
| Visibility | Members see only their own requests/loans (`404` for others); staff see all. |
| Roles | `MEMBER`, `LIBRARIAN`, `ADMIN` and their staff/member permissions are unchanged. |
| Response DTOs | Same field names, order of fallbacks, and no password/hash exposure. |
| Pagination | Same `content/page/size/totalElements/totalPages/first/last` shape and `id` default sort. |
| Error statuses | `400` validation/invalid reference, `401` missing session, `403` wrong role, `404` missing/not visible, `409` state conflict/duplicate. |
| Atomicity | Every write (create, issue, approve, reject) runs through a single `mutate()`. |
| Persistence | Writes go to `smartlibrary.db` and survive a fresh read. |

---

## 6. Atomic Approval / Loan Verification

`approveBookRequest()` performs the whole decision inside one synchronous `mutate((draft) => …)`:

1. require the staff session (outside the mutation),
2. validate the optional `bookCopyId`,
3. inside the draft: locate the request and require `PENDING`,
4. resolve the explicit copy or the first `AVAILABLE` copy of the requested book,
5. call the shared synchronous `issueWithinDraft()` — it re-checks the borrower, availability, duplicate active loan, and due date, updates the copy to `LOANED`, and inserts the `ACTIVE` loan,
6. look up the decider,
7. update the request to `APPROVED` with `decidedAt`, `decidedById`, and the new `loanId`.

`mutate()` clones the document, runs the callback synchronously, validates the whole draft, and only then writes. Any thrown error discards the clone, so the request, loan, and copy cannot diverge.

Verified by tests:

- successful approval adds exactly one loan, marks the correct copy `LOANED`, links `loanId`, sets `decidedById`/`decidedByName`, and bumps the request version;
- a specifically requested copy is the one issued;
- a second approval returns `409` and changes nothing;
- approval with no available copy returns `409` and leaves the request, loans, and copy statuses unchanged;
- approval with a copy belonging to another book returns `400` and leaves all three unchanged;
- a missing request returns `404`; an invalid payload returns `400`;
- the adapter exposes the same outcomes as `401/403/404/409` envelopes while preserving the atomic write.

---

## 7. Backend Dependencies Removed from Phase 7 Scope

`frontend/src/api/bookRequests.js` no longer imports `api/client.js` or calls any `/book-requests` endpoint.

`frontend/src/api/loans.js` no longer calls the backend for:

- `POST /loans` (issue),
- `GET /loans/mine`,
- `GET /loans/overdue`,
- `GET /loans` (list/filter),
- `GET /loans/{id}`.

It still imports `apiClient` only for `POST /loans/{id}/return`.

---

## 8. Verification Results

| Check | Result |
| --- | --- |
| Full test suite (`npm run test`) | **35 files, 280 tests passed** |
| New Phase 7 tests | **39** across `loanService.test.js`, `bookRequestService.test.js`, `borrowingAdapters.test.js` |
| Lint (`npm run lint`) | **0 errors**, 2 pre-existing `react-refresh/only-export-components` warnings (`AuthContext.jsx`, `PortalLoginPage.jsx`) |
| Production build (`npm run build`) | **Success**, 173 modules transformed |

Coverage includes:

- Request creation, inactive requester, missing book, duplicate pending request.
- Member/staff list scoping, status filters, invalid filters, pagination, sorting.
- Request details, `404` for missing, and member privacy for another member’s request.
- Approve from `PENDING`, explicit copy, no-copy conflict, wrong-book copy, double approval, missing request.
- Reject with note, note length limit, reject-after-approve.
- Atomic approval success and rollback (request + loan + copy).
- Loan issuance, default and explicit due dates, invalid due date, inactive/unknown borrower, unknown/unavailable copy, duplicate active loan.
- Staff-only issue/list/overdue, member `mine`, ownership on details, `404` for missing loans.
- Derived overdue rows and `daysOverdue` calculations.
- Adapter `PageResponse` shape, no password fields, `401/403/404/409` envelopes, create/approve/reject/issue flows.
- Persistence after a fresh read.
- Phase 3–6 regression suites still pass (Local Storage, auth, catalogue, copies, users, and all page tests).

---

## 9. Remaining Backend-Dependent Modules

| Module | Backend endpoints | Status |
| --- | --- | --- |
| `frontend/src/api/loans.js` → `returnLoan` | `POST /loans/{id}/return` | Deferred; returns and fines are outside Phase 7. |
| `frontend/src/api/reservations.js` | `/reservations` | Still backend. |
| `frontend/src/api/fines.js` | `/fines` | Still backend. |
| `frontend/src/api/dashboard.js` | `/dashboard/stats` | Still backend (dashboards/reports out of scope). |
| `frontend/src/api/client.js` | Shared Axios client | Used only by the modules above. |

Consequently, the circulation/overdue “Return” action and the reservation action on `BookDetailPage` still require the backend; the request, issue, list, filter, detail, and overdue views for loans are local.

---

## 10. Known Issues and Notes

No blocking issues. Deliberate, documented differences:

- **Return/fine workflow not migrated.** As required by the phase boundary, `returnLoan` still targets the backend, so recording a return is not available offline. All Phase 7 borrowing scope (issue and reads) works locally.
- **Default loan duration is a local constant of 14 days.** This matches the backend default `library.loan.default-duration-days`, but a non-default backend environment variable would need a corresponding local policy value in a later phase.
- **Browser-side role checks remain a usability layer**, not a security boundary, because Local Storage is readable in developer tools (the Phase 4 constraint).
- **Invalid filter messages are local.** Invalid `status`/`userId` values return the same `400` status as Spring’s conversion failure, with a concise local message rather than Spring’s framework text.
- **Derived overdue status.** Rows are never persisted as `OVERDUE`; the member `status=OVERDUE` filter therefore returns no rows, exactly as the backend’s persisted-status query does. The UI derives the badge from `overdue`/`daysOverdue`.

No UI, routing, CSS, dependencies, backend files, database files, or seed data were changed. Nothing has been committed or pushed. Phase 7 stops here; Phase 8 has not been started.
