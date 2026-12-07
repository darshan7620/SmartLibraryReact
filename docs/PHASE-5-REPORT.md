# Phase 5 — Borrowing Workflows: Implementation and Verification Report

## 1. Phase Summary

Phase 5 adds the core circulation workflows to the Smart Library backend:

- **Loan issue and return** by librarians, with copy availability updated atomically.
- **Dynamic overdue detection** — no scheduler or materialised status is required.
- **Fine assessment** on late returns using a single, validated policy.
- **Reservations** for members with a first-come, first-served queue position and a
  dynamically derived expiry.
- **Librarian fine management** (`pay`/`waive`) and reservation queue management
  (`ready`/`fulfill`).
- **Authorization and ownership rules** so members only ever see their own loans,
  fines, and reservations (a non-owner receives `404`, not `403`).
- **Transaction and concurrency guarantees** via pessimistic row locks so concurrent
  requests cannot create double loans, double returns, duplicate queue positions, or
  double fine transitions.

All work was confined to the existing project. No existing functionality was removed
or weakened, no React pages were added, and no payment/email/notification integrations
were introduced.

## 2. Implementation Details

### Configuration and policy

- `LibraryProperties` binds `library.*` into three validated nested records:
  `loan.defaultDurationDays` (1–365), `fine.dailyRate` (BigDecimal, ≥ 0.00), and
  `reservation.holdDurationHours` (1–720). Invalid values fail application startup.
- `LibraryConfig` enables the properties and exposes a single `Clock` bean
  (`libraryClock`) so time-dependent behaviour is centralised and test-overridable.
- `FinePolicy` is the **single source** of overdue/fine logic:
  - `isOverdue(dueDate, referenceDate)` — true only when the reference date is
    strictly after the due date (due today is not overdue).
  - `overdueDays(...)` — whole calendar days via `ChronoUnit.DAYS`, floored at 0.
  - `calculateFine(days)` — `dailyRate × days`, `setScale(2, HALF_UP)`, never
    negative, returning `0.00` for zero days.

### Repositories and locking

- Added pageable finders and status/user filters to `LoanRepository`,
  `ReservationRepository`, and `FineRepository`.
- Added a database-level overdue query
  (`findByStatusAndDueDateBefore`, `findByUserIdAndStatusAndDueDateBefore`) so
  overdue loans are discovered without loading every loan into memory.
- Added pessimistic write locks (`@Lock(PESSIMISTIC_WRITE)` + `…findByIdForUpdate`)
  on `BookCopy`, `Loan`, `Fine`, `Reservation`, and `Book`.
- Added `existsByBookCopyIdAndStatus` on `LoanRepository` and `countActive` /
  `maxQueuePosition` queries on `ReservationRepository`.
- Added index `idx_loans_status_due` on `loans(status, due_date)` to support the
  overdue query.

### Services

- `LoanService.issue` — validates an active user, locks the copy, rejects a
  non-available copy and a copy with an existing active loan, applies the default or
  explicit due date (must be after the issue date), marks the copy `LOANED`, and
  creates an `ACTIVE` loan in one transaction.
- `LoanService.returnLoan` — locks the loan, rejects a second return, records the
  return, assesses a fine when late, and releases the copy to `AVAILABLE` atomically.
- `LoanService` also exposes ownership-scoped reads plus librarian listing and the
  dynamic overdue listing.
- `FineService` — ownership-scoped reads and `pay`/`waive` transitions that require an
  `UNPAID` starting state; amounts are never modified.
- `ReservationService` — creates reservations with `queuePosition = max+1` under a
  book lock, rejects duplicate active reservations, supports owner cancel and
  librarian `ready`/`fulfill`, and reports `effectiveStatus` (`EXPIRED`) on read.

### DTOs and mappers

- Added `LoanIssueRequest`, `LoanResponse`, `LoanReturnResponse`, `FineResponse`,
  `ReservationRequest`, and `ReservationResponse`. System-managed fields are never
  accepted from clients; the reserving member is always taken from the principal.
