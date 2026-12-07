# Phase 6 — User and Member Management Migration Completion Report

**Date:** 2026-12-06  
**Scope:** move user/member management from the Spring Boot API to the Phase 3 Local Storage foundation while preserving the existing pages, roles, password handling, validation, and relationships.  
**Status:** Complete. Phase 7 was not started. No dependency was added. No backend, database, or seed data was deleted or modified. No commit or push was made.

---

## 1. Summary

User management now runs entirely in the browser against the existing `smartlibrary.db` document:

```
ManageUsersPage / CirculationPage / LibrarianOverviewPage
        ↓
api/users.js (local adapter, same exports)
        ↓
services/userService.js
        ↓
repositories/users.js (+ loans, reservations, bookRequests guards)
        ↓
storage/db.js (readDb/mutate) → window.localStorage
```

The service reuses the Phase 4 `authService.toUserResponse` mapper (so password fields can never leak), the Phase 4 `support.js` guards, the Phase 4 PBKDF2 `hashPassword`/`verifyPassword` utilities, and the Phase 3 `usersRepository` for normalization, uniqueness, and delete guards.

The exported functions in `api/users.js` are unchanged, so the existing pages and their tests keep the same contract. The adapter converts service errors with `toApiError` into the Axios-shaped envelope (`error.response.status`, `error.response.data.message`, `validationErrors`) that `getErrorMessage`/`getFieldErrors` already consume.

---

## 2. Files

### Added

| File | Purpose |
| --- | --- |
| `frontend/src/services/userService.js` | Local user list/search/filter/get/create/update/delete, role privilege checks, password hashing, DTO validation, delete guards. |
| `frontend/src/services/userService.test.js` | Service tests for reads, search/filter/pagination, create/update/delete, hashing, validation, roles, seed integrity, relationships, persistence. |
| `frontend/src/api/userAdapters.test.js` | Adapter tests for PageResponse shape, safe responses, error envelope, 401/403/404/409 statuses, and full CRUD. |

### Replaced (same exports, now local)

| File | Before | After |
| --- | --- | --- |
| `frontend/src/api/users.js` | Axios `apiClient` calls to `/users` | `userService` calls wrapped by `run()` + `toApiError` |

### Reused without modification

| File | Role in Phase 6 |
| --- | --- |
| `frontend/src/repositories/users.js` | Normalization, email uniqueness, role/search lookup, loan/reservation/request delete guards. |
| `frontend/src/services/authService.js` | `toUserResponse` safe-profile mapper (never exposes password fields). |
| `frontend/src/services/support.js` | `requireDatabase` / `requireStaff` guards. |
| `frontend/src/lib/password.js` | PBKDF2 hashing and verification; password fields only, no plaintext. |
| `frontend/src/lib/validation.js` | DTO-style `Validator` rules. |
| `frontend/src/lib/pagination.js` | Spring-compatible paging/sorting. |

### Unchanged

`ManageUsersPage.jsx`, `CirculationPage.jsx`, `LibrarianOverviewPage.jsx`, routing, auth/session behaviour, seed data, backend, and database files were not modified. The pages already import the adapter exports, so they now resolve locally without any UI change.

---

## 3. User-Management Features Migrated

### Listing, search, filtering, pagination, details

