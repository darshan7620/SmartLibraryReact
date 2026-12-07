# Phase 4 — Local Authentication and Session Management Completion Report

**Date:** 2026-12-06  
**Scope:** replace browser authentication's backend/JWT path with the Phase 3 Local Storage foundation while preserving login, registration, roles, guards, and page UI.  
**Status:** Complete. Phase 5 was not started. No dependency was added. No backend, database, or seed data was deleted or modified. No commit or push was made.

---

## 1. Summary

Authentication now runs entirely in the browser against the existing `smartlibrary.db` document:

```
React pages / AuthContext
        ↓
api/auth.js (local adapter, same exports)
        ↓
services/authService.js
        ↓
repositories/users.js + lib/password.js
        ↓
storage/db.js + storage/session.js
        ↓
window.localStorage
```

The existing `api/auth.js` export names are unchanged, so login, portal-login, registration, and auth-context tests continue to exercise the same public contract. The module no longer imports Axios or the API client. The application bootstrap now ensures `smartlibrary.db` exists before the auth provider or routes render.

All three roles (`MEMBER`, `LIBRARIAN`, `ADMIN`), the demo accounts, expected-role checks, route guards, and existing pages are preserved. No role or authentication feature was added.

---

## 2. Files created and modified

### Created

| File | Purpose |
|---|---|
| `frontend/src/storage/session.js` | Local session creation, persistence, expiry, and validation under `smartlibrary.auth`. |
| `frontend/src/services/authService.js` | Local register, login, current-user/session checks, PBKDF2 password handling, expected-role rules, safe user shaping. |
| `frontend/src/services/authService.test.js` | Login for all roles, invalid credentials, inactive users, expected-role rules, registration, duplicate email, validation, session retrieval, expiry, and deactivation tests. |
| `frontend/src/auth/localAuth.test.jsx` | AuthContext integration against a real seeded document, login, remount/refresh persistence, expired-session rejection, and logout. |
| `frontend/src/App.test.jsx` | Bootstrap loading state, successful storage initialization, and controlled bootstrap failure. |
| `PHASE-4-COMPLETION-REPORT.md` | This report. |

### Modified

| File | Change |
|---|---|
| `frontend/src/App.jsx` | Initializes the Phase 3 database before rendering auth/routes; shows the existing spinner while seeding and a controlled alert on failure. |
| `frontend/src/auth/AuthContext.jsx` | Removed `api/client.js` and its 401 handler; uses the local auth adapter; validates persisted sessions locally on startup; auto-clears the session at expiry; preserves the full context contract. |
| `frontend/src/auth/tokenStorage.js` | Kept as a compatibility facade over `storage/session.js`; same exports and `smartlibrary.auth` key, now non-JWT and expiry-aware. |
| `frontend/src/api/auth.js` | Replaced Axios calls with the local auth service while preserving `login`, `register`, and `me` exports and error-envelope compatibility. |
| `frontend/src/pages/PortalLoginPage.jsx` | Fixed the pre-existing unused `result` lint error and updated the comment to describe local, not backend, portal checks. UI unchanged. |
| `frontend/src/auth/tokenStorage.test.js` | Added default-expiry, expired-session removal, and legacy-JWT-session rejection cases. |

`RequireAuth.jsx` and `RequireRole.jsx` required no code change. Their existing contract (`loading`, `isAuthenticated`, `role`) is satisfied by the local `AuthContext`, and their redirect/forbidden behavior is unchanged.

No page layout, route, label, table, form, or navigation target was redesigned.

---

## 3. Authentication implementation

### Registration

`authService.register(payload)`:

