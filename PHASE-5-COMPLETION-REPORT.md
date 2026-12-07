# Phase 5 — Catalogue Management Migration Completion Report

**Date:** 2026-12-06  
**Scope:** move category, book, and book-copy management from the Spring Boot API to the Phase 3 Local Storage foundation while preserving the existing pages, roles, response shapes, and business rules.  
**Status:** Complete. Phase 6 was not started. No dependency was added. No backend, database, or seed data was deleted or modified. No commit or push was made.

---

## 1. Summary

Catalogue reads and writes now run entirely in the browser against the existing `smartlibrary.db` document:

```
React pages (Catalog, BookDetail, ManageBooks, ManageCopies, ManageCategories, Circulation)
        ↓
api/books.js, api/categories.js, api/bookCopies.js  (local adapters, same exports)
        ↓
services/bookService.js, categoryService.js, bookCopyService.js
        ↓
repositories/books.js, categories.js, bookCopies.js (+ reservations, loans, bookRequests guards)
        ↓
storage/db.js (readDb/mutate) → window.localStorage
```

The exported function names and response shapes are unchanged, so the existing pages, hooks, and page tests continue to exercise the same contract. The three adapters no longer import Axios or `api/client.js`. Errors are converted with `toApiError` into the Axios-shaped envelope (`error.response.status`, `error.response.data.message`, `validationErrors`) that `getErrorMessage` / `getFieldErrors` already consume.

The migration reused the Phase 3 repositories rather than duplicating persistence logic. Services add the DTO-style validation and the extra business checks that previously lived in the backend service layer.

---

## 2. Files

### Added

| File | Purpose |
| --- | --- |
| `frontend/src/services/support.js` | Shared `requireDatabase`, `requireSession`, `requireStaff` guards using the Phase 4 session and the same 401/403 messages as the backend security layer. |
| `frontend/src/services/categoryService.js` | Category list/get/create/update/delete, response mapping, validation, uniqueness, delete guard. |
| `frontend/src/services/bookService.js` | Book list/search/get/create/update/delete, response mapping with `categoryName`, pagination, validation, ISBN uniqueness, optional category, delete guards. |
| `frontend/src/services/bookCopyService.js` | Copy list/get/create/update/delete, response mapping with `bookTitle`, filters, validation, copy-code uniqueness, delete guard. |
| `frontend/src/services/categoryService.test.js` | Category service tests. |
| `frontend/src/services/bookService.test.js` | Book service tests. |
| `frontend/src/services/bookCopyService.test.js` | Book-copy service tests. |
| `frontend/src/api/catalogAdapters.test.js` | Adapter-level tests for the PageResponse shape, error envelope, 401/403/404 statuses. |

### Replaced (same exports, now local)

| File | Before | After |
| --- | --- | --- |
| `frontend/src/api/books.js` | Axios `apiClient` calls to `/books` | `bookService` calls wrapped by `run()` + `toApiError` |
| `frontend/src/api/categories.js` | Axios `apiClient` calls to `/categories` | `categoryService` calls wrapped by `run()` + `toApiError` |
| `frontend/src/api/bookCopies.js` | Axios `apiClient` calls to `/book-copies` | `bookCopyService` calls wrapped by `run()` + `toApiError` |

### Adjusted

| File | Change |
| --- | --- |
| `frontend/src/repositories/books.js` | `categoryId` is now optional (`optionalId`), and the category reference is only checked when a category is present. Matches the backend `BookRequest`/`createWithoutCategorySucceeds` behaviour. |
| `frontend/src/storage/validate.js` | The stored-document integrity check skips missing/`null` `categoryId`, so uncategorised books are valid on reload. |

### Untouched

Pages, components, hooks, auth, the Phase 3 repositories' other modules, the backend, the database, and the seed data were not modified.

---

## 3. Migrated Features

### Categories

- Paginated listing (Spring `PageResponse` shape) with no session required.
- Single-category read, `404` for a missing id.
- Create, update, delete requiring a LIBRARIAN or ADMIN session.
- Name uniqueness (case-insensitive, backend message preserved).
- Name ≤ 100 and description ≤ 500 DTO validation.
- Delete blocked with `409` when books reference the category.

### Books

- List with title/author case-insensitive *contains* search, exact ISBN search, blank filters treated as absent.
- Pagination and sorting through the existing `lib/pagination.js`.
- Single-book read with resolved `categoryName`, `404` for a missing id.
- Create/update/delete requiring a LIBRARIAN or ADMIN session.
- Optional `categoryId` (null accepted), invalid category returns `400`.
- ISBN uniqueness and DTO limits (ISBN ≤ 20, title ≤ 255, author ≤ 180, publisher ≤ 180, publication year 1450–2100, description ≤ 1000).
- `updatedAt` refresh, `version` increment, and full `BookResponse` field set.
- Delete blocked with `409` when copies or reservations reference the book; the repository additionally blocks book requests so no orphaned request can be created.

