# Phase 4 — Authentication and Authorization

## 1. Phase Summary

Phase 4 introduces stateless, token-based authentication and role-based
authorization across the existing `/api/v1` API.

- Users can **self-register** and **log in**; success returns a signed JWT.
- Passwords are hashed with **BCrypt** (never stored or returned in plain text).
- Protected endpoints require a bearer token; access is enforced by role.
- `401`/`403` failures use the same JSON error envelope as the rest of the API.
- A CORS policy allows the Vite dev-server origin only.

Key properties:

- The API is **stateless** — no HTTP session and no server-side token store.
- Tokens are **HMAC-SHA (HS256)** signed; only signed tokens are accepted.
- The signing secret has **no default** and is validated at startup.
- Self-registration **always** creates a `MEMBER`; the `LIBRARIAN` role cannot be
  granted through the public registration endpoint.
- Existing CRUD behaviour is preserved; the only change to those endpoints is that
  they now require the appropriate role.

Phase 4 does **not** include loan/return/reservation/fine workflows, token refresh
or revocation, password reset, database migrations, or frontend auth/CRUD pages.

## 2. Authentication and Security Implementation

### 2.1 Components (`com.smartlibrary.security`)

| Class | Responsibility |
| ----- | -------------- |
| `JwtProperties` | Binds `app.security.jwt.*` (`secret`, `expiration`). |
| `JwtService` | Validates the secret (≥ 32 bytes), issues and verifies HS256 tokens. |
| `JwtAuthenticationFilter` | Reads the `Bearer` token, validates it, populates the `SecurityContext`. Runs once per request; **not** a bean (created by `SecurityConfig`). |
| `LibraryUserDetails` | `UserDetails` adapter exposing id, email, role/enabled. |
| `LibraryUserDetailsService` | Loads a user by email for the filter and for `AuthenticationManager`. |
| `RestAuthenticationEntryPoint` | Writes the JSON `401` body. |
| `RestAccessDeniedHandler` | Writes the JSON `403` body. |
| `SecurityJson` | Shared helper that serialises the error envelope (no Jackson dependency issues). |
| `SecurityConfig` | Filter chain, authorization rules, `PasswordEncoder`, `AuthenticationManager`, CORS. |

### 2.2 Token format and lifecycle

- **Algorithm:** HS256 (`Keys.hmacShaKeyFor`); the secret must be ≥ 32 bytes.
- **Subject:** the user's email. **Claims:** `uid` (id) and `role`.
- **Lifetime:** `JWT_EXPIRATION_MS` (default 3 600 000 ms = 1 hour); echoed as
  `expiresIn` in the login response.
- **Validation:** `JwtService` parses with `Jwts.parser().verifyWith(key)`, so
  unsigned tokens and algorithm confusion are rejected by construction.

### 2.3 Request authentication flow

1. `JwtAuthenticationFilter` looks for an `Authorization: Bearer <token>` header.
2. If absent, the request continues anonymously (public routes still work; protected
   routes are rejected later by the authorization rules).
3. If present, the subject is extracted, the user is loaded, and — when the token is
   valid and the account enabled — an authenticated principal is placed in the
   `SecurityContext`.
4. Malformed, tampered, expired, or unknown-user tokens clear the context and invoke
   the entry point (JSON `401`).

### 2.4 Authorization rules

The filter chain is stateless, CSRF-disabled, and method-aware. Rules are evaluated
in order:

1. `OPTIONS /**` → permit all (CORS preflight).
2. `POST /api/v1/auth/register`, `POST /api/v1/auth/login` → permit all.
3. `GET /api/v1/health` → permit all.
4. `GET /api/v1/books`, `/api/v1/books/**`,
   `GET /api/v1/categories`, `/api/v1/categories/**` → permit all.
5. `/api/v1/users`, `/api/v1/users/**` → `hasRole("LIBRARIAN")`.
6. `GET /api/v1/book-copies`, `/api/v1/book-copies/**` → authenticated.
7. `/api/v1/book-copies`, `/api/v1/book-copies/**` → `hasRole("LIBRARIAN")`.
8. `POST` / `PUT` / `DELETE` on `/api/v1/books**`, `/api/v1/categories**` →
   `hasRole("LIBRARIAN")`.
