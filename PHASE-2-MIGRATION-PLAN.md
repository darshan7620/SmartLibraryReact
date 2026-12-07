# Phase 2 - Migration Architecture and Implementation Plan

**Project:** SmartLibrary (`D:\SmartLibrary`)
**Plan date:** 2026-12-05
**Inputs:** `PHASE-1-INSPECTION-REPORT.md`, the live source tree, the seeded demo catalog/seeder source, backend services, repositories, DTOs, frontend routes/pages/API modules, and tests.

> **Phase 2 status: planning only.** No application source, configuration, database, or backend file has been modified. No dependency, route, page, or feature has been added. No commit or push has been made. The only deliverable is this document.

---

## 1. Proposed Architecture

### 1.1 Target runtime

```
React pages and components            (existing, unchanged UI)
        |
        v
Context and hooks                     AuthContext, useApiResource
        |
        v
Services                              business rules, authorization, DTO shaping
        |
        v
Repositories                          collection CRUD and query helpers
        |
        v
Local Storage engine                  one versioned JSON document + session key
        |
        v
window.localStorage
```

There is no server, HTTP call, JWT, database, ORM, or Axios in the final runtime.

### 1.2 Planned module layout

These are internal architecture folders, not new user-facing modules:

| Path | Responsibility |
|---|---|
| `frontend/src/storage/keys.js` | Storage key constants and backup-key naming |
| `frontend/src/storage/db.js` | Versioned document read/write, transactions, migrations, corruption handling, cross-tab events |
| `frontend/src/storage/session.js` | Session persistence (`smartlibrary.auth`) |
| `frontend/src/lib/clock.js` | Single clock/date utility: today, now, add days/hours, whole-day differences, local date parsing |
| `frontend/src/lib/pagination.js` | Spring-compatible filter/sort/page helpers that build `PageResponse` |
| `frontend/src/lib/validation.js` | DTO-equivalent field validation and `validationErrors` building |
| `frontend/src/lib/errors.js` | Browser equivalents of `ResourceNotFoundException`, `DuplicateResourceException`, `InvalidReferenceException`, `ResourceInUseException`, validation and auth errors, shaped like the old `ApiError` |
| `frontend/src/repositories/*.js` | One repository per collection (`users`, `categories`, `books`, `bookCopies`, `loans`, `fines`, `reservations`, `bookRequests`) |
| `frontend/src/services/*.js` | One service per old service, carrying the same rules (`auth`, `book`, `bookCopy`, `category`, `loan`, `fine`, `reservation`, `bookRequest`, `user`, `dashboard`) |
| `frontend/src/api/*.js` | **Kept as the same file names and exported function names**, but each function calls a service instead of Axios |
| `frontend/src/auth/AuthContext.jsx` | Kept, but backed by the browser auth service and session storage |
| `frontend/src/hooks/useApiResource.js` | Kept, unchanged behavior (it already treats the call as an async function) |

The pages keep importing `../../api/<module>.js`, so migration does not touch presentation code except where an import of a removed utility must be repointed.

### 1.3 Why keep the `api/` layer

The existing pages and tests depend on the module names, function names, argument shapes, and resolved values of `frontend/src/api/*.js`. Keeping that layer as a thin adapter to services means:

- No page, form, table, label, style, route, or test rewrite for transport reasons.
- The "services" layer is where behavior lives and can be unit tested directly.
- A future server can be reintroduced by changing only the adapter.

### 1.4 Layer boundaries

- **Pages/components:** render and call `api/*` functions only. No `localStorage` access.
- **Context:** owns the session identity and exposes `login`, `register`, `logout`, `user`, `role`, `isAuthenticated`, `loading` exactly as today.
- **Services:** enforce role checks, ownership checks, business rules, derived fields, and DTO shaping. They never touch `localStorage` directly.
- **Repositories:** read/write the in-memory document through the storage engine, expose Spring-Data-like query helpers (find by id, filter, page, count, exists).
- **Storage engine:** the only code that calls `window.localStorage` for data. It reads the whole document, applies a mutation callback, validates, then writes the whole document back.

### 1.5 Architectural guarantees

- Single source of truth for data: one versioned document.
- Session is separate from data so a data reset does not sign the user out by accident, and a logout does not erase library data.
- All dates are stored as ISO strings and only converted at the edges.
- All IDs are integers matching the current numeric IDs, so routes such as `/books/:id` and `/dashboard/loans` continue to work.
- No feature flags, no extra screens, no design changes.

---

## 2. Storage Schema and Key Strategy

### 2.1 Keys

| Key | Contents | Notes |
|---|---|---|
| `smartlibrary.db` | The full versioned data document | Single JSON value |
| `smartlibrary.db.backup` | Last known-good document | Written before a migration or schema repair |
| `smartlibrary.auth` | `{ token, user }` session | Same key the current `tokenStorage.js` uses, so existing tests and behavior carry over |
| `smartlibrary.meta` | Optional non-critical UI state only if a page already needs it | Not required by current pages; do not add unless a real need appears |

Keys are namespaced with `smartlibrary.` so they cannot collide with anything else on the origin.

### 2.2 Recommended strategy: one versioned document

**Recommendation:** store all library data in **one** versioned JSON document under `smartlibrary.db`, not one key per collection.

Reasons, tied to the actual code:

- Old write paths are multi-collection transactions. Issuing a loan changes a book copy status **and** creates a loan; returning a loan changes the loan **and** the copy **and** may create or update a fine; approving a request creates a loan and updates the request. With one document, each operation writes atomically from the app's point of view and cannot leave half-applied state.
- `DemoDataSeeder` links loans, fines, reservations, and requests by ID. A single document keeps those links consistent and makes "reset demo data" a single replace.
- The dataset is small: 15 users, 12 categories, 50 books, 173 copies, 40 loans, 10 fines, 24 reservations, 13 requests. Reading and writing the whole document is well within Local Storage's typical 5 MB quota (the whole document is expected to be far below 1 MB).
- It makes the version/migration story simple: one `schemaVersion` field, one migration path.

Per-collection keys are rejected for this project because they multiply the chance of partial writes, require a hand-written transaction log, and complicate referential integrity for no benefit at this data size.

### 2.3 Document shape

```json
{
  "schemaVersion": 1,
  "seededAt": "2026-12-05T09:00:00.000Z",
  "counters": {
    "user": 15,
    "category": 12,
    "book": 50,
    "bookCopy": 173,
    "loan": 40,
    "fine": 10,
    "reservation": 24,
    "bookRequest": 13
  },
  "users": [],
  "categories": [],
  "books": [],
  "bookCopies": [],
  "loans": [],
  "fines": [],
  "reservations": [],
  "bookRequests": []
}
```

- `schemaVersion` is an integer, starts at `1`, and drives migrations.
- `seededAt` records when the demo dataset was generated; it is informational only.
- `counters` replace database auto-increment. Each repository's `nextId(collection)` returns `++counters[name]`, matching the current 1-based IDs.
- Collections are plain arrays of DTO-shaped records, not JPA entities. They hold only the fields the UI consumes plus the fields rules need.

### 2.4 Record shapes

These mirror the actual response records in `backend/src/main/java/com/smartlibrary/dto/**` field for field, plus the minimum storage-only fields noted below.

```jsonc
// users (UserResponse + password storage fields)
{ "id": 1, "fullName": "", "email": "", "phoneNumber": null, "role": "MEMBER",
  "active": true, "createdAt": "2026-12-05T09:00:00.000Z", "version": 0,
  "passwordHash": "", "passwordSalt": "", "passwordIterations": 600000 }

// categories (CategoryResponse)
{ "id": 1, "name": "", "description": null,
  "createdAt": "2026-12-05T09:00:00.000Z", "version": 0 }

// books (BookResponse)
{ "id": 1, "isbn": "", "title": "", "author": "", "publisher": null,
  "publicationYear": null, "description": null, "categoryId": 1,
  "categoryName": "", "createdAt": "", "updatedAt": "", "version": 0 }

// bookCopies (BookCopyResponse)
{ "id": 1, "copyCode": "", "bookId": 1, "bookTitle": "", "status": "AVAILABLE",
  "acquiredAt": "", "version": 0 }

// loans (LoanResponse)
{ "id": 1, "userId": 1, "userFullName": "", "bookCopyId": 1, "copyCode": "",
  "bookId": 1, "bookTitle": "", "issueDate": "2026-12-05", "dueDate": "2026-12-19",
  "returnDate": null, "status": "ACTIVE", "overdue": false, "daysOverdue": 0,
  "createdAt": "", "version": 0 }

// fines (FineResponse)
{ "id": 1, "loanId": 1, "userId": 1, "userFullName": "",
  "amount": 1.5, "status": "UNPAID", "assessedAt": "", "paidAt": null, "version": 0 }

// reservations (ReservationResponse)
{ "id": 1, "userId": 1, "userFullName": "", "bookId": 1, "bookTitle": "",
  "reservationDate": "", "status": "WAITING", "effectiveStatus": "WAITING",
  "queuePosition": 1, "expiresAt": "", "version": 0 }

// bookRequests (BookRequestResponse)
{ "id": 1, "userId": 1, "userFullName": "", "bookId": 1, "bookTitle": "",
  "bookIsbn": "", "status": "PENDING", "requestedAt": "", "decidedAt": null,
  "decidedById": null, "decidedByName": null, "decisionNote": null,
  "loanId": null, "loanDueDate": null, "loanStatus": null, "version": 0 }
```