- Added `LoanMapper` (derives `overdue`/`daysOverdue`), `FineMapper`, and
  `ReservationMapper` (derives `effectiveStatus`). Controllers never expose entities.

### Controllers and security

- Added `LoanController`, `FineController`, and `ReservationController` under
  `/api/v1`.
- Extended `SecurityConfig` with explicit, method-aware matchers inserted **before**
  `anyRequest().authenticated()` so ownership-scoped reads are authenticated while
  issue/return, fine pay/waive, reservation `ready`/`fulfill`, and librarian listings
  require `LIBRARIAN`.

### Error handling

- Added `InvalidStateTransitionException` (`409`).
- Added handlers mapping `InvalidStateTransitionException`,
  `OptimisticLockingFailureException`, and `PessimisticLockingFailureException` to
  `409` with safe, retry-oriented messages.
- Missing referenced entities in a request body use `InvalidReferenceException`
  (`400`); missing path resources use `ResourceNotFoundException` (`404`); duplicate
  active loan/reservation use `DuplicateResourceException` (`409`).

## 3. Files Created / Modified / Deleted

### Created (main)

- `backend/src/main/java/com/smartlibrary/config/LibraryProperties.java`
- `backend/src/main/java/com/smartlibrary/config/LibraryConfig.java`
- `backend/src/main/java/com/smartlibrary/exception/InvalidStateTransitionException.java`
- `backend/src/main/java/com/smartlibrary/dto/loan/LoanIssueRequest.java`
- `backend/src/main/java/com/smartlibrary/dto/loan/LoanResponse.java`
- `backend/src/main/java/com/smartlibrary/dto/loan/LoanReturnResponse.java`
- `backend/src/main/java/com/smartlibrary/dto/fine/FineResponse.java`
- `backend/src/main/java/com/smartlibrary/dto/reservation/ReservationRequest.java`
- `backend/src/main/java/com/smartlibrary/dto/reservation/ReservationResponse.java`
- `backend/src/main/java/com/smartlibrary/mapper/LoanMapper.java`
- `backend/src/main/java/com/smartlibrary/mapper/FineMapper.java`
- `backend/src/main/java/com/smartlibrary/mapper/ReservationMapper.java`
- `backend/src/main/java/com/smartlibrary/service/FinePolicy.java`
- `backend/src/main/java/com/smartlibrary/service/LoanService.java`
- `backend/src/main/java/com/smartlibrary/service/FineService.java`
- `backend/src/main/java/com/smartlibrary/service/ReservationService.java`
- `backend/src/main/java/com/smartlibrary/controller/LoanController.java`
- `backend/src/main/java/com/smartlibrary/controller/FineController.java`
- `backend/src/main/java/com/smartlibrary/controller/ReservationController.java`

### Created (test)

- `backend/src/test/java/com/smartlibrary/controller/LoanApiTest.java` (13 tests)
- `backend/src/test/java/com/smartlibrary/controller/LoanReturnApiTest.java` (5 tests)
- `backend/src/test/java/com/smartlibrary/controller/OverdueLoanApiTest.java` (3 tests)
- `backend/src/test/java/com/smartlibrary/controller/FineApiTest.java` (7 tests)
- `backend/src/test/java/com/smartlibrary/controller/ReservationApiTest.java` (13 tests)
- `backend/src/test/java/com/smartlibrary/service/LoanConcurrencyTest.java` (2 tests)
- `backend/src/test/java/com/smartlibrary/service/FinePolicyTest.java` (4 tests)

### Modified

