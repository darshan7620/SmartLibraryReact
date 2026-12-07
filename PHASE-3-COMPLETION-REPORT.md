# Phase 3 — Local Storage Foundation Completion Report

**Date:** 2026-12-05  
**Scope:** versioned browser database, shared helpers, all eight repositories, safe initialization/persistence, schema versioning/recovery, and an exact port of the backend demo seed.  
**Status:** Complete. No commit or push was made. No page/UI, backend, database, or dependency change was made.

---

## 1. What was built

The target architecture is:

```
React → Context → Services → Repositories → Local Storage
```

Phase 3 implements everything below the services layer:

- A single versioned JSON document in Local Storage.
- Validation, migration, backup/recovery, quota handling, and cross-tab notification.
- Eight repositories over the in-memory document/draft.
- Browser equivalents of the backend exceptions.
- Date/time, money, validation, paging, enum, and PBKDF2 utilities.
- A mechanical port of `DemoDataCatalog.java` + `DemoDataSeeder.java`.
- Tests for initialization, seed fidelity, CRUD, references, duplicate IDs, persistence, recovery, and versioning.

Nothing imports the storage layer from the running app yet. Wiring the bootstrap, services, auth/session, API adapters, and pages is Phase 4 work; Phase 3 deliberately leaves the existing UI untouched.

---

## 2. Files created

### Root

| File | Purpose |
|---|---|
| `package.json` | Minimal root scripts delegating to `frontend` (`dev:all`, `build`, `test`, `lint`); no dependencies. |

### `frontend/src/storage/`

| File | Purpose |
|---|---|
| `keys.js` | Storage keys, schema version, collection names, counter names. |
| `db.js` | `readDb`, `writeDb`, `initializeDb`, `mutate`, `resetDb`, `clearDb`, `subscribe`, `isInitialized`. |
| `validate.js` | Whole-document validation: schema version, collections, counters, unique keys, references, enums, versions. |
| `migrations.js` | Ordered `vN → vN+1` migration runner and planning. |
| `seed.js` | Exact port of the demo catalogue and seeder rules. |
| `demoData.js` | Mechanically extracted catalogue data (users, categories, books, special copies, loans, reservations, requests). |
| `seed.test.js` | Seed counts, IDs, relationships, dates, formulas, credentials. |
| `db.test.js` | Init, persistence, no-reseed, rollback, quota, recovery, migrations. |

### `frontend/src/lib/`

| File | Purpose |
|---|---|
| `errors.js` | `LibraryError` and typed browser equivalents of the backend exceptions, plus Axios-compatible error shaping for Phase 4. |
| `clock.js` | Local date-only/date-time formatting, parsing, calendar arithmetic, whole-day differences, comparisons. |
| `money.js` | HALF_UP rounding, fine calculation, stable money sums. |
| `pagination.js` | Spring-compatible sort/filter/page helpers producing `PageResponse`. |
| `validation.js` | Field validator collecting `validationErrors`. |
| `enums.js` | Enum values mirrored from the backend. |
| `password.js` | PBKDF2-SHA-256 hashing/verification with unique salt and stored iteration count. |
| `clock.test.js` | Date/time helper tests. |
| `money.test.js` | Rounding/fine tests. |

### `frontend/src/repositories/`

| File | Purpose |
|---|---|
| `base.js` | Repository factory: list/find/filter/page, ID generation, insert/update/delete, version bumping. |
| `helpers.js` | ID normalization, reference checks, unique-field checks, timestamps. |
| `users.js` | User CRUD, email lookup, role/search filters, delete guards. |
| `categories.js` | Category CRUD, name lookup, delete guard. |
| `books.js` | Book CRUD, ISBN lookup, title/author/ISBN search, category reference, delete guard. |
| `bookCopies.js` | Copy CRUD, copy-code lookup, book/status queries, availability, delete guard. |
| `loans.js` | Loan CRUD, user/copy/status queries, active/overdue queries, delete guard. |
| `fines.js` | Fine CRUD, loan/user/status queries, unpaid sum, rounding. |
| `reservations.js` | Reservation CRUD, user/book/status queries, active/queue-position helpers. |
| `bookRequests.js` | Request CRUD, user/book/status queries, pending lookup. |
| `index.js` | Barrel export for all repositories. |
| `repositories.test.js` | CRUD, unique constraints, references, delete guards, paging, counters. |

### Modified files

None. Existing pages, contexts, API modules, tests, backend sources, and database files were left untouched. The only root-level addition is the new `package.json`.

---

## 3. Storage schema

All data lives in one JSON value:

| Key | Contents |
|---|---|
| `smartlibrary.db` | Versioned data document. |
| `smartlibrary.db.backup` | Last known-good document, written before a migration or recovery. |
| `smartlibrary.auth` | Reserved for Phase 4 session data; not used in Phase 3. |

Document shape:

