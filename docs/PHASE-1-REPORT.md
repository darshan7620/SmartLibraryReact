# Phase 1 Report — Smart Library Management System

**Phase:** 1 — Project Foundation
**Status:** Complete
**Date:** 2026-10-12

---

## 1. Phase Summary

Phase 1 establishes the technical foundation for the Smart Library Management
System. The deliverables were:

- A runnable, tested Spring Boot 4.x backend exposing a single health endpoint.
- A MySQL configuration driven entirely by environment variables, with a
  test-only H2 database so tests never require a running MySQL server.
- A runnable React + Vite frontend with a responsive library landing page and a
  reusable, centralized API configuration.
- Root project documentation (`README.md`) and this phase report.

No domain entities, authentication, CRUD operations, or library workflows were
implemented, as required by the Phase 1 scope.

---

## 2. Implementation Details

### 2.1 Version selection and compatibility verification

Before writing any configuration, the following were verified against Maven
Central and the npm registry:

- **Spring Boot 4.1.1** (latest stable 4.x line) and **Spring Framework 7.0.9**.
  Verified `spring-boot-starter-parent:4.1.1` and all required starters resolve.
- **Java 21** is supported by Spring Boot 4.x (baseline Java 17), so no downgrade
  was necessary.
- Spring Boot 4 **modularisation** changes were applied:
  - `spring-boot-starter-web` is deprecated; the recommended
    `spring-boot-starter-webmvc` was used instead.
  - `@AutoConfigureMockMvc` moved to the `spring-boot-webmvc-test` module
    package `org.springframework.boot.webmvc.test.autoconfigure`; the companion
    starter `spring-boot-starter-webmvc-test` was added in test scope.
- Managed dependency versions confirmed in `spring-boot-dependencies:4.1.1`:
  Lombok `1.18.46`, H2 `2.4.240`, `mysql-connector-j` `9.7.0`,
  `jakarta.validation` `3.1.1`.
- Frontend versions confirmed mutually compatible: Vite `8.3.4` requires Node
  `^20.19.0 || >=22.12.0`; `@vitejs/plugin-react@6.1.2` peer-requires Vite
  `^8.0.0`; React Router DOM `7.18.4` requires React `>=18`; React `19.3.0`.

### 2.2 Backend

- Maven project `com.smartlibrary:smart-library-backend:0.1.0`, inheriting from
  `spring-boot-starter-parent:4.1.1`, compiled for Java 21.
- `spring.application.name=smart-library`, `server.port=8080`.
- `GET /api/v1/health` implemented in `HealthController`, returning a JSON
  `HealthResponse` record (`status`, `service`, `message`, `timestamp`).
- MySQL datasource configured with `${DB_URL}`, `${DB_USERNAME}`,
  `${DB_PASSWORD}` placeholders and safe local defaults (no real credentials).
- Hibernate schema behavior is configurable via `${DB_DDL_AUTO:update}`.
  `update` is documented as local-development only; production must use
  controlled migrations.
- Test-only H2 configuration in `src/test/resources/application.properties`
  (H2 runs in MySQL compatibility mode). H2 is a `test`-scoped dependency and
  does not replace MySQL at runtime.
- Package structure prepared for future phases (`config`, `controller`, `dto`,
  `entity`, `enums`, `exception`, `mapper`, `repository`, `security`, `service`).
  Empty packages use `.gitkeep` placeholders rather than empty Java classes.
- No JWT, Spring Security, entities, CRUD, or workflows were added.

### 2.3 Frontend

- React 19 + Vite 8 + JavaScript, using React Router DOM 7 and Axios.
- Responsive landing page: sticky navigation bar, hero section with a
  visual-only book-search input, feature-card grid, call-to-action band, and
  footer.
- Placeholder Login and Register pages/routes exist but contain no
  authentication logic.
- Reusable API configuration in `src/api/client.js`: an Axios instance whose
  base URL is read from `VITE_API_BASE_URL`, defaulting to
  `http://localhost:8080/api/v1`. No API URLs are hardcoded in components.
- The landing page is composed from focused components; `App.jsx` only delegates
  to the router.

---

## 3. Files Created, Modified, or Deleted

Both `backend/` and `frontend/` existed as **empty** directories before this
phase. **No existing files were modified or deleted.**

### Created — Backend