- `backend/src/main/java/com/smartlibrary/entity/Loan.java` (added index)
- `backend/src/main/java/com/smartlibrary/repository/LoanRepository.java`
- `backend/src/main/java/com/smartlibrary/repository/BookCopyRepository.java`
- `backend/src/main/java/com/smartlibrary/repository/ReservationRepository.java`
- `backend/src/main/java/com/smartlibrary/repository/FineRepository.java`
- `backend/src/main/java/com/smartlibrary/repository/BookRepository.java`
- `backend/src/main/java/com/smartlibrary/exception/GlobalExceptionHandler.java`
- `backend/src/main/java/com/smartlibrary/security/SecurityConfig.java`
- `backend/src/main/resources/application.properties`
- `backend/src/test/resources/application.properties`
- `backend/src/test/java/com/smartlibrary/support/ApiIntegrationTestSupport.java`
- `README.md`

### Deleted

- `backend/src/main/java/com/smartlibrary/config/.gitkeep` (replaced by real config classes)

## 4. Dependencies and Configuration

No new dependencies were added; Phase 5 uses the Spring Data JPA, Validation, and
Security libraries already present.

New `application.properties` entries (main uses env overrides; test uses fixed values):

| Property                                  | Main default              | Test |
| ----------------------------------------- | ------------------------- | ---- |
| `library.loan.default-duration-days`      | `${LOAN_DURATION_DAYS:14}` | 14   |
| `library.fine.daily-rate`                 | `${FINE_DAILY_RATE:0.50}`  | 0.50 |
| `library.reservation.hold-duration-hours` | `${RESERVATION_HOLD_HOURS:48}` | 48 |

## 5. Exact Verification Commands and Results

Backend (from the repository root):

```powershell
mvn -f "D:\SmartLibrary\backend\pom.xml" clean verify
```

Result: **BUILD SUCCESS**, `Tests run: 168, Failures: 0, Errors: 0, Skipped: 0`,
total time **18.887 s**, executable jar built at
`backend/target/smart-library-backend-0.1.0.jar`.

Per-class results:

| Test class | Tests |
| ---------- | ----: |
| `AuthApiTest` | 17 |
| `AuthorizationApiTest` | 16 |
| `BookApiTest` | 14 |
| `BookCopyApiTest` | 11 |
| `CategoryApiTest` | 9 |
| `CorsApiTest` | 4 |
| `ErrorHandlingApiTest` | 8 |
| `FineApiTest` | 7 |
| `HealthControllerTest` | 1 |
| `HealthEndpointHttpTest` | 1 |
| `LoanApiTest` | 13 |
| `LoanReturnApiTest` | 5 |
| `OverdueLoanApiTest` | 3 |
| `ReservationApiTest` | 13 |
| `UserApiTest` | 10 |
| `DtoValidationTest` | 11 |
| `EntityConstraintsTest` | 9 |
| `EntityPersistenceTest` | 8 |
| `RepositoryDiscoveryTest` | 1 |
| `FinePolicyTest` | 4 |
| `LoanConcurrencyTest` | 2 |
| `SmartLibraryApplicationTests` | 1 |
| **Total** | **168** |

Frontend (unchanged, must remain buildable):

```powershell
npm run build
```

Run in `D:\SmartLibrary\frontend`. Result: exit 0, **36 modules transformed**,
`built in 267ms`, `dist/index.html 0.53 kB`, `dist/assets/index-*.css 6.73 kB`,
`dist/assets/index-*.js 268.99 kB`.

## 6. API Endpoints and Example Payloads

### Loans

| Method | Path | Access |
| ------ | ---- | ------ |
| `POST` | `/api/v1/loans` | librarian |
| `POST` | `/api/v1/loans/{id}/return` | librarian |
| `GET` | `/api/v1/loans/mine` | authenticated |
| `GET` | `/api/v1/loans/overdue` | librarian |
| `GET` | `/api/v1/loans` (`status`, `userId`) | librarian |
| `GET` | `/api/v1/loans/{id}` | authenticated (own; librarian any) |

Issue request / response:

```json
{ "userId": 2, "bookCopyId": 7, "dueDate": "2026-11-09" }
```

