# Phase 3 — Services and CRUD REST APIs

## 1. Phase Summary

Phase 3 adds a service layer, Data Transfer Objects (DTOs), mappers, CRUD REST
endpoints, and centralized error handling on top of the Phase 2 domain model.
Books, categories, book copies, and users can now be created, read, updated,
deleted, listed with pagination/sorting, and (for books) searched.

Key properties of the implementation:

- Controllers never expose JPA entities; every response is a DTO.
- DTO-to-entity mapping happens inside transactions (`open-in-view` is disabled).
- All failures return a single consistent JSON error shape via `@RestControllerAdvice`.
- A user's password is accepted at creation but is never returned by any endpoint.
- Book-copy `acquiredAt` is set server-side at creation.

Phase 3 does **not** include authentication, authorization, password hashing,
loan/return/reservation/fine workflows, or frontend CRUD pages.

## 2. Implementation Details

### 2.1 Layers

| Layer | Package | Responsibility |
| ----- | ------- | -------------- |
| Controller | `com.smartlibrary.controller` | HTTP mapping, `@Valid` request binding, status codes and `Location` headers |
| Service | `com.smartlibrary.service` | Business rules, uniqueness checks, reference resolution, transactional boundaries, DTO mapping |
| Mapper | `com.smartlibrary.mapper` | Static conversion between entities and DTOs (no Spring beans) |
| DTO | `com.smartlibrary.dto.*` | Request/response contracts and the shared error/paging envelopes |
| Exception | `com.smartlibrary.exception` | Domain exceptions plus the global `@RestControllerAdvice` |

### 2.2 Services

- **`CategoryService`** — create/get/list/update/delete. Rejects duplicate names
  (`DuplicateResourceException`); on update, ignores the entity being edited when
  checking name uniqueness; refuses deletion when books reference the category
  (`ResourceInUseException`, via `BookRepository.existsByCategoryId`).
- **`BookService`** — create/get/update/delete plus search. Rejects duplicate ISBNs;
  resolves an optional `categoryId` to a real `Category`
  (`InvalidReferenceException` if missing); refuses deletion when book copies or
  reservations reference the book. Search uses a single JPQL query with nullable
  `title`/`author`/`isbn` parameters.
- **`BookCopyService`** — create/get/list/update/delete. Rejects duplicate copy
  codes; resolves a required `bookId` (`InvalidReferenceException` if missing);
  sets `acquiredAt` at creation; refuses deletion when loans reference the copy.
  Listing filters by optional `bookId` and/or `status`.
- **`UserService`** — administrative create/get/list/update/delete. Rejects
  duplicate emails; update never changes the password; refuses deletion when loans
  or reservations reference the user.

All write methods are `@Transactional`; read methods are `@Transactional(readOnly = true)`.

### 2.3 DTOs

- Requests: `CategoryRequest`, `BookRequest`, `BookCopyRequest`, `UserCreateRequest`,
  `UserUpdateRequest`.
- Responses: `CategoryResponse`, `BookResponse`, `BookCopyResponse`, `UserResponse`.
- Shared: `PageResponse<T>` (wraps a Spring `Page` as `content/page/size/totalElements/totalPages/first/last`)
  and `ApiError` + `ValidationErrorItem` (the error envelope).
- Request DTOs are Java `record`s annotated with Bean Validation constraints
  (`@NotBlank`, `@NotNull`, `@Size`, `@Email`, `@Min`/`@Max`, `@PastOrPresent`, etc.).
  `UserCreateRequest` requires `password`; `UserUpdateRequest` intentionally omits it.
- Response DTOs never include a password.

### 2.4 Controllers and HTTP semantics

- `POST` returns `201 Created` with a `Location` header pointing at the new resource.
- `GET` (single) returns `200 OK`; `GET` (collection) returns a paged `PageResponse`.
- `PUT` returns `200 OK`.
- `DELETE` returns `204 No Content`.
- Collections default to `size = 20` and `sort = "id"` via `@PageableDefault`.

### 2.5 Centralized error handling (`GlobalExceptionHandler`)

| Exception | Status | Message |
| --------- | ------ | ------- |
| `ResourceNotFoundException` | `404` | exception message |
| `NoResourceFoundException` | `404` | "Resource not found" (unknown route) |
| `DuplicateResourceException` | `409` | exception message |
| `ResourceInUseException` | `409` | exception message |
| `InvalidReferenceException` | `400` | exception message |
| `MethodArgumentNotValidException` | `400` | "Validation failed" + field errors |
| `ConstraintViolationException` | `400` | "Validation failed" + violations |
| `HttpMessageNotReadableException` | `400` | malformed JSON / invalid value |
| `MethodArgumentTypeMismatchException` | `400` | invalid parameter value |
| `HttpRequestMethodNotSupportedException` | `405` | method not supported |
| `HttpMediaTypeNotSupportedException` | `415` | content type not supported |
| `Exception` (fallback) | `500` | generic message; full detail logged server-side only |

Client responses never contain stack traces, SQL, or internal state.