Field-level notes:

- `passwordHash`/`passwordSalt`/`passwordIterations` are the only extra user fields versus `UserResponse`; they are always stripped before a user object is returned to the UI.
- `version` is retained to match the response DTOs. In the browser it is an incrementing integer used for optimistic staleness detection, not a JPA lock.
- `overdue`, `daysOverdue`, `effectiveStatus`, and a book request's `loanDueDate`/`loanStatus` are **derived at read time** during DTO shaping and are never trusted from the stored record. Only the request's `loanId` is persisted.
- Display names (`userFullName`, `bookTitle`, `bookIsbn`, `copyCode`, `categoryName`, `decidedByName`) are resolved from the referenced IDs during DTO shaping, so renaming a user, book, or category is reflected everywhere immediately. The seed may write them for readability, but services must recompute them.
- `expiresAt` on reservations is stored and evaluated against the current clock, exactly like the old `effectiveStatus` logic.
- There are no response fields named `bookCount`, `totalCopies`, `availableCopies`, `reason`, `notes`, `waivedAt`, `reservedAt`, `fulfilledAt`, or `cancelledAt` in the current DTOs; the migration does not invent them. The book-detail availability count is computed in `BookDetailPage` from the loaded copies.

### 2.5 Validation on read and write

- `readDb()` parses the JSON, checks `schemaVersion`, checks that every required collection is an array, and checks counters exist. On any failure it tries `smartlibrary.db.backup`; if that also fails it throws a controlled storage error and the UI shows the existing error surface instead of a blank page.
- `writeDb()` serializes and writes; if `QuotaExceededError` occurs it surfaces a controlled error without partially writing.
- Writes happen in a `mutate(fn)` helper: read, `structuredClone` (or JSON clone) the document, run `fn(draft)`, validate the draft, then write. If `fn` throws, nothing is written. This is the closest Local Storage can get to the old `@Transactional` behavior.
- Session writes are independent and never touch the data document.

### 2.6 Cross-tab behavior

The old app had one server truth. In the browser, two tabs can both hold a document. The plan uses the `storage` event: when `smartlibrary.db` changes in another tab, the storage engine notifies subscribers, and `useApiResource`-backed pages can refetch. This is a small addition to the storage engine only; it does not change page code or add UI. If a page is mid-edit, its next save rereads the latest document before mutating, so it cannot silently overwrite a newer version with a stale full copy.

### 2.7 Schema migrations

- `schemaVersion` is compared at startup.
- Migrations are an ordered array of functions in `frontend/src/storage/migrations.js`, each transforming `vN` to `vN+1`.
- Before running migrations, the current document is copied to `smartlibrary.db.backup`.
- After success, the migrated document is written with the new version.
- A migration failure restores from backup and surfaces a controlled error; it never deletes user data.

---

## 3. Repository and Service Design

### 3.1 Storage engine contract (`storage/db.js`)

```js
readDb()                       // returns a deep-cloned validated document
mutate(fn)                     // read -> clone -> fn(draft) -> validate -> write -> notify
subscribe(listener)            // storage-event + local notify; returns unsubscribe
resetDb(reason)                // backup then reseed (used only by explicit demo reset if present)
```

Everything else goes through repositories. No page, context, or service imports `db.js` directly except the persistence layer below services.

### 3.2 Repositories

Each repository is a small module over the in-memory draft document. Naming mirrors the Spring Data repositories so the mapping is auditable.

| File | Reads | Writes | Key helpers |
|---|---|---|---|
| `repositories/users.js` | by id, by email, filter by role + free text, page | insert, update, delete | `findByEmail`, `existsByEmail`, `countByRole`, `search` |
| `repositories/categories.js` | by id, all, by name, page | insert, update, delete | `existsByName`, `findByName` |
| `repositories/books.js` | by id, by isbn exact, search by title/author contains + isbn exact, page | insert, update, delete | `search({title,author,isbn})`, `existsByIsbn`, `existsByCategoryId` |
| `repositories/bookCopies.js` | by id, by copyCode, by book, by status, page | insert, update, delete | `findByBookIdAndStatus`, `countByStatus`, `existsByCopyCode`, availability queries |
| `repositories/loans.js` | by id, by user, by book, by copy, by status, overdue, page | insert, update | `findActiveByCopy`, `findByUserId`, `findByStatus` |
| `repositories/fines.js` | by id, by loan, by user, by status, page | insert, update | `findByLoanId`, `findByUserId`, `findByStatus` |
| `repositories/reservations.js` | by id, by user, by book, by status, page | insert, update | `findByBookIdAndStatus`, `existsActiveByUserAndBook`, `maxQueuePosition(bookId)` |
| `repositories/bookRequests.js` | by id, by user, by status, page | insert, update | `findByUserId`, `findByStatus`, `findByBookId` |

Repository responsibilities stop at persistence and filtering. They do not enforce business rules such as "one active reservation," "only UNPAID fines can be paid," or "does the user own this loan." Those live in services, matching the current backend split.

### 3.3 Query, filter, sort, and paging semantics

All list endpoints return the existing `PageResponse` shape:

```js
{ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true }
```

`lib/pagination.js` provides:

```js
paginate(items, { page = 0, size = 20, sort = 'id,asc' })
searchAndPaginate(items, predicates, { page, size, sort })
```

Rules to match Spring behavior used by the pages:

- `page` is zero-based and defaults to `0`.
- `size` defaults to `20`.
- `sort` is `field,direction`; multiple sorts may be comma-separated pairs. Default direction is `asc`. Stable tie-break by `id` so paging never repeats or skips rows.
- String filters match the old queries: book title and author are case-insensitive "contains" (`like %...%`), ISBN is an exact match, and user name/email search is case-insensitive contains.
- `page` beyond the last page returns an empty `content` with correct `totalElements`/`totalPages`, not an error.
- `totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size)`; `first = page === 0`; `last = totalPages === 0 || page >= totalPages - 1`.

These exact defaults matter because pages call with `size: 12`, `size: 50`, `size: 100`, `sort: 'title,asc'`, `sort: 'copyCode,asc'`, `sort: 'id,desc'`, and `page: 0` and expect no surprises.

### 3.4 Service layer

| Service | Ports from backend | Core behavior to preserve |
|---|---|---|
| `services/authService.js` | `AuthService` | register, login with optional `expectedRole`, `me`, password hashing/verification, session creation |
| `services/bookService.js` | `BookService` | CRUD, unique ISBN, category existence, search/filter/page, delete guard when copies or reservations exist |
| `services/bookCopyService.js` | `BookCopyService` | CRUD, unique copy code, book existence, status filter, delete guard when any loan references the copy |
| `services/categoryService.js` | `CategoryService` | CRUD, unique name, delete guard when books reference it |
| `services/loanService.js` | `LoanService` | issue, return, my loans, all loans, overdue, ownership 404, status transitions, derived overdue, fine assessment |
| `services/fineService.js` | `FineService` + `FinePolicy` | list/filter, my fines, pay, waive, money rounding, status rules |
| `services/reservationService.js` | `ReservationService` | create, cancel, list, mark ready, fulfill, queue positions, 48h expiry, one active per user/book |
| `services/bookRequestService.js` | `BookRequestService` | create, mine, list, approve, reject; approval issues a copy and links a loan |
| `services/userService.js` | `UserService` | list/search, get, create, update, delete; privileged-account and delete guards; password hashing on create only |
| `services/dashboardService.js` | `DashboardService` | the 10 dashboard metrics computed from current data |

Services accept plain arguments, perform authorization using the current session identity, and return DTO-shaped objects. They throw typed errors from `lib/errors.js`; the `api/*` adapters let those rejections propagate so existing `getErrorMessage`/`getFieldErrors` handling keeps working.

### 3.5 Error compatibility

The old backend error body was:

```json
{
  "timestamp": "...",
  "status": 409,
  "error": "Conflict",
  "message": "...",
  "path": "/api/v1/...",
  "validationErrors": [{ "field": "isbn", "message": "..." }]
}
```

`lib/errors.js` reproduces this shape on a thrown `Error` with an `isAxiosError`-compatible `response` object:

```js
error.response = { status, data: { timestamp, status, error, message, path, validationErrors } }
```

That keeps `frontend/src/utils/errors.js` unchanged: `getErrorMessage` reads `error.response.data.message`, and `getFieldErrors` reads `error.response.data.validationErrors`. Status codes to preserve: `400` validation/bad role, `401` invalid credentials, `403` role mismatch/forbidden, `404` not found or non-owner, `409` duplicate/in-use/illegal state.

### 3.6 Transaction-sensitive operations

These are the operations that must be single `mutate` calls, because they touch more than one collection:

1. **Issue loan:** verify the user is active and the copy is `AVAILABLE` with no active loan; set copy `LOANED`; insert loan `ACTIVE` with `issueDate = today` and `dueDate = today + 14` (or the explicit due date when supplied and after the issue date).
2. **Return loan:** set loan `RETURNED` + `returnDate`; set copy `AVAILABLE`; if overdue, insert an `UNPAID` fine or refresh an existing `UNPAID` fine; never overwrite `PAID`/`WAIVED`.
3. **Pay fine:** only `UNPAID` -> `PAID`, set `paidAt`.
4. **Waive fine:** only `UNPAID` -> `WAIVED` (no timestamp field exists).
5. **Approve request:** set request `APPROVED` + `decidedAt` + `decidedBy`; issue the first `AVAILABLE` copy (or the requested copy when it belongs to the book) through the loan workflow; set request `loanId`.
6. **Reject request:** set `REJECTED` + `decidedAt` + `decidedBy` + `decisionNote`.
7. **Fulfill reservation:** only effective `WAITING`/`READY_FOR_PICKUP` -> `FULFILLED`; no loan and no copy change (the current service is status-only).
8. **Cancel reservation:** only effective `WAITING`/`READY_FOR_PICKUP` -> `CANCELLED`; no timestamp field exists.
9. **Delete book/copy/category/user:** check all references first, then delete; on failure throw `409` with no partial mutation.

---

## 4. Authentication and Session Design

### 4.1 Requirements from the user and from the current behavior

- Passwords must use **PBKDF2 via Web Crypto** with a **unique salt per user** and no plaintext storage.
- Login remains email + password, with an optional expected role for the librarian/admin portals.
- Session must persist locally and expire.
- Route guards keep the same redirects and role behavior.
- The plan must state plainly that client-side role checks are not server security.

### 4.2 Password format

- Algorithm: `PBKDF2` with `SHA-256`.
- Iterations: `600000` (OWASP-recommended range for PBKDF2-HMAC-SHA256; stored per user so it can be raised later).
- Salt: 16 random bytes from `crypto.getRandomValues`, stored as base64.
- Derived key length: 32 bytes, stored as base64.
- Hash/verify use `crypto.subtle.importKey` + `crypto.subtle.deriveBits`.
- Verification runs the derivation with the stored salt and iterations and compares with a constant-time comparison, not `===`.
- Plaintext passwords are never written to data, session, logs, or error messages.
- Password hashing is async, so login/register show the existing submit state while it runs.

Stored user fields: `passwordHash`, `passwordSalt`, `passwordIterations`. No `password`, no reversible encoding.

### 4.3 Seeding password hashes

The demo accounts must still work with password `Demo123!`. During seed generation, each seeded user gets a unique salt and a PBKDF2 hash of `Demo123!`. Seed generation is async once, on first load, and then persisted. It must not run on every page load. The seed function therefore returns a promise, and the app shows the existing loading treatment until the document is ready.

### 4.4 Session

Stored under `smartlibrary.auth` as:

```json
{
  "token": "opaque-session-id",
  "user": { "id": 1, "fullName": "", "email": "", "phoneNumber": null, "role": "MEMBER",
            "active": true, "createdAt": "", "version": 0 },
  "issuedAt": "2026-12-05T09:00:00.000Z",
  "expiresAt": "2026-12-05T10:00:00.000Z"
}
```

- `token` is an opaque random ID (for example 32 random bytes base64url). It is not a JWT and carries no claims. It exists only to preserve the existing `{ token, user }` session shape and `getToken()` contract.
- Lifetime mirrors the current JWT default: 1 hour. `expiresIn` can be expressed in milliseconds if any UI reads it; the current pages do not.
- `getSession()` returns `null` when the value is missing, malformed, `expiresAt` is in the past, or the referenced user no longer exists or is inactive. An expired session is cleared on read.
- `saveSession()` and `clearSession()` keep their current names and semantics. If `expiresAt` is not supplied, `saveSession` adds the default 1-hour expiry so existing callers and tests that pass only `{ token, user }` still work.
- Logout clears the session only; it never deletes library data.

### 4.5 `AuthContext`

Keep the public API used by pages and tests:

```js
const {
  token, user, isAuthenticated, role,
  isAdmin, isLibrarian, isMember, isStaff,
  loading, login, logout, register,
} = useAuth()
```

All current members of the context value are preserved. The `setUnauthorizedHandler` effect tied to `api/client.js` is removed because there is no Axios interceptor; expired sessions are instead detected by `getSession()` on mount and before guarded renders.

- On mount, if a session token exists, call `authApi.me()` exactly as today. The adapter is backed by the local users repository, so it returns the latest safe profile or rejects when the user is missing/inactive. Save the refreshed user on success, clear the session on rejection, and set `loading` false afterward. This preserves the existing startup and test contract.
- `login(credentials)` calls `authService.login` and saves the session.
- `register(payload)` calls `authService.register`; registration does **not** auto-login, matching the current backend behavior.
- `logout()` clears session and user state.
- No new context values are required by the existing pages.

### 4.6 Login and expected-role rules

Preserve the current backend behavior exactly:

- `expectedRole` is optional.
- An unknown expected role is a `400`.
- A valid expected role that does not match the user's role is a `403` with portal guidance.
- Invalid email or password is a generic `401` "Invalid email or password" (do not reveal which was wrong).
- Inactive users cannot log in; use the same generic message or the current account-disabled message, whichever the old service returned.
- Successful login returns `{ token, tokenType: 'Bearer', expiresIn, user }` shaped as today, with no password fields.

`LoginPage`, `PortalLoginPage`, and `RegisterPage` keep their validation, copy, navigation targets, and registered-email handoff.

### 4.7 Route guards

`RequireAuth` and `RequireRole` stay as they are. They read `useAuth()` and redirect to the same login paths:

- Member area -> `/login`
- Librarian area -> `/librarian/login`
- Admin area -> `/admin/login`

The guards remain a UX gate, not a security boundary.

### 4.8 Security statement (must stay visible in the app documentation)

> All authentication and authorization in the migrated app run in the user's browser. Password hashes, session data, and role checks are readable and modifiable by anyone with access to the browser or developer tools. Client-side role checks prevent accidental navigation and keep the demo coherent; they are **not** server security and must not be treated as protection for real data. The original backend enforced authorization on the server; a browser-only build cannot.

This limitation will be stated in the final README section, not only in this plan.

### 4.9 Test alignment

The current tests mock `../api/auth.js` and exercise `AuthProvider`, `tokenStorage`, guards, login, portal login, and registration. Keeping the `api/auth.js` exports and `smartlibrary.auth` key means these tests continue to describe the same behavior. New tests will be added for PBKDF2 hash/verify and expired-session handling; existing tests are not rewritten for transport reasons.

---

## 5. Seed Strategy

### 5.1 Principle

The browser app must start with exactly the Phase 1 demo dataset, shaped by the same rules. The authoritative source is:

- `backend/src/main/java/com/smartlibrary/seed/DemoDataCatalog.java` for lists and formulas.
- `backend/src/main/java/com/smartlibrary/seed/DemoDataSeeder.java` for date math, fine assessment, queue positions, request decisions, and linking.

The port is a straight translation of those two files into `frontend/src/storage/seed.js`. The backend files stay untouched as the reference.

### 5.2 Seeding lifecycle

1. On first load, `readDb()` finds no `smartlibrary.db`.
2. The app enters the existing loading state and builds the seed **once**, asynchronously (password hashing is async).
3. Dates are computed from "now" at seed time, exactly as the backend does, using the same day offsets.
4. IDs are allocated in the same order the old seeder inserted records: users, categories, books, copies, loans, fines, reservations, requests.
5. The completed document is written to `smartlibrary.db` with `schemaVersion: 1` and `seededAt`.
6. Subsequent loads read the stored document and never regenerate it. There is no reseed on refresh, no random data, and no extra records.
7. If the document is missing or unrecoverably corrupt, the app rebuilds the same deterministic dataset; it does not invent new values.
8. A deliberate "reset demo data" is **not** part of this phase unless the existing UI already exposes it. The current UI does not, so no reset button is added.

### 5.3 Users (15)

Order and values match `DemoDataCatalog.USERS`:

| # | Full name | Email | Phone | Role |
|---|---|---|---|---|
| 1 | Olivia Bennett | `demo.librarian1@example.com` | 555-0101 | LIBRARIAN |
| 2 | Marcus Reed | `demo.librarian2@example.com` | 555-0102 | LIBRARIAN |
| 3 | Ava Mitchell | `demo.member01@example.com` | 555-0201 | MEMBER |
| 4 | Noah Patel | `demo.member02@example.com` | 555-0202 | MEMBER |
| 5 | Mia Kowalski | `demo.member03@example.com` | 555-0203 | MEMBER |
| 6 | Ethan Berg | `demo.member04@example.com` | 555-0204 | MEMBER |
| 7 | Sofia Alvarez | `demo.member05@example.com` | 555-0205 | MEMBER |
| 8 | Liam O'Connor | `demo.member06@example.com` | 555-0206 | MEMBER |
| 9 | Chloe Nakamura | `demo.member07@example.com` | 555-0207 | MEMBER |
| 10 | Mason Delgado | `demo.member08@example.com` | 555-0208 | MEMBER |
| 11 | Isabella Novak | `demo.member09@example.com` | 555-0209 | MEMBER |
| 12 | Lucas Ferreira | `demo.member10@example.com` | 555-0210 | MEMBER |
| 13 | Harper Lindqvist | `demo.member11@example.com` | 555-0211 | MEMBER |
| 14 | Elijah Amin | `demo.member12@example.com` | 555-0212 | MEMBER |
| 15 | Priya Raman | `demo.admin@example.com` | 555-0100 | ADMIN |