```json
{
  "id": 1, "userId": 2, "userFullName": "Jane Doe",
  "bookCopyId": 7, "copyCode": "COPY-7", "bookId": 3, "bookTitle": "Effective Java",
  "issueDate": "2026-10-26", "dueDate": "2026-11-09", "returnDate": null,
  "status": "ACTIVE", "overdue": false, "daysOverdue": 0,
  "createdAt": "2026-10-26T10:15:30.123", "version": 0
}
```

Return response:

```json
{
  "loan": { "id": 1, "status": "RETURNED", "returnDate": "2026-10-29", "...": "..." },
  "fine": { "id": 1, "loanId": 1, "userId": 2, "amount": 1.50, "status": "UNPAID",
            "assessedAt": "2026-10-29T09:00:00", "paidAt": null, "version": 0 }
}
```

`fine` is `null` when the return is on time.

### Fines

| Method | Path | Access |
| ------ | ---- | ------ |
| `GET` | `/api/v1/fines` (`status`) | librarian |
| `GET` | `/api/v1/fines/mine` | authenticated |
| `GET` | `/api/v1/fines/{id}` | authenticated (own; librarian any) |
| `POST` | `/api/v1/fines/{id}/pay` | librarian |
| `POST` | `/api/v1/fines/{id}/waive` | librarian |

### Reservations

| Method | Path | Access |
| ------ | ---- | ------ |
| `POST` | `/api/v1/reservations` | authenticated |
| `GET` | `/api/v1/reservations/mine` | authenticated |
| `GET` | `/api/v1/reservations` (`status`) | librarian |
| `GET` | `/api/v1/reservations/{id}` | authenticated (own; librarian any) |
| `POST` | `/api/v1/reservations/{id}/cancel` | authenticated |
| `POST` | `/api/v1/reservations/{id}/ready` | librarian |
| `POST` | `/api/v1/reservations/{id}/fulfill` | librarian |

Create request / response:

```json
{ "bookId": 3 }
```

```json
{
  "id": 1, "userId": 2, "userFullName": "Jane Doe",
  "bookId": 3, "bookTitle": "Effective Java",
  "reservationDate": "2026-10-26T10:20:00", "status": "WAITING", "effectiveStatus": "WAITING",
  "queuePosition": 1, "expiresAt": "2026-10-28T10:20:00", "version": 0
}
```

## 7. Loan and Reservation State Transitions

Loan (`LoanStatus`): `ACTIVE → RETURNED` on return. `OVERDUE` exists as a status, but
the system derives overdue dynamically and does not require a stored transition.

Reservation (`ReservationStatus`):

| From | To | Trigger |
| ---- | -- | ------- |
| `WAITING` | `READY_FOR_PICKUP` | librarian `POST /{id}/ready` (resets expiry) |
| `WAITING` / `READY_FOR_PICKUP` | `CANCELLED` | owner (or librarian) `POST /{id}/cancel` |
| `WAITING` / `READY_FOR_PICKUP` | `FULFILLED` | librarian `POST /{id}/fulfill` |
| `WAITING` / `READY_FOR_PICKUP` | `EXPIRED` | derived on read once `expiresAt` has elapsed |

`FULFILLED`, `CANCELLED`, and `EXPIRED` are terminal. Fine (`FineStatus`):
`UNPAID → PAID` or `UNPAID → WAIVED`; both terminal. Invalid transitions return `409`.

## 8. Overdue and Fine Calculation Policy

- Overdue is **derived**, not scheduled: an unreturned loan is overdue when its due
  date is **strictly before** the reference date. Due today is not overdue.
- `LoanResponse.overdue` and `LoanResponse.daysOverdue` expose this without relying on
  a stale stored value; `GET /loans/overdue` uses an indexed database query.
- On return, `fine = overdueDays × FINE_DAILY_RATE`, whole calendar days only, never
  negative, `BigDecimal` scale 2 (`HALF_UP`). On-time returns create no fine.