- Staff-only directory listing returning the Spring `PageResponse` shape (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`).
- `role` filter for `MEMBER`, `LIBRARIAN`, and `ADMIN`; invalid values return `400`.
- Free-text `search` over full name and email (case-insensitive, contains); blank terms are treated as absent.
- Pagination and sorting through the existing `lib/pagination.js` (the page’s `fullName,asc` sort and `size: 20` default work unchanged).
- Single-user details with `404` for a missing id.

### Creation

- Staff-only create with `fullName`, `email`, `password`, `phoneNumber`, `role`, and optional `active`.
- Password hashed with PBKDF2 before the atomic storage write; a fresh salt and iteration count are stored.
- `active` defaults to `true` when omitted and honours an explicit `false`.
- Email uniqueness with the backend message `User with email '<email>' already exists` (`409`).
- DTO limits: full name ≤ 120, email ≤ 180 and well-formed, password 8–100, phone ≤ 30, role required.

### Updating

- Staff-only update with `fullName`, `email`, `phoneNumber`, `role`, and optional `active`.
- Password is deliberately excluded: any supplied `password` field is ignored and the stored hash/salt/iterations are preserved.
- `active` is only changed when supplied, matching the backend mapper.
- `version` increments, `createdAt` is preserved, and email uniqueness excludes the current record.
- Duplicate email returns `409`; missing user returns `404`.

### Deletion

- Staff-only delete with `204`-style success (adapter resolves normally).
- Blocked with `409` and the exact backend messages when loans, reservations, or book requests reference the user.
- Also blocked when the user is the `decidedById` of a book request, so an update/delete can never leave a dangling decider reference in the stored document.
- Seed/demo accounts are only removed if they are otherwise unreferenced and the caller is allowed to manage them; nothing in the migration rewrites or removes them implicitly.

### Roles and permissions

- `MEMBER`: no user-management access (`403 Access denied`).
- `LIBRARIAN`: can list/get users and create/edit/delete members.
- `ADMIN`: can additionally create/edit/delete librarians and administrators.
- A write touching a privileged account (current or requested role `LIBRARIAN`/`ADMIN`) by a non-admin returns `403 Only administrators can manage privileged accounts`.
- Missing sessions return `401 Authentication required`.

---

## 4. Business Rules Preserved

| Rule | Behaviour |
| --- | --- |
| Backend parity | Service methods mirror `UserService` ordering: validation → lookup → privilege → duplicate → write. |
| Password safety | Plaintext is never stored; responses are built by `toUserResponse` and contain no `password`, `passwordHash`, `passwordSalt`, or `passwordIterations`. |
| Password immutability | Updates never change password fields; verification of the original password still succeeds. |
| Email uniqueness | Case-insensitive in the local document, with the previous conflict message and `409` status. |
| Field limits | Same lengths as `UserCreateRequest` / `UserUpdateRequest`. |
| Profile fields | `id`, `fullName`, `email`, `phoneNumber`, `role`, `active`, `createdAt`, `version` — unchanged `UserResponse` shape. |
| Seeded demo accounts | Seed users and their hashes remain untouched unless a caller explicitly edits/deletes an allowed account; tests snapshot and verify this. |
| Referential integrity | Numeric user ids are unchanged, so loans, reservations, and requests keep resolving after profile edits. |
| Deletion guards | Loans, reservations, and book requests (requester or decider) block deletion with `409`. |
| Atomicity | Create/update/delete run inside `mutate()`, matching the backend transactions. |
| Persistence | Writes go through `storage/db.js` to `smartlibrary.db` and survive reload. |
| Auth/session | No changes to `AuthContext`, token storage, session expiry, or login/registration. |

---

## 5. Backend Dependencies Removed from User Management

`frontend/src/api/users.js` no longer:

- imports `api/client.js` (Axios),
- calls `GET/POST/PUT/DELETE /users`,
- depends on the backend for listing, searching, filtering, pagination, details, creation, updating, or deletion.

`ManageUsersPage`, `CirculationPage`, and `LibrarianOverviewPage` now read and write user data locally through the same adapter functions.

---

## 6. Verification Results

| Check | Result |
| --- | --- |
| Full test suite (`npm run test`) | **32 files, 241 tests passed** |
| New tests | 35 across `userService.test.js` and `userAdapters.test.js` |
| Lint (`npm run lint`) | **0 errors**, 2 pre-existing `react-refresh/only-export-components` warnings (`AuthContext.jsx`, `PortalLoginPage.jsx`) |
| Production build (`npm run build`) | **Success**, 171 modules transformed |

Coverage includes:

- Listing pagination/sorting, role filtering, name/email search, blank search, and invalid role.
- User details and `404` for missing ids.
- Create/update/delete with persistence after a fresh read.
- Duplicate email (`409`) on both create and update.
- PBKDF2 hashing, password verification, and the absence of password fields in every response.
- Password immutability across updates, including an attempted password change.
- DTO limits: full name, email format/length, password length, phone length, and role enum.
- `MEMBER` denied, `LIBRARIAN` member management, and `ADMIN` privileged-account management.
- Privileged-account protection for create, update, and delete (`403`).
- Seeded demo-account snapshots and password hashes unchanged by unrelated operations.
- Deletion blocked for loans, reservations, book requests, and request-decider references (`409`).
- Adapter `401/403/404/409` envelopes and PageResponse compatibility.
- Phase 3–5 regression suites still passing.

---

## 7. Remaining Backend Dependencies

These modules still use `api/client.js` and remain for later phases:

| Module | Backend endpoints | Planned phase |
| --- | --- | --- |
| `frontend/src/api/bookRequests.js` | `/book-requests` | Phase 7+ |
| `frontend/src/api/reservations.js` | `/reservations` | Phase 7+ |
| `frontend/src/api/loans.js` | `/loans` | Phase 7+ |
| `frontend/src/api/fines.js` | `/fines` | Phase 7+ |
| `frontend/src/api/dashboard.js` | `/dashboard/stats` | Phase 7+ |
| `frontend/src/api/client.js` | Shared Axios client | Used by the above until they migrate |

`BookDetailPage` still calls `createReservation` / `createBookRequest`, and the circulation, fines, and dashboard pages still depend on their backend adapters. They are outside Phase 6 scope.

---

## 8. Known Issues

No blocking issues. There are three deliberate, documented differences from the JVM implementation:

- Local email uniqueness is case-insensitive (consistent with Phase 3/4 auth), which is slightly stricter than the backend’s exact-match repository check. This preserves the “one account per email” intent.
- The request-decider (`decidedById`) deletion guard extends the backend service check. It prevents a stored book request from pointing at a deleted user, which the local document validator requires.
- Passwords are hashed with the Phase 4 PBKDF2/Web Crypto utilities rather than the backend’s BCrypt. Both are salted one-way hashes; no plaintext or hash is exposed. This follows the completed Phase 4 authentication decision and does not change login/registration behaviour.

Browser-side role checks remain a usability layer, not a security boundary (Phase 4 constraint), because Local Storage is readable in developer tools.

---

## 9. Notes

- The original backend has no special “demo account” exemption in `UserService`: seeded librarians/admins are protected by the privileged-account rule, and seeded members are protected from deletion only when loans, reservations, or book requests reference them. The local service matches that behaviour and never rewrites seed data implicitly.
- No UI, routing, CSS, dependencies, backend files, database files, or seed data were changed. Nothing has been committed or pushed.