All 15 use password `Demo123!`, hashed individually with a fresh salt. `active` is `true` for all seeded users.

### 5.4 Categories (12)

In order: Fiction; Science Fiction; Fantasy; Mystery & Thriller; Romance; History; Science & Technology; Computers & Programming; Business & Economics; Self-Help; Biography; Children's Literature.

Descriptions are copied verbatim from `DemoDataCatalog.CATEGORIES`; they are part of the existing data shown in the Categories screen.

### 5.5 Books (50) and copies (173)

- ISBN: `isbn13(n)` where `n` is the 1-based position in `BOOKS`; base `String.format("97814%07d", n)`, then the modulus-10 check digit as implemented in `DemoDataCatalog.isbn13`.
- Book fields: `title`, `author`, `publisher`, `publicationYear`, `categoryName`, `description` copied verbatim from `DemoDataCatalog.BOOKS`, in the same order, so IDs 1..50 match the old database.
- Copies per book: `2 + ((bookNumber - 1) % 4)` -> total `173`.
- Copy code: `String.format("COPY-%03d-%02d", bookNumber, copyNumber)`.
- `acquiredAt = now - (60 + bookNumber * 3) days`, exactly as `DemoDataSeeder` sets it.
- Default copy status: `AVAILABLE`.
- Special copies exactly as `SPECIAL_COPIES`:

| Book | Copy | Status |
|---|---|---|
| 7 | 2 | RESERVED |
| 29 | 2 | RESERVED |
| 20 | 2 | MAINTENANCE |
| 42 | 3 | MAINTENANCE |
| 48 | 4 | MAINTENANCE |
| 6 | 3 | MAINTENANCE |
| 34 | 3 | LOST |
| 45 | 2 | LOST |
| 28 | 5 | LOST |

Copies with an active seed loan end up `LOANED`; returned-loan copies stay `AVAILABLE`; special copies are never used by a loan. The status set is exactly `AVAILABLE`, `LOANED`, `RESERVED`, `MAINTENANCE`, `LOST`.

### 5.6 Loans (40)

`DemoDataSeeder` iterates `LOANS` with a 1-based `index`. The exact member/book/copy tuples and kinds are:

```
ACTIVE            (M1,7,1) (M2,29,1) (M3,1,1) (M4,11,1) (M5,35,2)
                  (M6,16,1) (M7,47,1) (M8,21,1) (M9,30,1) (M10,40,1)
ACTIVE_OVERDUE    (M1,12,1) (M2,36,1) (M4,8,2) (M6,19,1) (M9,33,2) (M11,43,1)
RETURNED_ON_TIME  (M1,2,1) (M2,4,1) (M3,13,1) (M3,25,1) (M5,22,1) (M5,31,1)
                  (M6,48,1) (M7,9,1) (M8,39,1) (M8,45,1) (M10,41,1) (M11,15,1)
                  (M12,50,1) (M12,17,1)
RETURNED_LATE     (M2,6,1,UNPAID) (M3,14,1,PAID) (M4,23,1,WAIVED) (M5,37,1,UNPAID)
                  (M7,10,1,PAID) (M9,34,1,UNPAID) (M10,46,1,WAIVED) (M11,44,2,PAID)
                  (M12,26,1,UNPAID) (M1,32,2,PAID)
```

Date math (all offsets from the seed "now", using whole days):

- `ACTIVE`: `issueDate = today - (3 + index % 5)`; `dueDate = issueDate + 14`; no return date; copy `LOANED`.
- `ACTIVE_OVERDUE`: `issueDate = today - (20 + index % 10)`; `dueDate = issueDate + 14`; no return date; status stored as `ACTIVE`; copy `LOANED`. The API/report layer derives overdue, and the stored status is never rewritten to `OVERDUE`.
- `RETURNED_ON_TIME`: `issueDate = today - (30 + index % 10)`; `dueDate = issueDate + 14`; `returnDate = dueDate - (1 + index % 4)`; status `RETURNED`; no fine.
- `RETURNED_LATE`: `issueDate = today - (45 + index % 10)`; `dueDate = issueDate + 14`; `returnDate = dueDate + (2 + index % 10)`; status `RETURNED`; fine assessed.

`index` is 1-based over the whole 40-loan list, not per kind.

### 5.7 Fines (10)

One fine per `RETURNED_LATE` loan, in loan order.

- `overdueDays = returnDate - dueDate` in whole days.
- `amount = overdueDays * 0.50`, rounded HALF_UP to 2 decimals.
- `assessedAt = returnDate at 10:00` local time.
- Status from the seed row: 4 `UNPAID`, 4 `PAID`, 2 `WAIVED`.
- `PAID` rows set `paidAt = assessedAt + 3 days`; `WAIVED` rows have no timestamp field, matching the current fine record.
- `loanId` links to the corresponding late-return loan; `userId` and `userFullName` are derived from that loan's member (the fine response has no book-title field).

### 5.8 Reservations (24)

Order is significant. It is the `RESERVATIONS` list exactly:

```
FULFILLED          (M1,3) (M3,27) (M5,44) (M7,24) (M9,38) (M11,48)
CANCELLED          (M2,15) (M4,18) (M6,49) (M8,42) (M10,20) (M12,6)
WAITING_EXPIRED    (M3,7) (M6,11) (M9,45)
WAITING            (M1,39) (M4,1) (M5,7) (M8,7) (M2,11) (M9,11) (M7,43)
READY_FOR_PICKUP   (M10,7) (M3,29)
```

Dates and queue positions:

- `WAITING`: `reservationDate = now - 8h`; `expiresAt = now + 40h`; status `WAITING`.
- `READY_FOR_PICKUP`: `reservationDate = now - 20h`; `expiresAt = now + 28h`; status `READY_FOR_PICKUP`.
- `WAITING_EXPIRED`: `reservationDate = now - 5d`; `expiresAt = now - 3d`; stored status `WAITING` (the API derives `effectiveStatus = EXPIRED`).
- `FULFILLED`: `reservationDate = now - 12d`; `expiresAt = now - 10d`; stored status `FULFILLED` (no separate fulfilled timestamp exists).
- `CANCELLED`: `reservationDate = now - 9d`; `expiresAt = now - 7d`; stored status `CANCELLED` (no separate cancelled timestamp exists).
- `queuePosition` per book: start at the current maximum for that book plus one (empty store -> `1`), and **terminal rows consume earlier positions** because the seeder increments for every row in the book's list, so the still-active rows continue the sequence exactly as the old queue service computed it.

The two `RESERVED` copies (book 7 copy 2, book 29 copy 2) line up with the two `READY_FOR_PICKUP` reservations.

### 5.9 Book requests (13)

Order and notes exactly from `BOOK_REQUESTS`:

```
PENDING   (M1,5) (M2,24) (M3,27) (M4,38) (M5,49) (M6,3) (M7,13)
APPROVED  (M3,25) (M1,2) (M10,41)
REJECTED  (M9,45)  "All copies are currently on loan; please try again later."
          (M11,28) "This title is already available on the shelf - no request needed."
          (M12,31) "The title is being replaced; a new edition is expected soon."
```

- `requestedAt = now - (2 + index)` days, `index` 1-based over 13.
- `PENDING`: `decidedAt = null`, `decidedById`/`decidedByName` = null, `loanId = null`.
- `APPROVED`: `decidedAt = requestedAt + 6h`; decider is librarian1 (`demo.librarian1@example.com`, id 1, name "Olivia Bennett"); link to the first seeded loan for the same member and book (this is exactly the old seeder behavior), and store its `loanId`.
- `REJECTED`: `decidedAt = requestedAt + 6h`; same decider; `decisionNote` as above.

The approved `(M3,25)` request links to the `RETURNED_ON_TIME` loan `(M3,25,1)`, `(M1,2)` to `(M1,2,1)`, and `(M10,41)` to `(M10,41,1)`.

### 5.10 Counters and derived values after seed

After seeding, `counters` equal: users 15, categories 12, books 50, bookCopies 173, loans 40, fines 10, reservations 24, bookRequests 13. New records continue from these numbers. Derived values (`overdue`, `daysOverdue`, `effectiveStatus`) are computed on read and are not trusted from the seed document.

### 5.11 Seed acceptance checks