## 3. Files Created / Modified / Deleted

### Created — main

- `dto/common/PageResponse.java`
- `dto/error/ApiError.java`, `dto/error/ValidationErrorItem.java`
- `dto/category/CategoryRequest.java`, `dto/category/CategoryResponse.java`
- `dto/book/BookRequest.java`, `dto/book/BookResponse.java`
- `dto/bookcopy/BookCopyRequest.java`, `dto/bookcopy/BookCopyResponse.java`
- `dto/user/UserCreateRequest.java`, `dto/user/UserUpdateRequest.java`, `dto/user/UserResponse.java`
- `mapper/CategoryMapper.java`, `mapper/BookMapper.java`, `mapper/BookCopyMapper.java`, `mapper/UserMapper.java`
- `exception/ResourceNotFoundException.java`, `exception/DuplicateResourceException.java`,
  `exception/ResourceInUseException.java`, `exception/InvalidReferenceException.java`,
  `exception/GlobalExceptionHandler.java`
- `service/CategoryService.java`, `service/BookService.java`, `service/BookCopyService.java`, `service/UserService.java`
- `controller/CategoryController.java`, `controller/BookController.java`,
  `controller/BookCopyController.java`, `controller/UserController.java`

### Created — test

- `support/ApiIntegrationTestSupport.java`
- `controller/CategoryApiTest.java`, `controller/BookApiTest.java`,
  `controller/BookCopyApiTest.java`, `controller/UserApiTest.java`,
  `controller/ErrorHandlingApiTest.java`
- `dto/DtoValidationTest.java`

### Modified — main

- `repository/BookRepository.java` — added `existsByCategoryId` and the nullable-parameter
  JPQL `search(title, author, isbn, Pageable)` query.
- `repository/BookCopyRepository.java` — added `existsByBookId` and `Page`-returning
  `findByBookId`, `findByStatus`, `findByBookIdAndStatus`.
- `repository/LoanRepository.java` — added `existsByUserId`, `existsByBookCopyId`.
- `repository/ReservationRepository.java` — added `existsByUserId`, `existsByBookId`.

### Deleted

- `exception/.gitkeep`, `mapper/.gitkeep`, `service/.gitkeep` (packages now contain real classes).
- Only these placeholder files were removed; **no tests were deleted.**

### Documentation

- `README.md` — Phase 3 status, REST API section, error format, security note.
- `docs/PHASE-3-REPORT.md` — this report.

## 4. Dependencies and Configuration

- **No new runtime dependencies** were added. Phase 3 relies on
  `spring-boot-starter-webmvc`, `spring-boot-starter-data-jpa`,
  `spring-boot-starter-validation` (used by the new DTOs), and Lombok.
- Spring Boot **4.1.1** uses Jackson **3** (`tools.jackson.core:jackson-databind`).
  DTO tests therefore use raw JSON text blocks instead of a Jackson-2 `ObjectMapper`.
- Database configuration is unchanged: MySQL for the running app, H2 (MySQL
  compatibility mode) for tests.
- `spring.jpa.open-in-view=false` means entities are not lazily loaded after the
  service transaction ends; all mapping to DTOs occurs inside transactions.

## 5. Exact Verification Commands and Results

### Backend

```
mvn -f "D:\SmartLibrary\backend\pom.xml" clean verify
```

Result: **BUILD SUCCESS** (exit code 0), total time **17.908 s**,
`target/smart-library-backend-0.1.0.jar` built.

**Tests run: 84, Failures: 0, Errors: 0, Skipped: 0.**

| Test class | Tests |
| ---------- | ----- |
| `controller.BookApiTest` | 14 |
| `controller.BookCopyApiTest` | 11 |
| `controller.CategoryApiTest` | 9 |
| `controller.ErrorHandlingApiTest` | 8 |
| `controller.UserApiTest` | 10 |
| `dto.DtoValidationTest` | 11 |
| `controller.HealthControllerTest` | 1 |
| `controller.HealthEndpointHttpTest` | 1 |
| `repository.EntityConstraintsTest` | 9 |
| `repository.EntityPersistenceTest` | 8 |
| `repository.RepositoryDiscoveryTest` | 1 |
| `SmartLibraryApplicationTests` | 1 |

(Phase 1 = 3, Phase 2 = 18, Phase 3 = 63.)

### Frontend

```
npm run build   (in D:\SmartLibrary\frontend)
```

Result: **exit 0**, Vite 8.3.4, `36 modules transformed`, built in **268 ms**:
`dist/index.html` 0.53 kB, `dist/assets/index-Doenee02.css` 6.73 kB,
`dist/assets/index-Dbhru8B1.js` 268.99 kB.

Note: these commands were actually executed and produced the results above. The
application was not booted against a live MySQL server (no credentials available
in this environment); runtime behavior is covered by the H2-backed integration
tests, including a real HTTP request test.

## 6. API Endpoints and Example Payloads

Base path: `/api/v1`.

