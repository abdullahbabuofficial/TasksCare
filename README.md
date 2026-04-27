# EarnTask Pro / TaskCare

Web app where users complete micro-tasks for cash, agents post tasks and review submissions, and admins moderate the platform. Currency is USD with a BDT toggle.

> **Status:** polished demo with partial Supabase backend. See [`PRODUCTION_READINESS_PLAN.md`](./PRODUCTION_READINESS_PLAN.md) for the live roadmap to launch and [`CODE_QUALITY_AUDIT.md`](./CODE_QUALITY_AUDIT.md) for the latest code-health pass. Historical status reports live in [`docs/history/`](./docs/history/).

## Stack

- **Frontend:** Vite 6, React 18, TypeScript 5.8 (strict), Tailwind 4, Radix UI primitives, lucide-react, recharts, motion, sonner, react-hook-form
- **Backend:** Supabase (Postgres + Auth + Storage + Edge Functions)
- **Edge functions:** Hono on Deno — `supabase/functions/make-server-83992acc/` handles email OTP via Resend
- **Tests:** Vitest + @testing-library, Playwright for e2e
- **Hosting:** Vercel (frontend) + Supabase project `zrkulovinrubcegrnxwv`
- **Email:** Resend, sender `TaskCare <noreply@taskscare.com>`

## Run locally

```bash
npm install
cp .env.example .env       # fill in VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev
```

Opens on `http://127.0.0.1:5173`. In dev mode, demo tools (role switcher, audit tracker, "skip to demo") are visible — gated behind `import.meta.env.DEV || VITE_ENABLE_DEMO_TOOLS=="true"`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | ESLint over `src/` |
| `npm run format` | Prettier write across the repo |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Hand-rolled smoke (`scripts/e2e-smoke.mjs`) |
| `npm run test:e2e:playwright` | Playwright suite (`e2e/`) |
| `npm run edge:deploy` | Deploy the OTP edge function via the Supabase CLI |
| `npm run edge:deploy:api` | Same, via the Supabase Management API (uses `SUPABASE_ACCESS_TOKEN`) |

## Environment variables

Frontend (Vite) — set in `.env` for local, in Vercel for prod:

| Var | Required? | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | yes | e.g. `https://zrkulovinrubcegrnxwv.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | yes | Public anon JWT or `sb_publishable_...` |
| `VITE_SUPABASE_PROJECT_ID` | optional | Used to derive the URL if `VITE_SUPABASE_URL` is unset |
| `VITE_USE_SUPABASE_DATA` | optional | `true` to use real PostgREST reads instead of mock data |
| `VITE_PUBLIC_SITE_URL` | optional | Canonical URL written to `<link rel=canonical>` |
| `VITE_ENABLE_DEMO_TOOLS` | optional | `true` to expose demo tools in non-dev builds (do **not** set in prod) |

Edge function secrets — set via Supabase Dashboard → Edge Functions → Secrets, or `supabase secrets set`:

| Secret | Required? | Notes |
|---|---|---|
| `RESEND_API_KEY` | yes | From [resend.com/api-keys](https://resend.com/api-keys) |
| `EMAIL_FROM` | optional | Defaults to `TaskCare <noreply@taskscare.com>` |
| `CORS_ALLOWED_ORIGINS` | yes in prod | Comma-separated list of allowed web origins; do **not** leave unset in production |

The frontend config (`src/lib/supabase/config.ts`) **fails closed** in production — a build will throw if `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` are missing. Dev builds fall back to documented defaults so a fresh clone can run `npm run dev` without ceremony.

## Repo layout

```
src/
  app/
    App.tsx                    # shell + activeTab routing (router migration pending)
    contexts/AppContext.tsx    # auth state machine + global app state
    pages/{auth,user,agent,admin}/   # 48 page files
    components/                # shared UI; shadcn-style primitives in components/ui/
    lib/mockData.ts            # demo data (to be removed page by page)
  lib/
    money.ts                   # USD <-> BDT conversion
    supabase/config.ts         # env-driven client config (fail-closed in prod)
    api/                       # remoteData / mappers / supabase client
supabase/
  migrations/                  # Postgres schema + RLS
  functions/make-server-83992acc/   # Hono OTP edge function
docs/
  PROJECT_AUDIT_2026.md        # project-level roadmap
  FRONTEND_UI_AUDIT_2026-04-27.md   # source of truth for frontend completeness
  BACKEND_CHECKLIST.md         # backend integration checklist
  EDGE_ARCHITECTURE.md         # PostgREST vs Edge function split
  history/                     # historical status reports
e2e/                           # Playwright specs
scripts/                       # e2e smoke + edge deploy helpers
```

## Deploy

Frontend → Vercel (`vercel.json` is in the repo). Set the env vars above. CI (`.github/workflows/ci.yml`) runs lint + typecheck + test + build + e2e on push/PR.

Edge function → `npm run edge:deploy` (CLI) or `npm run edge:deploy:api` (Management API). Set the secrets above in the Supabase dashboard before the first deploy.

Supabase migrations → `supabase db push` against the project, or run the SQL files in `supabase/migrations/` from the dashboard.

## Roadmap

Live tracker is in the in-app TaskList (the `[P0]…[P6]` items). Plan reference: [`PRODUCTION_READINESS_PLAN.md`](./PRODUCTION_READINESS_PLAN.md). Quality reference: [`CODE_QUALITY_AUDIT.md`](./CODE_QUALITY_AUDIT.md).

## Note on the package name

`package.json` is currently named `@figma/my-make-file` (artefact of the original scaffold). It is private, so the name is cosmetic. Renaming is deferred until pre-launch to avoid disturbing CI caches and lockfiles.
