# SLS Office Workspace

This is an office-management platform for a Chartered Accountants firm. It covers:

- Daily work planning and time tracking
- Individual (to-do) and recurring compliance work
- Client onboarding, portals and document exchange
- People (HR), attendance, appraisals and recruitment
- Finance, billing and collections
- Drafting, reports, data exchange and administration

## First-time setup

1. **Neon:** create a project, keep `main` as production later, create a branch named `dev`, and copy its two connection strings:
   - pooled (`-pooler` host) → `DATABASE_URL`
   - direct (no `-pooler`) → `DIRECT_URL`
   Both need `?sslmode=require`.
2. **Backend env:** copy `backend/.env.example` to `backend/.env` and fill `DATABASE_URL`, `DIRECT_URL`, and change `SESSION_SECRET`. Keep `dev` only; `ALLOW_DB_RESET=true` is for local dev.
3. **Frontend env:** copy `frontend/.env.example` to `frontend/.env` (`VITE_API_URL=http://localhost:4000/api/v1`).
4. **Install:** `npm run install:all` (from repo root; also installs root `concurrently`).
5. **Migrate:** `npm run db:migrate` (runs through `DIRECT_URL` via `backend/prisma.config.ts`).
6. **Seed:** `npm run db:seed` (default `app_settings` rows only in Phase 0).
7. **Run:** `npm run dev` → backend http://localhost:4000, frontend http://localhost:5173.

## Root commands

| Command | What it does |
|---|---|
| `npm run install:all` | `npm install` in backend, frontend, and root |
| `npm run dev` | Backend (4000) + frontend (5173) together |
| `npm run typecheck` | `tsc` check for both folders |
| `npm run build` | Production build of both folders |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | Seed |
| `npm run db:studio` | Prisma Studio |
| `npm run db:reset` | Wipe dev DB, re-migrate, re-seed — **refuses unless `ALLOW_DB_RESET=true` and `NODE_ENV` is not `production`** |

## Backend notes

- Prisma 7: CLI reads `DIRECT_URL` from `backend/prisma.config.ts`; the app connects with the pooled `DATABASE_URL` through `@prisma/adapter-pg` in `src/lib/db.ts`.
- Health: `GET /api/v1/health` checks the DB and returns `{ data: { status, database, ... } }`.
- Helpers in `backend/src/lib/`: `db`, `audit` (`writeAudit(tx, …)`), `counters`, `permissions` (`authorize(action)`), `storage` (local disk provider), `time` (UTC storage / IST display), `pagination`, `mailer` (stub), `logger`.
- Module pattern: `backend/src/modules/<module>/<module>.routes.ts` + `<module>.service.ts` (routes never call Prisma directly).