9. `anyRequest()` → authenticated.

### 2.5 Registration, login, and current user

- **Register** (`AuthService.register`): rejects duplicate emails (`409`), hashes
  the password with the configured `PasswordEncoder`, forces `role = MEMBER`, sets
  `active = true`, and returns a `UserResponse` (`201 Created`).
- **Login** (`AuthService.login`): delegates to `AuthenticationManager`; on success
  issues a JWT and returns `AuthResponse{token, tokenType, expiresIn, user}`. Bad
  credentials raise an `AuthenticationException`, mapped globally to `401`
  `"Invalid email or password"` (no account-existence disclosure).
- **Current user** (`GET /auth/me`): identity is read from the `SecurityContext`
  principal, never from request input.

### 2.6 Password hashing

- BCrypt via `BCryptPasswordEncoder`, strength from `BCRYPT_STRENGTH` (default 10,
  tests use 4 for speed).
- `UserService.create` and `AuthService.register` hash before persisting;
  `UserMapper.toEntity` no longer copies a raw password.
- No response DTO ever contains `password`.

### 2.7 CORS

- Allowed origins come from `CORS_ALLOWED_ORIGINS` (default
  `http://localhost:5173`), split on commas.
- Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS. Headers: Authorization,
  Content-Type, Accept, Origin, X-Requested-With. Exposed: Location.
- `allowCredentials = false`; preflight cache 3600 s. Requests from other origins
  are rejected (`403`).

## 3. Files Created / Modified / Deleted

### Created — main

- `security/JwtProperties.java`, `security/JwtService.java`,
  `security/JwtAuthenticationFilter.java`, `security/LibraryUserDetails.java`,
  `security/LibraryUserDetailsService.java`,
  `security/RestAuthenticationEntryPoint.java`, `security/RestAccessDeniedHandler.java`,
  `security/SecurityJson.java`, `security/SecurityConfig.java`
- `dto/auth/RegisterRequest.java`, `dto/auth/LoginRequest.java`, `dto/auth/AuthResponse.java`
- `service/AuthService.java`
- `controller/AuthController.java`

### Created — test

- `controller/AuthApiTest.java` (17 tests)
- `controller/AuthorizationApiTest.java` (16 tests)
- `controller/CorsApiTest.java` (4 tests)

### Modified — main

- `pom.xml` — added `spring-boot-starter-security`, JJWT (`jjwt-api` compile;
  `jjwt-impl`, `jjwt-jackson` runtime), and `spring-security-test` (test);
  added `jjwt.version = 0.12.6`.
- `src/main/resources/application.properties` — `app.security.jwt.secret`,
  `app.security.jwt.expiration`, `app.security.password.bcrypt-strength`,
  `app.security.cors.allowed-origins`, and
  `spring.jackson.deserialization.fail-on-unknown-properties=false`.
- `service/UserService.java` — injects `PasswordEncoder`, hashes on create.
- `mapper/UserMapper.java` — `toEntity` no longer copies the password.
- `dto/user/UserCreateRequest.java` — password now `@Size(min = 8, max = 100)`.
- `controller/UserController.java`, `entity/User.java` — javadoc updated to reflect
  hashing and librarian-only access.
- `exception/GlobalExceptionHandler.java` — added `AuthenticationException` → `401`.

### Modified — test

- `src/test/resources/application.properties` — test-only JWT secret, expiration,
  and `bcrypt-strength = 4`.
- `support/ApiIntegrationTestSupport.java` — token helpers (`tokenFor`,
  `librarianToken`, `memberToken`, `loginToken`, `bearer`) and BCrypt-hashed
  fixtures.
- `controller/UserApiTest.java` — fully reworked for authentication and hashing.
- `controller/CategoryApiTest.java`, `controller/BookApiTest.java`,
  `controller/BookCopyApiTest.java`, `controller/ErrorHandlingApiTest.java` — now
  send bearer tokens on protected calls.

### Deleted

- None. **No tests were deleted or weakened.**

### Documentation

- `README.md` — Phase 4 status, authentication section, permission matrix, env vars.
- `docs/PHASE-4-REPORT.md` — this report.

## 4. Dependencies and Configuration

New dependencies (all resolved from the Spring Boot 4.1.1 dependency management):