- Validates `fullName` (≤120), email format (≤180), password (8–100), and optional phone (≤30).
- Rejects duplicate emails case-insensitively with `409` and the existing message: `An account with email '<email>' already exists`.
- Always creates `role: 'MEMBER'` and `active: true`; any client-supplied role is ignored.
- Hashes the password with the existing `lib/password.js` PBKDF2-SHA-256 implementation, a unique 16-byte salt, and the existing stored iteration count. No second password system was introduced.
- Persists through `mutate()` and the existing users repository, so validation, ID generation, timestamps, and atomic writes stay in the Phase 3 layer.
- Returns a safe user profile with no password fields.
- Does not auto-login, matching the existing flow.

### Login

`authService.login({ email, password, expectedRole })`:

- Validates login input shape.
- Looks up the user by email in the Local Storage document.
- Verifies the submitted password against the stored `passwordHash`, `passwordSalt`, and `passwordIterations` with `verifyPassword`.
- Rejects unknown email, wrong password, and inactive accounts with the same `401` message: `Invalid email or password`.
- Applies optional expected-role checks as described in section 5.
- Returns the existing auth response shape `{ token, tokenType: 'Bearer', expiresIn, user }`, plus `issuedAt`/`expiresAt` for session persistence. The token is opaque random data, not a JWT.
- Returns only safe profile fields; hashes and salts never reach the UI or session.

### Logout and current session

- `AuthContext.logout()` clears only `smartlibrary.auth` and the in-memory session. Library data is untouched.
- `api/auth.me()` → `authService.me()` reads the current session and re-reads the referenced user from `smartlibrary.db`. A missing, deleted, inactive, expired, or malformed session is rejected with `401`.
- On startup, `AuthProvider` re-validates a persisted session with `me()`, refreshes the safe profile, and clears the session on failure.
- Errors are converted by `api/auth.js` into the existing `error.response.data.message` / `validationErrors` envelope, so current pages and utilities do not need changes.

### Demo accounts

Seed password hashing was not changed. The 15 seeded demo users still use their original emails and the original demo password `Demo123!`, each with a unique salt. Tests verify login for a member, a librarian, and an administrator from a real seeded document. No plaintext password is stored in the data document or the session.

---

## 4. Session behavior

| Aspect | Implementation |
|---|---|
| Storage key | `smartlibrary.auth` (unchanged). |
| Shape | `{ token, user, issuedAt, expiresAt }`. |
| Token | 32 random bytes encoded as base64url; opaque, not a JWT and contains no claims. |
| Lifetime | 1 hour, matching the old JWT default (`3,600,000 ms`). |
| Defaults | `saveSession({ token, user })` adds `issuedAt` and a one-hour `expiresAt`. |
| Expiry check | `getSession()` returns `null`, removes the key, and blocks authentication when `expiresAt` is in the past. |
| Malformed data | Invalid JSON, missing/invalid fields, and legacy JWT sessions without an expiry are removed and treated as signed out. |
| Session validation | Startup `me()` verifies the referenced user still exists and is active, and refreshes profile fields from data. |
| Open-tab expiry | `AuthProvider` schedules an automatic in-memory logout at `expiresAt`. |
| Logout | Removes only the session key; data remains. |
| Refresh | Session persists across reloads/remounts until expiry and is re-validated locally. |
| Data reset | Clearing/resetting `smartlibrary.db` does not clear `smartlibrary.auth`; a stale session becomes invalid through `me()` and is cleared. |

The session remains readable/editable through browser developer tools. It is a demo convenience, not a security boundary.

---

## 5. Role handling

- Existing roles only: `MEMBER`, `LIBRARIAN`, `ADMIN`. No role was added or renamed.
- Public registration always produces `MEMBER`; privileged accounts remain seed/staff-managed.
- `expectedRole` is optional and case-insensitive after trimming.
- An unknown expected role returns `400` (`Unknown sign-in role '<value>'`), matching the previous invalid-reference behavior.
- A valid but mismatched expected role returns `403` with the existing portal guidance, for example:
  `This sign-in page only accepts ADMIN accounts. Your account is registered as LIBRARIAN - please use the LIBRARIAN sign-in page.`