| Method | Path | Description |
| ------ | ---- | ----------- |
| POST | `/categories` | Create category |
| GET | `/categories` | List categories (paged) |
| GET | `/categories/{id}` | Get category |
| PUT | `/categories/{id}` | Update category |
| DELETE | `/categories/{id}` | Delete category |
| POST | `/books` | Create book |
| GET | `/books` | List/search books (paged; `title`, `author`, `isbn`) |
| GET | `/books/{id}` | Get book |
| PUT | `/books/{id}` | Update book |
| DELETE | `/books/{id}` | Delete book |
| POST | `/book-copies` | Create book copy |
| GET | `/book-copies` | List book copies (paged; `bookId`, `status`) |
| GET | `/book-copies/{id}` | Get book copy |
| PUT | `/book-copies/{id}` | Update book copy |
| DELETE | `/book-copies/{id}` | Delete book copy |
| POST | `/users` | Create user |
| GET | `/users` | List users (paged) |
| GET | `/users/{id}` | Get user |
| PUT | `/users/{id}` | Update user (password unchanged) |
| DELETE | `/users/{id}` | Delete user |
| GET | `/health` | Health check (Phase 1) |

Paginated response shape:

```json
{
  "content": [ ],
  "page": 0,
  "size": 20,
  "totalElements": 42,
  "totalPages": 3,
  "first": true,
  "last": false
}
```

Create a category:

```
POST /api/v1/categories
{ "name": "Programming", "description": "Software engineering" }
```

Create a book (`categoryId` optional):

```
POST /api/v1/books
{
  "isbn": "978-0134685991",
  "title": "Effective Java",
  "author": "Joshua Bloch",
  "publisher": "Addison-Wesley",
  "publicationYear": 2018,
  "description": "Best practices for the Java platform.",
  "categoryId": 1
}
```

Create a book copy:

```
POST /api/v1/book-copies
{ "copyCode": "CP-0001", "bookId": 1, "status": "AVAILABLE" }
```

Create a user (password required, never returned):

```
POST /api/v1/users
{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "change-me",
  "phoneNumber": "555-0101",
  "role": "MEMBER",
  "active": true
}
```

Error envelope (example validation failure, `400`):

```json
{
  "timestamp": "2026-10-12T10:15:30.123Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/v1/categories",
  "validationErrors": [ { "field": "name", "message": "must not be blank" } ]
}
```

## 7. Database and Transaction Behavior

- Services own transaction boundaries; `open-in-view` is disabled, so lazy
  associations are resolved while the transaction is open and mapping to DTOs
  happens before it closes.
- Write operations flush on transaction commit; failures roll the transaction back
  and are translated to a 4xx response by the global handler.
- Deletes are guarded by existence checks rather than relying on raw FK errors,
  producing a friendly `409` instead of a database exception.
- Concurrency safety continues to rely on `@Version` optimistic locking on entities.

## 8. Security Limitations

- **No authentication or authorization.** Every endpoint is open.
- `/api/v1/users` is a temporary administrative CRUD surface and must not be
  exposed publicly.
- **Passwords are stored without hashing** in this phase. They are required at
  creation, ignored on update, and never returned. Hashing must be added with the
  real authentication work.
- No rate limiting, CORS policy hardening, or input sanitization beyond Bean
  Validation.

## 9. Outstanding Issues

- Not booted against a live MySQL server in this environment (no credentials);
  verified against H2 via integration and HTTP tests.
- `ddl-auto=update` remains for local development; migrations (Flyway/Liquibase)
  are still pending.
- No pagination link headers (HAL/`Link`) — pagination metadata is in the body only.
- Loan/reservation/fine resources have no endpoints yet (deferred to a later phase).

## 10. Acceptance Criteria Checklist

- [x] Service layer added for categories, books, book copies, and users.
- [x] DTOs used for all requests and responses; no entities exposed.
- [x] Mappers isolate entity/DTO conversion.
- [x] CRUD REST endpoints implemented under `/api/v1`.
- [x] Bean Validation enforced on request bodies with a structured error response.
- [x] Centralized exception handling with consistent JSON errors and correct status codes.
- [x] Pagination, sorting, and book search supported.
- [x] Delete operations guarded against referenced records (`409`).
- [x] Duplicate values (ISBN, email, category name, copy code) rejected with `409`.
- [x] Passwords never returned; temporarily stored unhashed (documented).
- [x] No authentication/authorization or borrowing workflows added (out of scope).
- [x] Existing Phase 1 and Phase 2 tests preserved and passing.
- [x] Frontend still builds.
- [x] README updated; Phase 3 report produced.

## 11. Final Assessment and Recommended Next Phase

Phase 3 is complete and verified: all 84 backend tests pass, the frontend builds,
and the API surface is documented with a consistent error model. The codebase now
has a clean separation of concerns (controller → service → repository with DTOs and
mappers) that is ready for the next increment.

Recommended next phase: **Authentication and authorization** (Spring Security,
password hashing, Login/Register endpoints, role-based access) — ideally preceded
or accompanied by database migrations and a live-MySQL smoke test. Borrowing,
reservation, and fine workflows should follow once identity and roles exist.