| Dependency | Scope | Purpose |
| ---------- | ----- | ------- |
| `spring-boot-starter-security` | compile | Spring Security filter chain, Crypto |
| `io.jsonwebtoken:jjwt-api` | compile | JWT API (`0.12.6`) |
| `io.jsonwebtoken:jjwt-impl` | runtime | JWT implementation |
| `io.jsonwebtoken:jjwt-jackson` | runtime | JWT JSON serialisation |
| `spring-security-test` | test | Security test support |

Configuration keys:

| Property | Env var | Default |
| -------- | ------- | ------- |
| `app.security.jwt.secret` | `JWT_SECRET` | _(required, no default)_ |
| `app.security.jwt.expiration` | `JWT_EXPIRATION_MS` | `3600000` |
| `app.security.password.bcrypt-strength` | `BCRYPT_STRENGTH` | `10` |
| `app.security.cors.allowed-origins` | `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` |

Spring Boot **4.1.1** uses Jackson **3** (`tools.jackson.core:jackson-databind`);
security error bodies are therefore written with the small hand-rolled
`SecurityJson` helper rather than a Jackson-2 `ObjectMapper`. The test profile
supplies a distinguishable test-only secret and a low BCrypt cost.

## 5. Exact Verification Commands and Results

### Backend

```
mvn -f "D:\SmartLibrary\backend\pom.xml" clean verify
```

Result: **BUILD SUCCESS** (exit code 0), total time **16.705 s**,
`target/smart-library-backend-0.1.0.jar` built.

**Tests run: 121, Failures: 0, Errors: 0, Skipped: 0.**

| Test class | Tests |
| ---------- | ----- |
| `controller.AuthApiTest` | 17 |
| `controller.AuthorizationApiTest` | 16 |
| `controller.BookApiTest` | 14 |
| `controller.BookCopyApiTest` | 11 |
| `controller.CategoryApiTest` | 9 |
| `controller.CorsApiTest` | 4 |
| `controller.ErrorHandlingApiTest` | 8 |
| `controller.HealthControllerTest` | 1 |
| `controller.HealthEndpointHttpTest` | 1 |
| `controller.UserApiTest` | 10 |
| `dto.DtoValidationTest` | 11 |
| `repository.EntityConstraintsTest` | 9 |
| `repository.EntityPersistenceTest` | 8 |
| `repository.RepositoryDiscoveryTest` | 1 |
| `SmartLibraryApplicationTests` | 1 |

(Phase 1 = 3, Phase 2 = 18, Phase 3 = 63, Phase 4 = 37.)

### Frontend

```
npm run build   (in D:\SmartLibrary\frontend)
```

Result: **exit 0**, Vite 8.3.4, `36 modules transformed`, built in **145 ms**:
`dist/index.html` 0.53 kB, `dist/assets/index-Doenee02.css` 6.73 kB,
`dist/assets/index-Dbhru8B1.js` 268.99 kB.

The application was not booted against a live MySQL server (no credentials in this
environment); runtime security behaviour is covered by the H2-backed MockMvc
integration tests, including real token handling.

## 6. Authentication API Examples

### Register (public)

```
POST /api/v1/auth/register
Content-Type: application/json

{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "correct-horse-battery-staple",
  "phoneNumber": "555-0101"
}
```

Response `201 Created` (password never echoed; role always `MEMBER`):

```json
{
  "id": 1,
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "phoneNumber": "555-0101",
  "role": "MEMBER",
  "active": true,
  "createdAt": "2026-10-12T10:15:30.123",
  "version": 0
}
```

### Login (public)

```
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "jane@example.com", "password": "correct-horse-battery-staple" }
```

Response `200 OK`:

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9....",
  "tokenType": "Bearer",
  "expiresIn": 3600000,
  "user": { "id": 1, "fullName": "Jane Doe", "email": "jane@example.com", "role": "MEMBER" }
}
```

### Current user (authenticated)

```
GET /api/v1/auth/me
Authorization: Bearer <jwt>
```

Response `200 OK` — a `UserResponse` for the token's subject.

### Authenticated write (librarian)

```
POST /api/v1/categories
Authorization: Bearer <librarian-jwt>
Content-Type: application/json