- An existing `UNPAID` fine is refreshed idempotently on a repeated late return; a
  `PAID`/`WAIVED` fine is never overwritten.

## 9. Transaction and Concurrency Guarantees

- `issue` and `returnLoan` are `@Transactional` and update the loan and copy together.
- `BookCopy` rows are locked for update during issue; two concurrent issues of the same
  copy yield exactly one loan (verified by `LoanConcurrencyTest`).
- `Loan` rows are locked for update on return, preventing double returns.
- `Book` rows are locked during reservation creation; concurrent reservations receive
  distinct queue positions (verified by `LoanConcurrencyTest`).
- `Fine` and `Reservation` rows are locked for their state transitions.
- `OptimisticLockingFailureException` and `PessimisticLockingFailureException` map to
  `409` with a safe retry message. All concurrency tests use a `CyclicBarrier` and two
  threads with no sleeps, so results are deterministic.

## 10. Authorization and Ownership Rules

- Anonymous callers receive `401`; authenticated members calling librarian-only
  endpoints receive `403`.
- Issue/return, fine pay/waive, reservation `ready`/`fulfill`, and librarian listings
  are librarian-only.
- Members may create and cancel their own reservations and read their own loans,
  fines, and reservations. Requesting another member's record returns **`404`** so the
  API does not disclose the record's existence.
- The reserving member is always the authenticated principal; the request body cannot
  set it. System-managed fields (status, return date, version) are never accepted from
  clients.

## 11. Outstanding Issues

- Overdue is not persisted by a scheduler; consumers must use the derived
  `overdue`/`daysOverdue`/`/loans/overdue` values. This is intentional and documented.
- Reserving a book is allowed even when copies are available; the queue is strictly
  first-come, first-served and fulfilment is manual (`/fulfill`). No automatic
  fulfilment occurs on return.
- No real payment processing or notifications are implemented; `pay`/`waive` are
  bookkeeping transitions.
- Hibernate `ddl-auto` remains `update` for local development; production migrations
  are still deferred. Pessimistic locks were exercised against H2 (tests); MySQL
  behaviour is not covered by an automated suite.

## 12. Acceptance Criteria Checklist

- [x] Librarians can issue an available copy to an active member (201, copy `LOANED`).
- [x] Default due date uses configured duration; explicit due date validated.
- [x] Issuing an unavailable copy, inactive user, or already-loaned copy is rejected.
- [x] Librarians can return a loan (200); copy returns to `AVAILABLE`.
- [x] Overdue loans are detected dynamically and listed via `/loans/overdue`.
- [x] Late returns create a fine; on-time returns do not; amounts follow policy.
- [x] Fines can be paid or waived; invalid transitions return `409`.
- [x] Members can create/cancel reservations with unique queue positions.
- [x] Duplicate active reservations are rejected; expiry is derived.
- [x] Ownership rules hide other members' records as `404`.
- [x] Librarian-only endpoints return `403` for members and `401` for anonymous users.
- [x] Concurrent issue/return/reservation operations remain consistent.
- [x] Configuration values are validated at startup.
- [x] No existing tests were deleted or weakened; full suite passes.
- [x] Frontend still builds; no React pages were added out of scope.
- [x] README and this report document the new behaviour.

## 13. Final Assessment

Phase 5 is **complete and verified**. The full backend test suite of **168 tests**
passes with zero failures and the frontend still builds. Borrowing, overdue
detection, fines, and reservations are implemented with explicit state transitions,
single-source policy, validated configuration, and deterministic concurrency
guarantees. The work stayed within the existing project, preserved all prior
functionality, and introduced no out-of-scope features.

**Next phase (awaiting explicit approval):** frontend authentication and borrowing
pages (login/register wiring, token storage, protected CRUD and borrowing flows), or
database migrations (Flyway/Liquibase) to replace `ddl-auto`.