```jsonc
{
  "schemaVersion": 1,
  "seededAt": "2026-12-05T09:00:00.000Z",
  "counters": {
    "user": 15, "category": 12, "book": 50, "bookCopy": 173,
    "loan": 40, "fine": 10, "reservation": 24, "bookRequest": 13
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

Records are DTO-shaped. Users additionally store `passwordHash`, `passwordSalt`, and `passwordIterations`; no plaintext password is ever stored. Derived response fields (`overdue`, `daysOverdue`, `effectiveStatus`, `loanDueDate`, `loanStatus`) are intentionally not persisted; Phase 4 will derive them at read time. Display names are stored for readability but are not trusted; Phase 4 services must recompute them from IDs.

### Safe initialization and persistence

- `readDb()` returns `null` only when `smartlibrary.db` is absent.
- `initializeDb()` seeds only when absent. It validates the built document, re-reads the primary key after async password hashing, and never overwrites a database created by another tab.
- A module-level in-flight promise prevents duplicate seeding in one tab.
- `mutate(fn)` reads, clones, runs `fn`, validates the draft, and writes once. If `fn` throws or validation fails, nothing is written.
- Writes are atomic from the app's perspective; quota failures surface as `StorageQuotaError` and leave the previous document intact.
- `subscribe()` notifies local writes and other-tab writes through the `storage` event.
- `resetDb()` exists for an explicit future reset action and backs up the previous document first; it is not called on startup.
- `clearDb()` removes both data keys for tests and explicit reset.

### Schema versioning and recovery

- `schemaVersion` is checked on read.
- Older versions are backed up, migrated through ordered steps, validated, and written back.
- A newer version is rejected with `UnsupportedSchemaVersionError` rather than being downgraded.
- A corrupt primary document is restored from `smartlibrary.db.backup` when the backup is valid.
- If both copies are invalid, a controlled `StorageCorruptionError` is thrown and the existing key is left untouched. This follows the Phase 3 instruction to never reseed/overwrite existing data; it differs from the plan's optional "rebuild on unrecoverable corruption" behavior.

---

## 4. Repository implementation

Each repository is a small module over one collection of the in-memory document:

```js
db = readDb()
mutate((draft) => {
  loansRepository.insert(draft, loanData)
  bookCopiesRepository.update(draft, copyId, { status: 'LOANED' })
})
```

- Repositories never touch Local Storage directly; the storage engine owns persistence.
- IDs come from `counters`, matching the backend's 1-based identity columns.
- Explicit IDs are accepted during seeding/migration and update the counter if higher.
- Duplicate IDs and invalid references throw the same typed errors the backend used (`409`/`400`).
- Versions increment on update; inserts start at `0`.
- Delete guards enforce the existing reference rules: users, categories, books, copies, and loans in use cannot be deleted.
- Paging matches Spring: zero-based page, default size 20, stable `id` tie-break, `totalPages = 0` when empty, and an out-of-range page returns an empty page.

---

## 5. Seed verification

The seed was generated from the Java catalogue by a one-off extraction script, then the seeder rules were ported into `storage/seed.js`. Counts and relationships were verified by tests.

### Record counts

| Collection | Count | Notes |
|---|---:|---|
| Users | 15 | 2 librarians, 12 members, 1 admin; all `active`; role IDs/order preserved. |
| Categories | 12 | Catalogue order preserved. |
| Books | 50 | IDs 1–50, generated checksum-valid ISBN-13 values, category IDs resolved by name. |
| Book copies | 173 | `2 + ((bookNumber - 1) % 4)` per book; `COPY-<book>-<copy>` codes. |
| Loans | 40 | 16 stored `ACTIVE` (10 current + 6 overdue) and 24 `RETURNED`. |
| Fines | 10 | 4 `UNPAID`, 4 `PAID`, 2 `WAIVED`; one per late return. |
| Reservations | 24 | 10 stored `WAITING` (3 already expired), 2 `READY_FOR_PICKUP`, 6 `FULFILLED`, 6 `CANCELLED`. |
| Book requests | 13 | 7 `PENDING`, 3 `APPROVED`, 3 `REJECTED`. |

### Verified rules

- Users: correct order, emails, roles, names, phones, and `createdAt`; unique PBKDF2 salt/hash per user; `Demo123!` verifies for every seeded account; no plaintext password in the document.
- Books: ISBN formula `97814%07d` + modulus-10 check digit; category names resolve to the expected IDs.
- Copies: per-book counts total 173; copy codes match `COPY-%03d-%02d`; `acquiredAt = seed time - (60 + bookNumber * 3) days`; the nine special copies have exactly `RESERVED`/`MAINTENANCE`/`LOST` as catalogued; active seed loans set their copies to `LOANED`.
- Loans: due date is issue + 14 days; current loans are not yet due; overdue loans are past due; returned loans carry a return date; no copy receives two loans; no special copy receives a loan.
- Fines: exist only for late returns; amount is `whole overdue days × 0.50` rounded to two decimals; `assessedAt` is the return date at 10:00; `PAID` fines have `paidAt` three days later; no `waivedAt` field is invented.
- Reservations: processed by book in first-appearance order, exactly like the Java `LinkedHashMap`; queue positions restart at 1 per book and increment through terminal rows; the three `WAITING_EXPIRED` rows store `WAITING` with a past `expiresAt`, so Phase 4 can derive `EXPIRED`.
- Requests: requested dates use the `2 + index` day offset; decisions add six hours; the decider is user 1 (Olivia Bennett); approved requests link to the matching user+book loan; rejected requests carry the exact catalogue notes.
- IDs: reservation and request IDs match the seeder's actual insert order, including the grouped reservation order.

---

## 6. Test results

Command run in `frontend`:

```text
npm run test
```

Actual result:

```text
Test Files  23 passed (23)
Tests       144 passed (144)
Duration    11.09s
```

Phase 1 baseline was 18 files / 78 tests. Phase 3 adds 5 test files and 66 tests:

| Area | Tests |
|---|---:|
| Seed fidelity | 10 |
| Storage engine | 16 |
| Repositories | 32 |
| Clock helpers | 5 |
| Money helpers | 3 |

All existing tests still pass.

---

## 7. Build result

Command run in `frontend`:

```text
npm run build
```

Actual result:

```text
✓ 142 modules transformed.
dist/index.html                   0.53 kB │ gzip:  0.32 kB
dist/assets/index-BeAcKeRq.css   17.88 kB │ gzip:  4.24 kB
dist/assets/index-C_HZk8go.js   403.34 kB │ gzip: 120.28 kB
✓ built in 407ms
```

The root delegation was also verified:

```text
npm run build   (from D:\SmartLibrary)
→ npm --prefix frontend run build
→ success
```

---

## 8. Lint result

Command run in `frontend`:

```text
npm run lint
```

Actual result: one pre-existing error and two warnings, all outside Phase 3 files:

```text
src/auth/AuthContext.jsx
  93:17  warning  react-refresh/only-export-components