| File | Purpose |
| ---- | ------- |
| `backend/pom.xml` | Maven build, Spring Boot 4.1.1 parent, dependencies |
| `backend/src/main/java/com/smartlibrary/SmartLibraryApplication.java` | Spring Boot entry point |
| `backend/src/main/java/com/smartlibrary/controller/HealthController.java` | `GET /api/v1/health` |
| `backend/src/main/java/com/smartlibrary/dto/HealthResponse.java` | Health response record |
| `backend/src/main/resources/application.properties` | App + MySQL + Hibernate config |
| `backend/src/main/java/com/smartlibrary/{config,entity,enums,exception,mapper,repository,security,service}/.gitkeep` | Package placeholders for later phases |
| `backend/src/test/resources/application.properties` | Test-only H2 configuration |
| `backend/src/test/java/com/smartlibrary/SmartLibraryApplicationTests.java` | Application context test |
| `backend/src/test/java/com/smartlibrary/controller/HealthControllerTest.java` | MockMvc endpoint test |
| `backend/src/test/java/com/smartlibrary/controller/HealthEndpointHttpTest.java` | Real HTTP endpoint test (embedded server) |

### Created — Frontend

| File | Purpose |
| ---- | ------- |
| `frontend/package.json` | Dependencies and scripts |
| `frontend/vite.config.js` | Vite + React plugin config |
| `frontend/index.html` | HTML entry, title "Smart Library" |
| `frontend/.env.example` | Safe example for `VITE_API_BASE_URL` |
| `frontend/src/main.jsx` | React root + `BrowserRouter` |
| `frontend/src/App.jsx` | Delegates to `AppRoutes` |
| `frontend/src/index.css` | Responsive design system and styles |
| `frontend/src/api/client.js` | Central Axios API client |
| `frontend/src/assets/logo.svg` | Brand logo |
| `frontend/src/components/Navbar.jsx` | Navigation bar |
| `frontend/src/components/Footer.jsx` | Footer |
| `frontend/src/components/Hero.jsx` | Hero section |
| `frontend/src/components/BookSearch.jsx` | Visual-only search input |
| `frontend/src/components/FeatureSection.jsx` | Feature cards section |
| `frontend/src/components/FeatureCard.jsx` | Single feature card |
| `frontend/src/layouts/Layout.jsx` | Shared layout (navbar + outlet + footer) |
| `frontend/src/pages/HomePage.jsx` | Landing page |
| `frontend/src/pages/LoginPage.jsx` | Login placeholder |
| `frontend/src/pages/RegisterPage.jsx` | Register placeholder |
| `frontend/src/routes/AppRoutes.jsx` | Route definitions |

### Created — Root

| File | Purpose |
| ---- | ------- |
| `.gitignore` | Ignores build output, `node_modules`, env files, IDE/OS files |
| `README.md` | Project overview and run instructions |
| `docs/PHASE-1-REPORT.md` | This report |

---

## 4. Dependencies and Configuration

### 4.1 Backend dependencies (`backend/pom.xml`)

| Dependency | Scope | Reason |
| ---------- | ----- | ------ |
| `spring-boot-starter-webmvc` | compile | Spring Web MVC (Boot 4 recommended starter) |
| `spring-boot-starter-data-jpa` | compile | Spring Data JPA |
| `spring-boot-starter-validation` | compile | Bean Validation |
| `com.mysql:mysql-connector-j` | runtime | MySQL 8 driver |
| `org.projectlombok:lombok` | optional | Managed by Boot; used in later phases |
| `com.h2database:h2` | test | Test-only in-memory database |
| `spring-boot-starter-test` | test | JUnit 5, AssertJ, Mockito |
| `spring-boot-starter-webmvc-test` | test | Boot 4 MockMvc test support |
| `spring-boot-maven-plugin` | build | Repackaged executable jar |

### 4.2 Backend configuration (`application.properties`)

```
spring.application.name=smart-library
server.port=8080

spring.datasource.url=${DB_URL:jdbc:mysql://localhost:3306/smart_library?...}
spring.datasource.username=${DB_USERNAME:smart_library}
spring.datasource.password=${DB_PASSWORD:}
spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver

spring.jpa.open-in-view=false
spring.jpa.hibernate.ddl-auto=${DB_DDL_AUTO:update}
```

Test-only (`src/test/resources/application.properties`) points the datasource at
H2 in MySQL mode (`jdbc:h2:mem:smart_library_test;MODE=MySQL;...`) with
`ddl-auto=none`.

### 4.3 Frontend dependencies (`frontend/package.json`)

Dependencies: `react@^19.3.0`, `react-dom@^19.3.0`, `react-router-dom@^7.18.4`,
`axios@^1.20.0`.
Dev dependencies: `vite@^8.3.4`, `@vitejs/plugin-react@^6.1.2`.
Scripts: `dev`, `build`, `preview`.

---

## 5. Exact Verification Commands and Results

Environment used:

- Java `21.0.12`, Maven `3.9.16`, Node `v24.17.0`, npm `11.13.0`.

### 5.1 Backend build and tests

```powershell
mvn -f backend/pom.xml clean verify
```

Observed result:

```
[INFO] Building smart-library 0.1.0
:: Spring Boot ::                (v4.1.1)
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- HealthControllerTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- HealthEndpointHttpTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- SmartLibraryApplicationTests
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
[INFO] Building jar: .../target/smart-library-backend-0.1.0.jar
[INFO] BUILD SUCCESS
```

- Compilation succeeded.
- All 3 tests passed with **no MySQL server required** (H2 test-only config).
- `HealthEndpointHttpTest` additionally starts an **embedded Tomcat on a random
  port** and performs a real HTTP `GET /api/v1/health`, asserting HTTP 200,
  `application/json`, and the expected JSON body.

### 5.2 Frontend install

```powershell
npm --prefix frontend install
```

Observed result:

```
added 50 packages in 14s
```

### 5.3 Frontend production build

```powershell
npm --prefix frontend run build
```

Observed result:

```
vite v8.3.4 building client environment for production...
✓ 36 modules transformed.
dist/index.html                   0.53 kB │ gzip:  0.32 kB
dist/assets/index-Doenee02.css    6.73 kB │ gzip:  2.03 kB
dist/assets/index-Dbhru8B1.js   268.99 kB │ gzip: 84.84 kB
✓ built in 224ms
```

---

## 6. API and Database Changes

### API

| Method | Path | Response |
| ------ | ---- | -------- |
| GET | `/api/v1/health` | `200 OK` JSON `HealthResponse` |

Example body:

```json
{
  "status": "UP",
  "service": "smart-library",
  "message": "Smart Library backend is running",
  "timestamp": "2026-10-12T10:15:30.123456789Z"
}
```

### Database

- No entities, tables, or migrations were introduced in Phase 1.
- MySQL connectivity is configured via environment variables only.
- `spring.jpa.hibernate.ddl-auto` is environment-configurable; defaults to
  `update` for local development (production must use migrations).
- Tests use in-memory H2 in MySQL compatibility mode.

---

## 7. Outstanding Issues

1. **Full runtime boot against MySQL was not executed.** A MySQL server was
   detected on `localhost:3306`, but no valid credentials were available in this
   environment, and no credentials were guessed or created. The application
   context and the health endpoint were instead verified at runtime against
   test-only H2, including a real HTTP request. Running against MySQL requires
   setting `DB_USERNAME`/`DB_PASSWORD` and creating the `smart_library` database.
2. **Spring Boot 4 modularisation** required `spring-boot-starter-webmvc` (as
   `spring-boot-starter-web` is deprecated) and `spring-boot-starter-webmvc-test`
   for MockMvc auto-configuration. This is documented, not a defect.
3. **Lombok is declared but unused** in Phase 1 because no model classes exist.
   It is included for later phases and verified compatible; it is `optional` so
   it does not leak onto consumers' classpaths.
4. **Placeholder links** in the navbar and footer use `#`, and the Login/Register
   pages are placeholders by design.

No unresolved compile, test, or build issues remain.

---

## 8. Acceptance Criteria Checklist

| # | Criterion | Status | Evidence |
| - | --------- | ------ | -------- |
| 1 | Spring Boot backend compiles | ✅ | `mvn clean verify` → BUILD SUCCESS |
| 2 | Health endpoint implemented and tested | ✅ | `HealthControllerTest`, `HealthEndpointHttpTest` (3 tests pass) |
| 3 | Application context test passes | ✅ | `SmartLibraryApplicationTests.contextLoads()` passes |
| 4 | Backend tests run without external MySQL | ✅ | H2 test-only config; all tests pass without MySQL |
| 5 | React frontend installs and builds | ✅ | `npm install` (50 packages) + `npm run build` (36 modules) |
| 6 | MySQL configuration uses environment variables | ✅ | `${DB_URL}`, `${DB_USERNAME}`, `${DB_PASSWORD}` |
| 7 | README.md and docs/PHASE-1-REPORT.md complete | ✅ | This file and `README.md` |
| 8 | Actual results and outstanding issues reported | ✅ | Sections 5 and 7 |

---

## 9. Final Assessment and Recommended Next Phase

**Assessment:** Phase 1 is complete and all acceptance criteria are met. The
backend compiles, the health endpoint is verified both through MockMvc and a real
HTTP request against an embedded server, and all tests pass without a MySQL
server. The frontend installs and produces a production build. The project is a
clean, minimal, and extensible foundation.

**Recommended Phase 2:** Introduce the persistence and domain layer —
foundational JPA entities (e.g. `Book`, `Member`, `Loan`), repositories,
database migrations (Flyway or Liquibase) to replace `ddl-auto=update`, and the
first read-only REST endpoints with DTOs, mappers, validation, and a consistent
exception-handling strategy. Authentication and full CRUD workflows should
continue to be deferred to a later phase.

> Per instructions, work stops here. Phase 2 will not begin without explicit
> approval.
