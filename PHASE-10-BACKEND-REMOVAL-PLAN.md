# PHASE 10 BACKEND REMOVAL PLAN - SmartLibrary

Date: 2026-12-07
Status: **PLAN ONLY. NO DELETIONS PERFORMED.**

This manifest identifies files/directories that may eventually be removed after explicit approval. Every candidate must be rechecked against current references before deletion.

## Safety gates before any deletion (Phase 11, only with explicit approval)
1. Create a backup/branch/restore point (but do not commit/push unless explicitly requested).
2. Confirm no active frontend runtime imports from `src/api/client.js`.
3. Remove frontend legacy client/test/dependency in one controlled change.
4. Run `npm test -- --run`, `npm run lint`, `npm run build`.
5. Smoke-run frontend with backend stopped.
6. Only then delete backend/DB/Maven files in a reviewed batch.

## A. Spring Boot application code

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `backend/src/main/java/com/smartlibrary/` (all Java packages: controllers, services, repositories, entities, DTOs, security, config, mappers, enums, exceptions, seed, util) | Original Spring Boot API/business logic and security | No runtime frontend import; frontend now uses local services. Only historical docs/reports reference backend behavior. | Business logic has been migrated to frontend local services (Phases 3-9). | Lose original server-side implementation/reference code; cannot run backend API anymore; future server reintroduction would require restore/rebuild. |
| `backend/src/main/resources/application*.yml` / `application*.properties` (if present) | Spring Boot runtime configuration | No frontend runtime reference. | Backend runtime no longer needed for migrated frontend. | Backend cannot start without config if ever restored. |
| `backend/src/test/java/` (if present) | Backend tests | No. | Tied to removed backend. | Lose backend test coverage/history unless archived. |
| `backend/` directory (whole) | Backend project root | No active frontend runtime reference. | Container for obsolete backend after migration confirmation. | Deletes all server code/config at once; ensure no needed docs/assets inside first. |

## B. Database configuration and connection files

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `backend/src/main/resources/application*.yml` datasource/JPA/Flyway settings | DB connection and JPA/Flyway config | No. | LocalStorage replaces MySQL for frontend runtime. | Backend DB connectivity lost. |
| `docker-compose*.yml` DB service entries (if present) | Local MySQL/container orchestration | No frontend runtime reference. | No backend DB needed for frontend-only mode. | Local DB startup scripts stop working; verify file also doesn't host frontend-needed services before editing/removing. |
| `.env`/DB env templates for backend (if present) | Backend DB credentials/config | No frontend runtime reference. | Backend removed/no longer used. | Lose reference env examples for backend restore. |

## C. Database migration scripts

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `backend/src/main/resources/db/migration/*.sql` (Flyway migrations V1+ and repeatable migrations) | MySQL schema/data migrations for backend | No runtime frontend reference. Frontend seed is in `frontend/src/storage/demoData.js`/`seed.js`. | Database schema no longer used by frontend localStorage mode. | Lose authoritative SQL schema history in working tree; harder to restore backend DB. |
| Any `schema.sql`/`data.sql` backend resources | DB bootstrap scripts | No. | Obsolete with LocalStorage. | Same as above. |

## D. Java and Maven build configurations

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `backend/pom.xml` | Maven build/dependencies for Spring Boot backend | No. | Backend build no longer required. | Cannot build backend with Maven. |
| `mvnw`, `mvnw.cmd`, `.mvn/` | Maven wrapper scripts/config | No. | Maven build obsolete for frontend-only repo. | Maven wrapper convenience removed. |
| `backend/.mvn/` (if present) | Backend-local Maven wrapper config | No. | Backend removed. | Same. |
| IDE/Java metadata (`*.iml`, `.idea/` Java facets) if backend-specific | IDE support | No runtime impact. | Cleanup only. | IDE project import metadata lost. |

## E. Backend-dependent frontend configurations

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `frontend/.env.example` `VITE_API_BASE_URL=http://localhost:8080/api/v1` | Documents backend base URL for old Axios client | Referenced as documentation/config only; no active runtime code reads it except legacy `client.js`. | No backend API base URL needed after removing legacy client. | Developers may lose example env file; if kept, should remove backend URL entry. |
| `frontend/src/api/client.js` constant/default `http://localhost:8080/api/v1` + env read | Legacy backend endpoint config | Only self/test. | Unused legacy backend client. | Breaks `client.test.js` until removed/updated. |
| Any Vite proxy to backend in `vite.config.js` (none currently) | Dev proxy | N/A (not present). | N/A | N/A. |

## F. Unused frontend legacy API files

| Candidate | Current purpose | Frontend still references it? | Why removable (after approval) | Potential consequences |
|---|---|---|---|---|
| `frontend/src/api/client.js` | Legacy Axios HTTP client with auth interceptor/401 handler | **No active app imports.** Imported only by `frontend/src/api/client.test.js`. | All API modules migrated to local services; no runtime caller. | Removing requires deleting/updating `client.test.js`; also remove axios dep if unused. |
| `frontend/src/api/client.test.js` | Unit test for legacy Axios client | Tests legacy file only. | Legacy client obsolete. | Lose test for removed dead code (acceptable if code removed). |
| `frontend/package.json` dependency `axios` | HTTP client library for legacy client | Only `src/api/client.js` imports axios. | No runtime HTTP calls remain. | If any future external integration needs HTTP, re-add axios/fetch wrapper deliberately. |
| `frontend/package-lock.json` axios entries | Lockfile entries | N/A | Will update when dependency removed. | Lockfile churn; regenerate via npm install. |
| Cosmetic text "Built with React and Spring Boot" in footer/layout (`src/App.jsx`/layout components as applicable) | UI footer text | User-visible text only. | Optional cleanup for accuracy. | Minor UI text change; requires product decision and UI review. |

## G. Shared files that must be preserved

| File/dir | Purpose | Preserve reason |
|---|---|---|
| `frontend/` (except legacy candidates above) | Active application | Main product. |
| `frontend/src/storage/` | LocalStorage DB/bootstrap/migrations/seed/session | Core persistence architecture. |
| `frontend/src/services/` | Business logic | Core migrated domain logic. |
| `frontend/src/repositories/` | Data access/validation | Core integrity layer. |
| `frontend/src/api/` local adapters (`auth/books/bookCopies/bookRequests/categories/dashboard/fines/loans/reservations/users.js`) | UI compatibility adapters | Preserve existing UI contracts. |
| `frontend/src/lib/`, `utils/`, `auth/`, `routes/`, `components/`, `pages/`, `layouts/` | App/UI/auth/routing | Active frontend. |
| `frontend/package.json`, `vite.config.js`, `vitest.config.js`, `eslint.config.js`, `index.html` | Build/test/lint config | Required to run frontend. |
| `PHASE-1..10*` reports/audits | Migration record | Project history/evidence. |
| `README*` (if present) | Project documentation | Update after approval; preserve history. |
| `.git/` | Source control | Required. |

## Recommended removal order (when approved)
1. `frontend/src/api/client.test.js` (legacy-only test)
2. `frontend/src/api/client.js`
3. Remove `axios` from `frontend/package.json` and refresh lockfile
4. Clean `frontend/.env.example` backend URL reference
5. Re-run tests/lint/build + smoke run
6. Remove backend/DB/Maven directories/files (`backend/`, migrations, wrapper, pom) after final confirmation
7. Update README/docs to reflect frontend-only localStorage architecture

## Explicit non-actions taken now
- No files deleted.
- No backend/DB/migrations/Maven removed.
- No frontend UI changes.
- No commits/pushes.
- No Phase 11 started.