src/pages/PortalLoginPage.jsx
  15:14  warning  react-refresh/only-export-components
  74:13  error    'result' is assigned a value but never used
```

All Phase 3 storage, repository, lib, and test files lint clean. `PortalLoginPage.jsx` was not modified because Phase 3 must not change pages/UI; the error is left for the Phase 4 page work.

---

## 9. Limitations and deferred work

1. **Not wired into the app yet.** No page/context imports `storage` or `repositories`. The database is initialized and tested in isolation; Phase 4 will call `initializeDb()` during bootstrap and adapt the API/service layers.
2. **Services, auth, and session are not implemented.** `storage/session.js`, login/logout, ownership checks, and business transitions are Phase 4.
3. **Derived fields are not persisted.** `overdue`, `daysOverdue`, `effectiveStatus`, `loanDueDate`, and `loanStatus` must be computed by Phase 4 DTO shaping.
4. **Stored display names can become stale.** They are written for seed readability; Phase 4 must resolve names from IDs when reading.
5. **No automatic reseed on unrecoverable corruption.** Existing data is preserved and a controlled error is surfaced, per the Phase 3 instruction not to overwrite data. `resetDb()` is available for a future explicit reset action.
6. **No UI reset button.** The current UI does not expose one, so none was added.
7. **Seed cost.** The default PBKDF2 iteration count is 600,000 per user, so first-load seeding is asynchronous and may take a moment. Tests use a low iteration count for speed; production code uses the strong default.
8. **Local time semantics.** Date-times are stored as local ISO strings without a zone, matching the backend's `LocalDateTime` columns. There is no time-zone conversion.
9. **Cross-tab notifications are available but unconsumed.** The storage-event listener is implemented; Phase 4 pages/services can subscribe when wiring data loading.
10. **Backend untouched.** No backend Java, configuration, or database file was modified. No dependency was added.

---

## 10. Acceptance summary

| Requirement | Result |
|---|---|
| Versioned Local Storage database | Done (`smartlibrary.db`, `schemaVersion: 1`). |
| All 8 repositories | Done. |
| Basic CRUD, ID generation, validation | Done and tested. |
| Relationship integrity | Done and tested (references + delete guards). |
| Safe init/persistence | Done and tested (seed-once, atomic mutate, quota handling). |
| Schema versioning and basic recovery | Done and tested (backup restore, migration runner, newer-version rejection). |
| Exact demo dataset | Done: 15 / 12 / 50 / 173 / 40 / 10 / 24 / 13 with preserved IDs and relationships. |
| Seed only when absent | Done and tested; existing records survive re-initialization and simulated refresh. |
| No page/UI or auth changes | Done. |
| No dependencies added | Done. |
| Backend/database untouched | Confirmed. |
| Existing tests + build | 144/144 tests pass; production build succeeds. |
| No commit/push | Done. |

Phase 3 is complete. Phase 4 has not been started.