{ "name": "Programming", "description": "Software engineering" }
```

Response `201 Created` with `Location: /api/v1/categories/{id}`.

### Unauthorized / forbidden

```json
{ "timestamp": "2026-10-12T10:15:30.123Z", "status": 401, "error": "Unauthorized", "message": "Authentication required", "path": "/api/v1/users" }
```

```json
{ "timestamp": "2026-10-12T10:15:30.123Z", "status": 403, "error": "Forbidden", "message": "Access denied", "path": "/api/v1/categories" }
```

## 7. Role-Permission Matrix

| Endpoint group | Anonymous | Member | Librarian |
| -------------- | --------- | ------ | --------- |
| `POST /auth/register`, `POST /auth/login` | ✅ | ✅ | ✅ |
| `GET /health` | ✅ | ✅ | ✅ |
| `GET /books`, `/books/{id}`, `/categories`, `/categories/{id}` | ✅ | ✅ | ✅ |
| `POST` / `PUT` / `DELETE` `/books`, `/categories` | ❌ 401 | ❌ 403 | ✅ |
| `GET /book-copies`, `/book-copies/{id}` | ❌ 401 | ✅ | ✅ |
| `POST` / `PUT` / `DELETE` `/book-copies` | ❌ 401 | ❌ 403 | ✅ |
| `/users`, `/users/**` | ❌ 401 | ❌ 403 | ✅ |
| `GET /auth/me` | ❌ 401 | ✅ | ✅ |

## 8. Security Considerations

- **No default secret.** The application refuses to start without a ≥ 32-byte
  `JWT_SECRET`; this prevents shipping a guessable signing key.
- **Strong hashing.** BCrypt with a configurable cost factor; strength is lowered
  only in the test profile.
- **No credential leakage.** Passwords and hashes are never returned; login errors
  do not reveal whether an email exists.
- **Least privilege by default.** `anyRequest().authenticated()` and explicit,
  method-aware matchers; public surface is limited to auth, health, and catalogue
  reads.
- **Self-registration cannot escalate.** The role is server-assigned.
- **Stateless.** No session fixation surface; CSRF is disabled because the API is
  token-based (clients must not rely on cookies).
- **Restricted CORS.** Only configured origins are allowed; credentials are off.
- **Token scope.** Only signature and expiry are checked; there is no revocation
  list, so a stolen unexpired token remains valid until it expires.

## 9. Outstanding Issues

- Not booted against a live MySQL server in this environment (no credentials);
  verified against H2 via integration tests.
- No token refresh or revocation; short-lived tokens plus re-login are the only
  mitigation. Logout is purely client-side.
- No password-change/reset endpoint and no account lockout or rate limiting.
- `ddl-auto=update` remains for local development; migrations are still pending.
- The frontend does not yet use the auth endpoints (no login wiring, token storage,
  or route guards).
- Loan/reservation/fine workflows still have no endpoints.

## 10. Acceptance Criteria Checklist

- [x] Self-registration endpoint creates members only (role cannot be chosen).
- [x] Passwords are hashed with BCrypt and never returned.
- [x] Login issues a signed JWT for valid credentials.
- [x] Bad credentials and missing/invalid/expired tokens return JSON `401`.
- [x] Insufficient role returns JSON `403`.
- [x] Public routes (auth, health, catalogue reads) work without a token.
- [x] Librarian-only routes reject members and anonymous callers.
- [x] `/auth/me` derives identity from the token, not client input.
- [x] CORS allows the configured frontend origin and rejects others.
- [x] Existing Phase 1–3 tests preserved and passing (121 total).
- [x] Frontend still builds.
- [x] README updated; Phase 4 report produced.

## 11. Final Assessment and Recommended Next Phase

Phase 4 is complete and verified: the API authenticates users with signed JWTs,
hashes passwords with BCrypt, enforces a clear role matrix, and reports `401`/`403`
through a consistent JSON envelope. All **121** backend tests pass, the frontend
builds, and no prior behaviour or test coverage was removed.

Recommended next phase: **Borrowing workflows** (loan issue/return, availability
updates, reservations, and fines) on top of the now-authenticated, role-aware API —
optionally preceded by introducing a librarian seed/creation path (the public API
cannot mint librarians) and a live-MySQL smoke test with database migrations.