- Counts in `5.10` match exactly.
- A known book (for example `Dune`, position 7) has ISBN `97814` + `0000007` + check digit, 4 copies, and copy 2 `RESERVED`.
- Login works for all 15 demo accounts with `Demo123!`.
- No duplicate copy is used by two loans; no member has two active reservations for the same book; no member has two requests for the same book.
- Refreshing the page does not change dates, counts, IDs, or queue positions.
- Clearing only `smartlibrary.auth` signs the user out without changing library data.
- Clearing `smartlibrary.db` rebuilds the same dataset with new current dates (the same offsets), not different records.

---

## 6. Business Rule Mapping

Each rule below states the old behavior and where it lives after migration. "Service" means the named file in `frontend/src/services/`; "repository" means the collection helper it calls.

### 6.1 Identity and roles

| Rule | Old behavior | New location |
|---|---|---|
| Register | Always creates `MEMBER`, `active: true`, hashes password, returns user without token | `authService.register` |
| Duplicate email | `409` with field error on `email` | `authService.register` + users repo `existsByEmail` |
| Login | Email + password; generic `401` on bad credentials | `authService.login` |
| Expected role | Optional; unknown -> `400`; mismatch -> `403` with portal guidance | `authService.login` |
| Inactive account | Cannot log in | `authService.login` |
| Current user | `GET /auth/me` returns safe profile | `authService.me` + session |
| Create user | Librarian/admin only; role from payload; password required | `userService.create` |
| Update user | Profile, role, and active flag only; the update payload deliberately has no password | `userService.update` |
| Privileged account guard | Only an ADMIN may create, edit, or delete an account whose current or requested role is `LIBRARIAN` or `ADMIN`; staff may manage members | `userService` |
| Delete user | `409` if loans, reservations, or book requests reference the user | `userService.delete` |
| Members cannot see others' rows | Non-owner access is `404`, not `403` | `loanService`, `fineService`, `reservationService`, `bookRequestService` |

### 6.2 Books and categories

| Rule | Old behavior | New location |
|---|---|---|
| Unique ISBN | `409` on duplicate | `bookService.create/update` |
| Category must exist | `400` invalid reference | `bookService` + categories repo |
| Search | title/author case-insensitive contains, ISBN exact; paged; no category filter parameter exists | `bookService.list` + `pagination` |
| Delete book | `409` if any copies or reservations reference it (copies in turn block against loan references) | `bookService.delete` |
| Category unique name | `409` on duplicate | `categoryService` |
| Delete category | `409` if books reference it | `categoryService.delete` |

### 6.3 Book copies

| Rule | Old behavior | New location |
|---|---|---|
| Unique copy code | `409` on duplicate | `bookCopyService` |
| Book must exist | `400` invalid reference | `bookCopyService` |
| Status values | `AVAILABLE`, `LOANED`, `RESERVED`, `MAINTENANCE`, `LOST` | `bookCopyService`, constants |
| Filter by book/status | Paged | `bookCopyService.list` |
| Acquired date | `acquiredAt = now` on create | `bookCopyService.create` |
| Delete copy | `409` if **any** loan (active or historical) references it | `bookCopyService.delete` |
| Status changes | Update applies the requested status directly; the current service has no transition guard | `bookCopyService.update` |

### 6.4 Loans

| Rule | Old behavior | New location |
|---|---|---|
| Issue | Librarian supplies a user and a copy; user must be active; copy must be `AVAILABLE` with no active loan; sets copy `LOANED`; creates `ACTIVE` loan; `issueDate = today`, `dueDate = today + 14` unless an explicit later due date is supplied | `loanService.issue` |
| One active loan per copy | Reject if copy already on loan | `loanService.issue` |
| Return | Sets `returnDate = today`, status `RETURNED`, copy `AVAILABLE`; rejects an already-returned loan; also accepts a stored `OVERDUE` status for compatibility even though the UI never persists it | `loanService.returnLoan` |
| Overdue | Derived when `dueDate < today` and status is `ACTIVE`; stored status stays `ACTIVE` | `loanService` DTO shaping |
| Days overdue | Whole days between `dueDate` and `today` | `loanService` |
| My loans | Filter by session user; `404` for non-owner direct IDs | `loanService.listMine` |
| All loans | Staff-gated; filter by `status` and `userId` only; paged; `status=OVERDUE` maps to active loans past due | `loanService.list` |
| Overdue list | `ACTIVE` loans with `dueDate < today` | `loanService.listOverdue` |
| Delete | Loans are not deleted by the UI; no delete endpoint is exposed | not implemented |

### 6.5 Fines

| Rule | Old behavior | New location |
|---|---|---|
| Assessment | On return, `overdueDays = returnDate - dueDate`; if > 0, amount = `days * 0.50` HALF_UP 2dp | `fineService.assessForReturn` |
| Duplicate fine | Return refreshes an existing `UNPAID` fine; never overwrites `PAID` or `WAIVED` | `fineService.assessForReturn` |
| Pay | Only `UNPAID -> PAID`; sets `paidAt` | `fineService.pay` |
| Waive | Only `UNPAID -> WAIVED`; no timestamp or note field exists | `fineService.waive` |
| My fines | Session user only; `404` for non-owner | `fineService.listMine` |
| All fines | Staff-gated; filter by `status` only; paged | `fineService.list` |
| Money | Numeric values with 2-decimal rounding; UI formats with `formatCurrency` | `fineService` |

### 6.6 Reservations

| Rule | Old behavior | New location |
|---|---|---|
| Hold window | 48 hours (`expiresAt = reservationDate + 48h`) | `reservationService.create` |
| One active reservation | A member cannot hold two `WAITING`/`READY_FOR_PICKUP` reservations for the same book | `reservationService.create` |
| Queue position | Per book, `max(queuePosition among effective WAITING/READY) + 1`; terminal history does not block reuse in the live service | `reservationService.create` + reservations repo |
| Effective status | `WAITING`/`READY_FOR_PICKUP` with `expiresAt < now` is reported as `EXPIRED` | `reservationService` DTO shaping |
| Cancel | Only effective `WAITING`/`READY_FOR_PICKUP` -> `CANCELLED`; status-only, no timestamp field | `reservationService.cancel` |
| Mark ready | Librarian moves effective `WAITING` -> `READY_FOR_PICKUP` and resets `expiresAt = now + 48h`; does not reserve a copy | `reservationService.markReady` |
| Fulfill | Librarian moves effective `WAITING`/`READY_FOR_PICKUP` -> `FULFILLED`; status-only, no loan and no copy change | `reservationService.fulfill` |
| My reservations | Session user only; `404` for non-owner | `reservationService.listMine` |
| All reservations | Staff-gated; filter by `status` only; paged | `reservationService.list` |

### 6.7 Book requests

| Rule | Old behavior | New location |
|---|---|---|
| Create | Active user + book; block only if a `PENDING` request already exists for that user/book; book must exist | `bookRequestService.create` |
| My requests | Session user only; `404` for non-owner | `bookRequestService.listMine` |
| All requests | Staff-gated; filter by `status` only; paged | `bookRequestService.list` |
| Approve | Sets `APPROVED`, `decidedAt`, `decidedBy`; issues the first `AVAILABLE` copy of that book (or the specified copy if valid) through `loanService`; links `loanId` | `bookRequestService.approve` |
| Approve with no copy | `409` with a clear message; request stays `PENDING` | `bookRequestService.approve` |
| Reject | Sets `REJECTED`, `decidedAt`, `decidedBy`, optional note | `bookRequestService.reject` |
| Re-decide | Only `PENDING` requests can be approved/rejected | `bookRequestService` |

### 6.8 Dashboard

`DashboardService` computes exactly 10 metrics, and `AdminOverviewPage` reads these exact keys. The browser service returns the same object:

| Key | Meaning |
|---|---|
| `totalBooks` | Number of book titles |
| `totalBookCopies` | Number of physical copies |
| `availableCopies` | Copies with status `AVAILABLE` |
| `borrowedCopies` | Copies with status `LOANED` |
| `pendingRequests` | Book requests with status `PENDING` |
| `activeLoans` | Loans with status `ACTIVE` (includes overdue) |
| `overdueLoans` | `ACTIVE` loans with `dueDate < today` |
| `outstandingFines` | Sum of `amount` for `UNPAID` fines |
| `totalStudents` | Users with role `MEMBER` |
| `totalLibrarians` | Users with role `LIBRARIAN` |

Definitions match the old queries and the labels/hints in `AdminOverviewPage`. `LibrarianOverviewPage` continues to derive its six cards from the list endpoints' `totalElements`, so list pagination must be correct even when `size: 1` is requested.

### 6.9 Validation parity

Field constraints to keep in the browser validation layer, matching the backend DTO annotations used by the forms:

- Register: full name required, max 120; email required/valid, max 180; password 8..100; phone max 30.
- Book: isbn required, max 20; title required, max 255; author required, max 180; publisher max 180; publication year 1450..2100; description max 1000; category optional.
- Book copy: copy code required, max 50; book required; status required.
- User create: full name required; email required/unique; password required 8..100; role required; phone optional. User update has the same profile constraints but no password field.
- Fines/reservations/loans: no free-text forms; actions are buttons.

Client validation stays in the pages where it already exists; `lib/validation.js` supplies the same messages for service-side checks so error responses look like `validationErrors` arrays and populate the same fields.