- `/login` remains role-agnostic; `/librarian/login` expects `LIBRARIAN`; `/admin/login` expects `ADMIN`.
- Members cannot use staff ladders by portal login, and admins retain the existing shared-staff behavior.
- `RequireRole` and `RequireAuth` keep their existing redirects:
  - member area → `/login`
  - librarian area → `/librarian/login`
  - admin area → `/admin/login`
  - authenticated wrong role → `/forbidden`
- Role checks in the browser prevent accidental navigation only. They are not production-grade security, and this report does not claim otherwise.

---

## 6. Backend dependencies removed from authentication

Removed from the authentication path:

- `AuthContext` no longer imports `api/client.js` or registers `setUnauthorizedHandler`.
- `api/auth.js` no longer imports Axios `apiClient` and makes no HTTP request.
- No JWT is generated, parsed, stored, or treated as a bearer credential for auth.
- `tokenStorage.js` no longer assumes a JWT; it stores an opaque local session with expiry.
- Login, registration, expected-role checks, current-user lookup, and logout are served by `authService` over the Phase 3 repositories/storage.
- Application bootstrap runs `initializeDb()` before auth/routes so first-run seeding and existing data are available without a backend.
- Session renewal, expiry, and invalid-session handling are local operations.

`api/auth.js` still uses strings such as `/api/v1/auth/login` only as the `path` metadata inside the compatible error envelope. They do not cause network traffic and can be replaced later without changing behavior.

---

## 7. Test and build results

### Full frontend test suite

Command, run in `frontend`:

```text
npm run test
```

Actual result:

```text
Test Files  26 passed (26)
Tests       167 passed (167)
Duration    15.39s
```

Phase 3 baseline was 23 files / 144 tests. Phase 4 adds 3 test files and 23 tests (including 3 extended token-storage cases), with all previous storage, repository, page, and utility tests still passing.

### Verification coverage

| Required check | Result |
|---|---|
| Login with all three roles | Covered by `authService.test.js` (MEMBER, LIBRARIAN, ADMIN with `Demo123!`). |
| Invalid credentials | Wrong password and unknown email both return the generic `401` message. |
| Registration | Creates active MEMBER, hashes password, ignores supplied role, stores no plaintext. |
| Duplicate email | Rejected with `409`; existing user record is unchanged. |
| Expected-role mismatch | Admin/librarian/member mismatch returns `403` with portal guidance; unknown role is `400`. |
| Session persistence after refresh | `localAuth.test.jsx` remounts `AuthProvider` and restores the seeded member session. |
| Logout | Session key and context state are cleared; data remains. |
| Expired sessions | Expired persisted session is removed on read and `me()` rejects it; auth-service tests also cover deactivated users. |
| Protected routes / role-specific access | Existing `guards.test.jsx` scenarios all pass unchanged. |
| Existing storage/repository regressions | Full storage, seed, and repository suites pass. |
| Existing frontend tests | All prior 23 files pass. |
| Production build | Succeeds from both `frontend` and the root delegation. |

### Build

Command, run from the repository root:

```text
npm run build
```

Actual result:

```text
vite v8.3.4 building client environment for production...
✓ 160 modules transformed.
dist/index.html                   0.53 kB │ gzip:   0.32 kB
dist/assets/index-BeAcKeRq.css   17.88 kB │ gzip:   4.24 kB
dist/assets/index-Cms3BR55.js   455.14 kB │ gzip: 136.05 kB
✓ built in 486ms
```

### Lint

Command, run in `frontend`:

```text
npm run lint
```

Actual result: **0 errors**, 2 pre-existing `react-refresh/only-export-components` warnings in `AuthContext.jsx` and `PortalLoginPage.jsx`. The previous `PortalLoginPage.jsx` unused-variable error was fixed. No Phase 4 file has a lint error.

---

## 8. Remaining backend dependencies elsewhere in the application