### Book copies

- List/get requiring any authenticated session.
- `bookId` and `status` filters (blank filters absent), pagination and sorting, invalid filter values return `400`.
- Create/update/delete requiring a LIBRARIAN or ADMIN session.
- Copy-code uniqueness and DTO limits (copy code ≤ 50, required book, enum status).
- `acquiredAt` set on creation, `version` increment, full `BookCopyResponse` field set with `bookTitle`.
- Invalid book reference returns `400`.
- Delete blocked with `409` when loans reference the copy.

### Roles

- Category/book reads: public.
- Copy reads: authenticated (any role).
- Category/book/copy writes: LIBRARIAN or ADMIN only.
- Unauthenticated writes/reads return `401 Authentication required`; non-staff writes return `403 Access denied`, matching the previous backend responses.

---

## 4. Rules and Compatibility

| Concern | Preserved behaviour |
| --- | --- |
| Response shape | `PageResponse`: `content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`. |
| DTO fields | `BookResponse`, `CategoryResponse`, `BookCopyResponse` field names and types unchanged. |
| Error envelope | `error.response.status`, `error.response.data.message`, `validationErrors`; statuses `400/401/403/404/409`. |
| Messages | `Category with name '<name>' already exists`, `Book with ISBN '<isbn>' already exists`, `Book copy with code '<code>' already exists`, `Category/Book not found with id {id}`, and the exact delete-guard messages. |
| IDs and timestamps | Numeric counter-based ids from the existing storage document; `lib/clock.js` timestamps. |
| Atomicity | All service writes use `mutate()` so a failed insert/update/delete leaves the stored document unchanged. |
| Persistence | Data survives reload because writes go through `storage/db.js` to `smartlibrary.db`. |
| Seed data | The existing 12 categories / 50 books / 173 copies are used as-is. |
| Auth | Phase 4 session, token storage, `expectedRole`, and guards are untouched. |

---

## 5. Removed Backend Dependencies

These modules no longer call the backend for catalogue data:

- `frontend/src/api/books.js`
- `frontend/src/api/categories.js`
- `frontend/src/api/bookCopies.js`

They no longer import `api/client.js` (Axios) nor reference `/books`, `/categories`, or `/book-copies` over HTTP. All catalogue pages that import them (`CatalogPage`, `BookDetailPage`, `ManageBooksPage`, `ManageCopiesPage`, `ManageCategoriesPage`, `LibrarianOverviewPage`, `CirculationPage`) now read and write local storage through the service layer.

---

## 6. Verification Results

| Check | Result |
| --- | --- |
| Full test suite (`npm run test`) | **30 files, 206 tests passed** |
| New service tests | 35 tests across category/book/copy services |
| New adapter tests | 4 tests |
| Lint (`npm run lint`) | **0 errors**, 2 pre-existing `react-refresh/only-export-components` warnings (`AuthContext.jsx`, `PortalLoginPage.jsx`) |
| Production build (`npm run build`) | **Success**, 169 modules transformed |

Coverage includes:

- Category/book/copy CRUD and reload persistence.
- Title/author contains search and exact ISBN search.
- Pagination, sorting, and filter combinations.
- Duplicate name/ISBN/copy-code rejection with backend messages.
- Invalid references (`400`) and missing resources (`404`).
- Delete guards for category→books, book→copies/reservations, copy→loans (`409`).
- Unknown/blank/invalid filters.
- Public reads, authenticated copy reads, and staff-only writes (`401`/`403`).
- Optional book category and uncategorised-book document validity.
- Phase 3 repository and Phase 4 auth suites still passing.

---

## 7. Remaining Backend Dependencies

Phases after this one still use the HTTP client:

| Module | Backend endpoints | Planned phase |
| --- | --- | --- |
| `frontend/src/api/bookRequests.js` | `/book-requests` | Phase 6+ |
| `frontend/src/api/reservations.js` | `/reservations` | Phase 6+ |
| `frontend/src/api/loans.js` | `/loans` | Phase 6+ |
| `frontend/src/api/fines.js` | `/fines` | Phase 6+ |
| `frontend/src/api/dashboard.js` | `/dashboard/stats` | Phase 6+ |
| `frontend/src/api/users.js` | `/users` | Phase 6+ |
| `frontend/src/api/client.js` | Shared Axios client | Used by the above until they migrate |

`BookDetailPage` still imports `createReservation` and `createBookRequest`; those flows are out of Phase 5 scope and remain on the backend adapters.

---

## 8. Notes

- Book deletion keeps the Phase 3 repository guard for book requests in addition to the backend copy/reservation checks. This prevents an orphaned request reference in the local document, which would otherwise fail document validation on the next read.
- Copy status is written directly on create/update, with no new transition guard, matching `BookCopyService`.
- No UI, routing, CSS, dependencies, backend files, or database files were changed. Nothing has been committed or pushed.