### 6.10 Rules intentionally not invented

To respect the "no new features" constraint, the migration does **not** add:

- Email verification, password reset, remember-me, refresh tokens, or account lockout.
- Multi-copy loans, renewals, hold fees, or fine payments by members.
- Soft delete, audit log, or undo.
- Any new status, route, field, page, or report.
- Any data beyond the exact seed plus records the existing screens can create.

---

## 7. Frontend Migration Mapping

### 7.1 Ground rules

- Every existing route in `frontend/src/routes/AppRoutes.jsx` stays at the same path with the same component and the same guard.
- Every page keeps its imports of `../api/*.js` / `../../api/*.js`. The migration changes what those modules do internally, not their names or exported functions.
- No page, layout, component, CSS, label, table column, form field, or validation message changes for transport reasons.
- `frontend/src/api/client.js` (Axios instance and interceptors) is deleted; nothing imports it after the adapters are rewritten.
- `VITE_API_BASE_URL` and `frontend/.env.example` become unused; they are removed only if nothing else reads them.
- `frontend/src/utils/format.js`, `frontend/src/utils/errors.js`, `frontend/src/hooks/useApiResource.js`, `frontend/src/components/ui/*`, layouts, and page files stay as-is.

### 7.2 Page -> API -> service map

| Page(s) | API module / functions | New service |
|---|---|---|
| `HomePage` | None (static hero/features/CTA) | none |
| `CatalogPage` | `books.listBooks` | `bookService.list` |
| `BookDetailPage` | `books.getBook`, `bookCopies.listBookCopies`, `reservations.createReservation`, `bookRequests.createBookRequest` | `bookService.get`, `bookCopyService.list`, `reservationService.create`, `bookRequestService.create` |
| `LoginPage` | `auth.login` via `AuthContext` | `authService.login` |
| `PortalLoginPage` | `auth.login` with `expectedRole` via `AuthContext` | `authService.login` |
| `RegisterPage` | `auth.register` via `AuthContext` | `authService.register` |
| `MemberOverviewPage` | `loans.listMyLoans`, `reservations.listMyReservations`, `fines.listMyFines` | `loanService.listMine`, `reservationService.listMine`, `fineService.listMine` |
| `MyLoansPage` | `loans.listMyLoans` | `loanService.listMine` |
| `MyReservationsPage` | `reservations.listMyReservations`, `reservations.cancelReservation` | `reservationService.listMine`, `reservationService.cancel` |
| `MyRequestsPage` | `bookRequests.listMyBookRequests` | `bookRequestService.listMine` |
| `MyFinesPage` | `fines.listMyFines` | `fineService.listMine` |
| `LibrarianOverviewPage` | `books.listBooks`, `loans.listLoans`, `loans.listOverdueLoans`, `reservations.listReservations`, `fines.listFines`, `users.listUsers` | `bookService.list`, `loanService.list`, `loanService.listOverdue`, `reservationService.list`, `fineService.list`, `userService.list` |
| `CirculationPage` | `loans.listLoans`, `loans.issueLoan`, `loans.returnLoan`, `users.listUsers`, `bookCopies.listBookCopies` | `loanService.*`, `userService.list`, `bookCopyService.list` |
| `OverdueLoansPage` | `loans.listOverdueLoans`, `loans.returnLoan` | `loanService.listOverdue`, `loanService.returnLoan` |
| `ManageBooksPage` | `books.*`, `categories.listCategories` | `bookService.*`, `categoryService.list` |
| `ManageCopiesPage` | `bookCopies.*`, `books.listBooks` | `bookCopyService.*`, `bookService.list` |
| `ManageCategoriesPage` | `categories.*` | `categoryService.*` |
| `BookRequestsPage` | `bookRequests.listBookRequests`, `approveBookRequest`, `rejectBookRequest` | `bookRequestService.*` |
| `LibrarianReservationsPage` | `reservations.listReservations`, `markReservationReady`, `fulfillReservation` | `reservationService.*` |
| `LibrarianFinesPage` | `fines.listFines`, `payFine`, `waiveFine` | `fineService.*` |
| `ManageUsersPage` | `users.*` | `userService.*` |
| `AdminOverviewPage` | `dashboard.getDashboardStats` | `dashboardService.stats` |

If a page imports a helper that disappears (only `api/client.js` is expected), the fix is a one-line import change to the new adapter or service. No markup change.

### 7.3 API adapter contract

Each `api/*.js` function becomes a thin async wrapper:

```js
// api/books.js
import { bookService } from '../services/bookService.js'

export async function listBooks(params) { return bookService.list(params) }
export async function getBook(id) { return bookService.get(id) }
export async function createBook(payload) { return bookService.create(payload) }
export async function updateBook(id, payload) { return bookService.update(id, payload) }
export async function deleteBook(id) { return bookService.remove(id) }
```

- Functions stay `async` so callers and tests that mock them resolve identically.
- Return values are already DTO-shaped; no Axios `.data` unwrapping remains.
- Rejections use the compatibility error object from `lib/errors.js`, so `getErrorMessage`/`getFieldErrors` are unchanged.
- IDs arriving from route params are strings (`/catalog/:bookId`); adapters/services coerce them with `Number(id)` and reject non-numeric or missing IDs with the same `404`/`400` behavior as the old `@PathVariable Long` conversion.

### 7.4 Auth and session files

| File | Change |
|---|---|
| `auth/tokenStorage.js` | Keep the module and function names; store/read `{ token, user, issuedAt, expiresAt }`; add expiry check and malformed-data handling; keep `smartlibrary.auth` key |
| `auth/AuthContext.jsx` | Keep the public API; call the browser auth service; validate session on mount; remove the `api/client.js` 401-handler effect; same `loading` gate |
| `auth/RequireAuth.jsx` | No change |
| `auth/RequireRole.jsx` | No change |
| `auth/guards.test.jsx` | No change to scenarios |
| `auth/AuthContext.test.jsx` | Still mocks `../api/auth.js`; unchanged |
| `auth/tokenStorage.test.js` | Extended with expiry cases; existing cases unchanged |

### 7.5 Files added, changed, removed

**Added (internal only):**

- `frontend/src/storage/{keys,db,migrations,seed,session}.js`
- `frontend/src/lib/{clock,pagination,validation,errors,money}.js`
- `frontend/src/repositories/*.js` (8 files)
- `frontend/src/services/*.js` (10 files)
- Tests under `frontend/src/storage/`, `frontend/src/services/`, `frontend/src/lib/`

**Changed:**

- `frontend/src/api/*.js` (10 modules; same exports)
- `frontend/src/auth/tokenStorage.js`, `frontend/src/auth/AuthContext.jsx`
- `frontend/package.json` only if a test script or metadata must reflect removed deps; dependencies themselves are removed, not added
- `README.md` run instructions and the security note

**Removed:**

- `frontend/src/api/client.js` and `frontend/src/api/client.test.js`
- `axios` from `frontend/package.json` and the lockfile
- `frontend/.env.example` is unused once `VITE_API_BASE_URL` is gone; leave it in place unless the user approves removing it
- Any README instructions to start Spring Boot, MySQL, Maven, or the backend

**Left untouched:**

- All `backend/**`, database scripts, and Phase 1 report
- All page/component/layout/CSS files unless a broken import must be repointed

### 7.6 Root `npm run dev:all`

The project root currently has **no `package.json`**, so `npm run dev:all` does not exist. To meet the final requirement without adding dependencies or changing the app structure, Phase 3 will add a minimal root `package.json` containing only:

```json
{
  "name": "smart-library",
  "private": true,
  "scripts": {
    "dev:all": "npm --prefix frontend run dev",
    "build": "npm --prefix frontend run build",
    "test": "npm --prefix frontend run test",
    "lint": "npm --prefix frontend run lint"
  }
}
```

No root dependencies, no workspaces, no extra tooling. `npm run dev:all` then starts the Vite dev server from the root using the existing `frontend` app. Running `npm install` in `frontend` remains the only install step.

### 7.7 Startup sequence after migration

1. `npm install` in `frontend` (dependencies only, no backend).
2. `npm run dev` in `frontend`, or `npm run dev:all` from the root.
3. The app loads; if `smartlibrary.db` is absent it seeds once and persists.
4. Public pages work immediately.
5. `/login`, `/librarian/login`, and `/admin/login` authenticate against local data.
6. Route guards send users to the correct dashboard for their role.

No Spring Boot, Java, Maven, MySQL, JPA/Hibernate, Spring Security, JWT, backend API, or Axios is required at any step.

---

## 8. Implementation Phases

Phase 3 below is the implementation phase that follows this plan. The sub-steps are ordered so the app is testable after each one and a failure can be isolated.

### 8.0 Preconditions

- Phase 1 report and this plan approved.
- Working tree reviewed: only planning documents added; no app files changed.
- `frontend` tests and lint are green before starting (Phase 1 baseline: 18 files / 78 tests; 1 cosmetic lint warning).
- Node version satisfies Vite's engine range (`^20.19.0 || >=22.12.0`; local Node is 24).

### 8.1 Step 1 - Storage engine and clock

**Deliverables**

