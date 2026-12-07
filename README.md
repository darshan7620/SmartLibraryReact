# Smart Library

A frontend-only Library Management System built with React. The application runs entirely in the browser and stores data in browser Local Storage (no Spring Boot backend, no database server, and no external API required).

## Technology stack

- React 19
- Vite 8
- React Router 7
- Vitest + React Testing Library (tests)
- ESLint (linting)

## Project structure

```text
SmartLibrary/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── api/            # Local adapters (preserve UI-facing contracts)
│   │   ├── auth/           # Auth context and route guards
│   │   ├── components/     # Reusable UI components
│   │   ├── hooks/          # Shared hooks
│   │   ├── layouts/        # App/dashboard layouts
│   │   ├── lib/            # Errors, validation, dates, money, password helpers
│   │   ├── pages/          # Public, member, librarian, and admin pages
│   │   ├── repositories/   # LocalStorage data access/validation
│   │   ├── routes/         # Route definitions
│   │   ├── services/       # Business logic (localStorage-backed)
│   │   ├── storage/        # LocalStorage DB, schema, seed, session
│   │   ├── test/           # Test utilities
│   │   ├── utils/          # Formatting/error helpers
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── docs/                   # Historical migration/phase documentation
├── package.json            # Root scripts (delegates to frontend)
├── README.md
└── PHASE-*-*.md            # Migration audit/completion reports
```

## Prerequisites

- Node.js 20.19+ (Node 22+ recommended)
- npm

No Java, JDK, Maven, MySQL, or database server is required.

## Install

From the repository root:

```powershell
npm --prefix frontend install
```

## Run (development)

From the repository root:

```powershell
npm run dev:all
```

This starts the Vite dev server (frontend) and prints a local URL (usually `http://localhost:5173`).

You can also run frontend scripts directly:

```powershell
npm --prefix frontend run dev
npm --prefix frontend run build
npm --prefix frontend run test
npm --prefix frontend run lint
```

## Demo accounts

The app seeds demo data into Local Storage on first run (development/demo dataset). Use:

| Role | Email | Password |
|---|---|---|
| Admin | `demo.admin@example.com` | `Demo123!` |
| Librarian | `demo.librarian1@example.com` | `Demo123!` |
| Librarian | `demo.librarian2@example.com` | `Demo123!` |
| Member | `demo.member01@example.com` | `Demo123!` |

Additional demo member accounts also exist (`demo.member02@example.com` through `demo.member12@example.com`) with the same password.

## LocalStorage persistence

- Application data is stored in browser Local Storage under the app's storage keys (including the main DB document and session key).
- Data persists across page refreshes in the same browser/profile.
- First load initializes the Local Storage schema and seeds demo data.
- Clearing browser site data / Local Storage resets the app to a fresh seeded state.

## Available features

- Role-based login/logout and protected routes (Admin, Librarian, Member)
- Admin dashboard with locally computed library statistics
- Librarian dashboard/console
- Member dashboard
- Book/category/copy management (staff)
- User/member management (admin/staff flows as implemented)
- Book requests (member request, staff review/approve/reject)
- Loan issue and return workflows
- Overdue/fine calculation during returns
- Fine listing and pay/waive actions
- Reservations (create/cancel/ready/fulfill as implemented)
- LocalStorage-backed persistence and demo seed data

## Browser storage limitations

- Local Storage is limited by browser quota (typically a few MB per origin).
- Data is stored per browser/profile/device and does **not** sync across devices.
- Clearing browser storage removes the app data.
- Browser-stored data can be inspected/modified by users with developer tools; client-side role checks are usability guards, not production-grade security.
- This frontend-only mode is suitable for demos/local use, not multi-user production deployments.

## Migration notes

This repository was migrated in phases from a Spring Boot + MySQL stack to a frontend-only Local Storage architecture. Phase reports (`PHASE-*.md`) and `docs/` contain the migration history and audit evidence.