Authentication is no longer backend-dependent, but other domains have not been migrated yet:

| Area | Remaining dependency |
|---|---|
| `frontend/src/api/client.js` | Axios instance, `VITE_API_BASE_URL` fallback, bearer interceptor, and unused-by-auth 401 hook. Auth no longer imports it. |
| `frontend/src/api/books.js` | Axios calls to the backend book catalogue. |
| `frontend/src/api/categories.js` | Axios category calls. |
| `frontend/src/api/bookCopies.js` | Axios copy calls. |
| `frontend/src/api/bookRequests.js` | Axios request/approval calls. |
| `frontend/src/api/loans.js` | Axios issue/return/list calls. |
| `frontend/src/api/fines.js` | Axios fine calls. |
| `frontend/src/api/reservations.js` | Axios reservation calls. |
| `frontend/src/api/users.js` | Axios user-management calls. |
| `frontend/src/api/dashboard.js` | Axios dashboard statistics call. |
| Pages/hooks | Member, librarian, admin, catalogue, and detail screens still load their data through the modules above. After login, the route renders locally, but page data still needs the backend until Phases 5–6 replace these adapters. |
| `frontend/package.json` | `axios` remains installed for those non-auth adapters. |
| Backend/database assets | `backend/**`, MySQL configuration, and database files are untouched and still present, per the Phase 4 rule not to delete them. |

`api/client.js` still reads the local session token for those legacy non-auth requests. That does not make authentication backend-dependent, and the module is scheduled for removal in the later cleanup phase.

---

## 9. Limitations and notes

1. **Browser-only auth is not secure.** Password hashes, session values, and role data are visible and editable in developer tools. Route guards and expected-role checks are usability controls only.
2. **Legacy JWT sessions are intentionally discarded.** A stored `{ token, user }` from the old build has no local expiry and is removed on read, so users sign in again once after upgrading.
3. **No cross-tab session synchronization was added.** Session expiry is enforced on read/startup and by the open-tab timer; another tab's logout is reflected on the next load. Library data cross-tab notifications from Phase 3 are unchanged.
4. **The demo seed is still seeded once when the document is absent.** Existing records are never overwritten. First-run seeding remains asynchronous because of PBKDF2 cost.
5. **Remaining pages still use backend APIs for data.** This phase only replaces authentication, as instructed. It does not claim the whole app is backend-free yet.
6. **No dependency, feature, role, page, or route was added.** Backend and database files were not removed.

---

## 10. Acceptance summary

| Phase 4 requirement | Result |
|---|---|
| Connect Phase 3 storage to React bootstrap | Done in `App.jsx` with loading and controlled failure states. |
| Local registration, login, logout, current session | Done. |
| Reuse existing PBKDF2 utilities and seeded hashes | Done; no second password system. |
| Local sessions with expiration and validation | Done in `storage/session.js`, `AuthContext`, and `authService.me()`. |
| Preserve MEMBER / LIBRARIAN / ADMIN | Done. |
| Preserve expected-role login and role guards | Done; existing guard tests pass unchanged. |
| Update AuthContext, token storage, guards-related components | `AuthContext` and token storage updated; guards required no change and are verified. |
| Remove JWT/backend dependencies from auth | Done; auth makes no HTTP request and does not import the API client. |
| Preserve login, registration, navigation UI | Done. |
| Seeded demo accounts log in with original credentials | Done and tested for all three roles. |
| No plaintext passwords | Confirmed by storage and auth tests. |
| No added roles/features, no page redesign | Done. |
| Do not overwrite existing Local Storage records | Initialization is seed-only-when-absent; data writes remain atomic mutations. |
| Do not delete backend/database files | Confirmed untouched. |
| Do not add dependencies | Confirmed. |
| No commit or push | Confirmed. |
| Tests and production build | 167/167 tests pass; build succeeds. |

Phase 4 is complete. Phase 5 has not been started.