- `storage/keys.js`, `storage/db.js`, `storage/migrations.js`, `lib/clock.js`, `lib/errors.js`, `lib/money.js`.
- Unit tests for read/write, corrupt JSON, missing collections, backup/restore, quota failure, transaction rollback, expiry helpers, date-only and datetime helpers, HALF_UP rounding.

**Gate**

- No UI change. Storage tests pass. Importing the app is unchanged because nothing yet uses the engine.

### 8.2 Step 2 - Repositories and pagination

**Deliverables**

- `repositories/*.js` for all 8 collections.
- `lib/pagination.js` with `paginate` and filtered search.
- Tests for each repository: CRUD, unique constraints, filters, counts, page boundaries, stable sort, empty results.

**Gate**

- Repository tests pass against an in-memory document. No UI change.

### 8.3 Step 3 - Seed

**Deliverables**

- `storage/seed.js` porting `DemoDataCatalog` and `DemoDataSeeder` exactly.
- Async seed with unique PBKDF2 salt per user; the user list, categories, books, copies, loans, fines, reservations, requests, dates, decision notes, and links match Section 5.
- Tests for counts, ISBN checksum, copy codes, special copies, date offsets, fine amounts, queue positions, approved request links, and every demo login.

**Gate**

- Seed test asserts every count and spot-checks a sample of rows. A seeded document can be read by repositories. No UI change yet.

### 8.4 Step 4 - Services

**Deliverables**

- `services/*.js` for auth, books, copies, categories, loans, fines, reservations, requests, users, dashboard.
- Error compatibility object and role/ownership checks.
- Tests per service covering success, validation, `400/401/403/404/409`, status transitions, derived fields, transaction-sensitive operations, and dashboard keys.

**Gate**

- Service tests pass. No page is wired yet.

### 8.5 Step 5 - Auth and session

**Deliverables**

- `storage/session.js` with 1-hour expiry, malformed/expired handling.
- `api/auth.js` -> `authService`; `AuthContext` update; `tokenStorage` update.
- PBKDF2 hash/verify tests, expected-role tests, inactive-user tests, expiry tests.

**Gate**

- `AuthContext.test.jsx`, `guards.test.jsx`, `tokenStorage.test.js`, `LoginPage.test.jsx`, `PortalLoginPage.test.jsx`, `RegisterPage.test.jsx` pass with the same scenarios.

### 8.6 Step 6 - API adapters

**Deliverables**

- Rewrite the remaining 9 `api/*.js` modules to call services, keeping every export and return shape.
- Delete `api/client.js` and `api/client.test.js`.
- Remove Axios and `VITE_API_BASE_URL` usage.

**Gate**

- A grep confirms no `axios`, `apiClient`, `localhost:8080`, `VITE_API`, or `fetch(` remains in `frontend/src`.
- All page tests that mock API modules still pass.

### 8.7 Step 7 - Bootstrap wiring and README

**Deliverables**

- On app start, ensure the database exists (read or seed) before the first data-dependent render, using the existing loading state.
- Optional cross-tab refresh via the storage event, with no UI change.
- Root `package.json` with `dev:all`, `build`, `test`, `lint` delegating to `frontend`.
- README updates: browser-only run steps, demo accounts, storage keys, reset instructions (clear the two keys), and the client-side security statement.

**Gate**

- Fresh clone simulation: remove `smartlibrary.db` and `smartlibrary.auth`, `npm install` in `frontend`, `npm run dev:all` from root, app seeds and loads.

### 8.8 Step 8 - Full verification and cleanup

**Deliverables**

- Full `npm run test` and `npm run lint` in `frontend`, plus `npm run build`.
- Manual walkthrough of every route as MEMBER, LIBRARIAN, and ADMIN.
- Confirmation that backend and database files are untouched.
- No commit or push unless separately requested.

**Gate**

- Section 9 acceptance criteria all pass.

### 8.9 Phase boundaries

| Boundary | Allowed | Not allowed |
|---|---|---|
| Phase 2 (this document) | Planning, inspection, one Markdown file | Any app code, dependency, config, commit |
| Phase 3 implementation | The files listed in 7.5 and the root `package.json` | Deleting backend/DB, new features, new pages, dummy data |
| Phase 4 (separate approval) | Only what the user approves after Phase 3 | Anything else |

---

## 9. Testing and Acceptance Criteria

### 9.1 Test strategy

- **Unit:** storage engine, clock, money, pagination, validation, repositories, services, password hashing.
- **Integration (browser-side):** service calls against a seeded in-memory document; transaction-sensitive flows across collections.
- **Component:** existing Vitest + Testing Library suites, unchanged in intent, with API modules mocked or replaced by real adapters over a seeded document.
- **End-to-end smoke (manual or scripted):** start from root, seed, log in as each role, exercise every route and the main actions.
- **Build:** `npm run build` must succeed with no missing imports.
- **Lint:** `npm run lint` must have no errors; the single pre-existing `AuthContext.jsx` react-refresh warning is either resolved or explicitly noted.

### 9.2 Existing test suites that must remain green

`frontend/src/api/client.test.js` is deleted with `client.js`. Every other existing suite must pass:

- `auth/AuthContext.test.jsx`
- `auth/guards.test.jsx`
- `auth/tokenStorage.test.js`
- `pages/CatalogPage.test.jsx`
- `pages/LoginPage.test.jsx`
- `pages/PortalLoginPage.test.jsx`
- `pages/RegisterPage.test.jsx`
- `pages/admin/AdminOverviewPage.test.jsx`
- `pages/librarian/BookRequestsPage.test.jsx`
- `pages/librarian/CirculationPage.test.jsx`
- `pages/librarian/LibrarianFinesPage.test.jsx`
- `pages/member/MyFinesPage.test.jsx`
- `pages/member/MyLoansPage.test.jsx`
- `pages/member/MyRequestsPage.test.jsx`
- `pages/member/MyReservationsPage.test.jsx`
- `utils/errors.test.js`
- `utils/format.test.js`

The Phase 1 baseline was 18 files / 78 tests passing. After deleting `client.test.js` (which tested Axios behavior that no longer exists), the expected baseline is 17 files, with new tests added for the storage/services layers.

### 9.3 New tests required

| Area | Cases |
|---|---|
| Storage | missing key, valid read, corrupt JSON, missing collection, migration success/failure, backup restore, quota error, mutate rollback, cross-tab notify |
| Clock | today, local date parse, add days/hours, whole-day diff across DST, due-date comparison |
| Money | `0.5 * n` rounding HALF_UP to 2dp, sums, formatting inputs |
| Pagination | default page/size/sort, page 0, last page, beyond-last page, empty set, multi-sort, case-insensitive filters |
| Password | hash/verify success, wrong password, unique salt per user, iterations stored, no plaintext field in document |
| Session | save/read, malformed, expired, user missing/inactive, logout clears only session |
| Auth | register forces MEMBER, duplicate email, login ok, bad password, unknown expected role, role mismatch, inactive user |
| Loans | issue, duplicate copy, wrong book, return on time, return late fine, overdue derivation, ownership `404` |
| Fines | assess, refresh `UNPAID`, preserve `PAID`/`WAIVED`, pay, waive, illegal transitions |
| Reservations | 48h expiry, one active per member/book, queue positions, cancel rules, mark ready, fulfill, derived `EXPIRED` |
| Requests | create rules, approve issues copy and links loan, approve with no copy, reject with note, re-decide blocked |
| Users | create/update/delete, duplicate email, privileged-account guard, delete guards |
| Dashboard | all 10 keys and values on seeded data |
| Seed | counts, ISBN checksum, copy count formula, special copies, date offsets, fine amounts, queue positions, request links, all demo logins |

### 9.4 Functional acceptance criteria

1. `npm run dev:all` from the project root starts the app with no backend running.
2. The app loads with exactly 15 users, 12 categories, 50 books, 173 copies, 40 loans, 10 fines, 24 reservations, and 13 requests.
3. Public routes `/`, `/catalog`, `/catalog/:bookId`, `/login`, `/register`, `/forbidden`, and unknown routes render and behave as before.
4. MEMBER can sign in at `/login` and sees `/dashboard`, `/dashboard/loans`, `/dashboard/reservations`, `/dashboard/requests`, `/dashboard/fines`.
5. LIBRARIAN can sign in at `/librarian/login` and sees all `/librarian/*` routes.
6. ADMIN can sign in at `/admin/login`, sees all `/admin/*` routes, and may also use `/librarian/*` routes.
7. A MEMBER hitting a librarian/admin route is redirected to the same login path as before; a signed-in wrong-role user sees the same forbidden behavior as before.
8. Registering creates an active MEMBER, does not auto-login, and blocks duplicate emails with a field error.
9. All 15 demo accounts log in with `Demo123!`; wrong passwords fail with the same generic message.
10. Issue, return, pay, waive, cancel, mark ready, fulfill, approve, and reject produce the same statuses, dates, copy states, fine amounts, queue positions, and links as the backend.
11. Overdue and `EXPIRED` are derived on read and never persisted as status changes.
12. Search, filters, sort, and pagination return the same `PageResponse` shape and sensible results for the parameters the pages use.
13. Data survives a refresh; signing out and back in preserves data.
14. Clearing `smartlibrary.auth` signs out without losing data; clearing `smartlibrary.db` reseeds the same dataset.
15. No network requests to `localhost:8080` or any backend occur at runtime.
16. `npm run build` and `npm run lint` pass.

