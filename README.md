# TaskCare (EarnTask Pro)

A micro-task earning platform where users complete tasks for crypto/fiat rewards. Agents post tasks and review submissions; admins moderate the platform. Built with Vite 6 + React 18 + TypeScript 5.8, Tailwind CSS 4, Radix UI, and Supabase.

> **Status:** polished demo with partial Supabase backend. Core user reads are Supabase-backed when `VITE_USE_SUPABASE_DATA=true`, and user notifications + task proof submissions now persist via Supabase writes. See [`PRODUCTION_READINESS_PLAN.md`](./PRODUCTION_READINESS_PLAN.md) for the live roadmap to launch and [`CODE_QUALITY_AUDIT.md`](./CODE_QUALITY_AUDIT.md) for the latest code-health pass. Historical status reports live in [`docs/history/`](./docs/history/).

## Features

- **Multi-role platform** — separate dashboards for users, agents, and admins
- **Task marketplace** — browse, complete, and submit proof for micro-tasks (social, survey, review, video, etc.)
- **Crypto/fiat rewards** — earnings in USD with BDT toggle; withdrawal to wallet or bank
- **Referral system** — multi-level referral commissions tracked in real time
- **Supabase backend** — Postgres + Row-Level Security, Auth (email OTP via Resend), Storage, Edge Functions
- **Admin controls** — user management, fraud alerts, announcements, system logs, transaction oversight
- **Dark/light theme** — Tailwind CSS 4 with full theming support
- **Type-safe & tested** — TypeScript strict mode, Vitest unit tests, Playwright e2e

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite 6, React 18, TypeScript 5.8 (strict) |
| Styling | Tailwind CSS 4, Radix UI primitives, lucide-react |
| Charts / Animation | recharts, motion |
| Forms / Notifications | react-hook-form, sonner |
| Backend | Supabase (Postgres + Auth + Storage + Edge Functions) |
| Edge Functions | Hono on Deno (email OTP via Resend) |
| Tests | Vitest + @testing-library, Playwright e2e |
| Hosting | Vercel (frontend) + Supabase |
| Email | Resend, sender `TaskCare <noreply@taskscare.com>` |

## Getting Started

### Prerequisites

- Node.js ≥ 18
- npm ≥ 9 (or pnpm)
- A Supabase project (free tier works for development)

### Install

```bash
git clone https://github.com/<your-org>/TasksCare.git
cd TasksCare
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in the required values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | yes | Your Supabase project URL (e.g. `https://xxxx.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | yes | Public anon JWT from Supabase dashboard |
| `VITE_USE_SUPABASE_DATA` | optional | Set to `"true"` to use real Supabase data instead of mock data |
| `VITE_PUBLIC_SITE_URL` | optional | Canonical URL written to `<link rel=canonical>` |
| `VITE_ENABLE_DEMO_TOOLS` | optional | `"true"` to expose demo tools in non-dev builds (do **not** set in prod) |

Edge function secrets (set via Supabase Dashboard → Edge Functions → Secrets):

| Secret | Required | Notes |
|---|---|---|
| `RESEND_API_KEY` | yes | From [resend.com/api-keys](https://resend.com/api-keys) |
| `EMAIL_FROM` | optional | Defaults to `TaskCare <noreply@taskscare.com>` |
| `CORS_ALLOWED_ORIGINS` | yes in prod | Comma-separated allowed origins (e.g. `https://taskscare.com,https://www.taskscare.com`). If unset in a deployed edge environment the function **refuses all origins** (fail-closed). Only falls back to `*` in local dev. |
| `OTP_HMAC_SECRET` | yes in prod | Cryptographically random secret used to HMAC-SHA256 OTP codes before storage. Must be set in production — omitting it in a deployed edge environment causes the function to throw at startup. |

### Dev Server

```bash
npm run dev
```

Opens on `http://127.0.0.1:5173`. Demo tools (role switcher, audit tracker) are visible in dev mode.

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

## Deployment

Frontend → Vercel (`vercel.json` is in the repo). Set the env vars above. CI (`.github/workflows/ci.yml`) runs lint + typecheck + test + build + e2e on push/PR.

Edge function → `npm run edge:deploy` (CLI) or `npm run edge:deploy:api` (Management API). Set the secrets above in the Supabase dashboard before the first deploy.

Supabase migrations → `supabase db push` against the project, or run the SQL files in `supabase/migrations/` from the dashboard.

## Roadmap

Live tracker is in the in-app TaskList (the `[P0]…[P6]` items). Plan reference: [`PRODUCTION_READINESS_PLAN.md`](./PRODUCTION_READINESS_PLAN.md). Quality reference: [`CODE_QUALITY_AUDIT.md`](./CODE_QUALITY_AUDIT.md).

## Note on the package name

`package.json` is currently named `@figma/my-make-file` (artefact of the original scaffold). It is private, so the name is cosmetic. Renaming is deferred until pre-launch to avoid disturbing CI caches and lockfiles.

## Contributing

1. Fork the repo and create a feature branch from `main`.
2. Run `npm install` and `npm run dev` to verify the dev server starts.
3. Make your changes, following the existing TypeScript strict-mode conventions.
4. Run `npm run typecheck && npm run lint && npm test` before opening a PR.
5. Open a pull request with a clear description of the change and any relevant issue numbers.

Please keep PRs focused — one feature or fix per PR. For significant changes, open an issue first to discuss the approach.

## License

MIT © TaskCare contributors