### 9.5 Non-functional acceptance criteria

- No plaintext password anywhere in Local Storage, session, DOM, or console.
- The document stays well under the Local Storage quota at demo size.
- A corrupt document produces a controlled error surface, not a white screen.
- Two tabs converge after a write via the storage event.
- No page layout, label, table, form, or route differs from the current UI.
- No new dependency is added; Axios is removed.

### 9.6 Explicitly out of scope for acceptance

- Server-grade security. Client-side role checks are explicitly not a security boundary.
- Real concurrency, multi-device sync, backup/export, or admin data migration.
- Any feature not already present in the current UI.

---

## 10. Risks and Mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Client-side auth is mistaken for real security | High | High | State the limitation in the README and in code comments at the auth service; never claim server-grade security; keep the demo dataset fictional |
| 2 | Whole-document writes lose data if two tabs write concurrently | Medium | High | Re-read before mutate; write only inside `mutate`; notify other tabs via the `storage` event; keep a backup key before migrations |
| 3 | Local Storage quota exceeded | Low at demo size | Medium | Keep only needed fields; catch `QuotaExceededError`; show a controlled error; do not add logs or binary data |
| 4 | Corrupt or manually edited document crashes the app | Medium | High | Validate on read; fall back to `smartlibrary.db.backup`; if that fails, rebuild the deterministic seed with a warning surface |
| 5 | Seed drifts from the backend dataset | Medium | High | Port from `DemoDataCatalog`/`DemoDataSeeder` mechanically; assert exact counts, formulas, special copies, date offsets, and request links in tests |
| 6 | PBKDF2 cost makes first load slow | Medium | Medium | Seed once and persist; hash 15 users in parallel; show the existing loading state; keep iterations stored per user so they can be tuned |
| 7 | Wrong password or timing comparison leaks information | Low | Medium | Single generic `401` message; constant-time compare; same code path for unknown email and wrong password |
| 8 | Derived fields drift from stored values | Medium | Medium | Never trust stored `overdue`, `daysOverdue`, `effectiveStatus`, counts; always recompute in service DTO shaping |
| 9 | Pagination/sort differs from Spring and breaks pages | Medium | Medium | Match zero-based page, default size 20, `field,dir` sort, stable `id` tie-break; test the exact parameters each page uses |
| 10 | Date handling differs across time zones/DST | Medium | Medium | Store ISO strings; use one clock helper; compare date-only values for due dates; test DST boundaries |
| 11 | A page imports a removed helper or Axios | Medium | High | Grep gate for `axios`, `apiClient`, `VITE_API`, `localhost:8080`; build must pass; keep the `api/*` export surface identical |
| 12 | Error handling stops populating form fields | Medium | High | Recreate the old error envelope on thrown errors; keep `utils/errors.js` unchanged; test representative `400`/`409` cases |
| 13 | Root `npm run dev:all` does not exist | Certain until added | Medium | Add the minimal root `package.json` in Phase 3; verify from a clean shell; no root dependencies |
| 14 | Backend/DB files are accidentally modified or removed | Low | High | Phase 3 touches only `frontend/**`, root `package.json`, and README; review the diff before finishing; no destructive commands |
| 15 | Existing tests are "fixed" by weakening assertions | Medium | High | Keep test intent; only change mocks/imports required by transport; add new tests rather than deleting meaningful ones |
| 16 | Hidden dependency on backend-only behavior (e.g., DB constraints) | Medium | Medium | Map every backend rule in Section 6; test uniques, foreign-key-like references, and delete guards explicitly |
| 17 | Scope creep into new features or UI | Medium | High | Freeze routes, pages, fields, labels, and seed; reject anything not in this plan; Phase 4 only with approval |
| 18 | Migration/reset erases user-created records | Low | High | Back up before migration; only reseed when the document is absent or unrecoverable; never auto-reset on version bumps without backup |

### 10.1 Assumptions

- The browser supports Web Crypto `PBKDF2` (all current evergreen browsers do; the app already targets modern React/Vite).
- Local Storage is available and not blocked; if it is blocked, the app shows a controlled error rather than silently losing writes.
- The demo dataset remains fictional and small.
- The current frontend pages and tests are the contract; no redesign is requested.
- Phase 3 is a separate approval; this document does not authorize implementation.

### 10.2 Open decisions carried into Phase 3

- Exact PBKDF2 iteration count (plan recommends 600000; it is stored per user so it can change).
- Session lifetime (plan matches the current 1-hour JWT default).
- Whether the optional cross-tab refresh ships in Phase 3 or is deferred; it is additive and does not change the UI.
- Whether `frontend/.env.example` is deleted or left as an empty deprecation note.
- The footer currently says "Built with React and Spring Boot". The UI freeze says leave it untouched; a factual update would be a one-line copy change. Default: leave it unchanged unless the user approves the wording update.

None of these blocks the architecture.

---

## 11. Final Architecture and Startup Requirements

### 11.1 Final architecture

```
Browser
  React 19 + Vite 8 + React Router 7
        |
        v
  Pages / layouts / components        (unchanged UI)
        |
        v
  AuthContext + useApiResource        (unchanged public API)
        |
        v
  api/*.js adapters                   (same exports, no Axios)
        |
        v
  services/*.js                       (rules, roles, DTO shaping, derived fields)
        |
        v
  repositories/*.js                   (collection CRUD, filters, counts)
        |
        v
  storage/db.js                       (versioned document, mutate/backup/events)
        |
        v
  window.localStorage
     smartlibrary.db
     smartlibrary.db.backup
     smartlibrary.auth
```

### 11.2 Runtime dependencies

**Required:** a modern browser and Node/npm only to run the dev server or build.

**Removed from the final runtime:** Spring Boot, Java, Maven, MySQL, JPA/Hibernate, Spring Security, JWT/JJWT, backend REST APIs, Axios, `VITE_API_BASE_URL`.

**Frontend libraries kept:** React, React DOM, React Router, Vite, Vitest, Testing Library, ESLint. No new runtime dependency is introduced. `axios` is removed.

### 11.3 Startup requirements

1. Node satisfies Vite's engine range (`^20.19.0 || >=22.12.0`).
2. `npm install` is run once in `frontend` (or the existing `node_modules` is reused).
3. From the project root, `npm run dev:all` starts the app through the new minimal root `package.json`.
4. No `.env` file, database, or backend process is needed.
5. On first run the app seeds `smartlibrary.db`; on later runs it reads it.
6. To reset the demo, the user clears `smartlibrary.db` (and optionally `smartlibrary.db.backup`) and reloads; `smartlibrary.auth` is separate.
7. To sign out everywhere, the user clears `smartlibrary.auth`.

### 11.4 Definition of done for the migration

- All 11 sections of this plan are reflected in the implementation.
- The UI, routes, role layouts, forms, tables, labels, styling, pagination, response shapes, business rules, and demo seed are preserved.
- Passwords use PBKDF2-SHA-256 with a unique salt per user and no plaintext.
- Session persists and expires; expected-role login and route guards work.
- The README states that client-side role checks are not server security.
- `npm run dev:all` works from the project root with no backend.
- The backend and database files are untouched; no commits or pushes were made without explicit approval.

### 11.5 Verification against Phase 1

This plan was checked against the Phase 1 findings and the source tree rather than assumed:

- **Runtime and tooling:** confirmed the root has no `package.json`; confirmed frontend React 19.3, Vite 8.3.4, React Router 7.18.4, Axios 1.20.0, Vitest 5.0.4, jsdom 30.1.2; confirmed Node 24.17 satisfies Vite's engines.
- **Routes:** confirmed every route and guard in `frontend/src/routes/AppRoutes.jsx`, including the shared librarian/admin pages and `presetRole` usage.
- **API surface:** confirmed every export in `frontend/src/api/*.js` so the adapters preserve names and arity.
- **Error contract:** confirmed `utils/errors.js` reads `error.response.data.message` and `validationErrors`, hence the compatibility envelope.
- **Seed:** confirmed counts and formulas directly from `DemoDataCatalog.java` and `DemoDataSeeder.java`, including the 9 special copies, 40 loan tuples, 24 reservations, and 13 requests.
- **Rules:** confirmed issue/return, fine assessment and transitions, reservation hold/queue/expiry/cancel/ready/fulfill, request approve/reject, user guards, and dashboard metrics from the service sources.
- **Auth:** confirmed optional `expectedRole`, `400` for unknown role, `403` for mismatch, generic `401`, `MEMBER`-forced registration, and 1-hour token lifetime.
- **Baseline:** Phase 1 reported 18 frontend test files / 78 tests passing, backend 29 suites / 222 tests with 0 failures, and one cosmetic lint warning; no backend change is proposed.

---

**End of Phase 2 plan.** No implementation has been performed. Phase 3 may begin only after explicit approval.
