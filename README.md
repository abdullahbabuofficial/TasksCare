# TaskCare (EarnTask Pro)

A micro-task earning platform where users complete tasks for crypto/fiat rewards. Agents post tasks and review submissions; admins moderate the platform. Built with Vite 6 + React 18 + TypeScript 5.8, Tailwind CSS 4, Radix UI, and Supabase.

> **Status:** polished demo with partial Supabase backend. See [`PRODUCTION_READINESS_PLAN.md`](./PRODUCTION_READINESS_PLAN.md) for the live roadmap to launch and [`CODE_QUALITY_AUDIT.md`](./CODE_QUALITY_AUDIT.md) for the latest code-health pass. Historical status reports live in [`docs/history/`](./docs/history/).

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

### Supabase CLI (link + migrations)

Use this to apply `supabase/migrations/` to the hosted project. **Never paste access tokens into the repo, git, or Cursor chat** — only into your own terminal (or a hidden prompt below).

1. Create an access token: [Account → Access Tokens](https://supabase.com/dashboard/account/tokens).
2. From the repo root, either:

```bash
export SUPABASE_ACCESS_TOKEN='your-token'   # only in your local shell
npm run supabase:sync
```

Or run the script directly so it can **prompt for the token with hidden input** (works when stdin is a TTY; `npm run` may not show the prompt):

```bash
bash scripts/supabase-link-and-push.sh
```

Or step by step: `npm run supabase:login` → `npm run supabase:link` → `npm run supabase:db:push`.

To skip the database password prompt on `link`, set `SUPABASE_DB_PASSWORD` locally (same rules: never commit, never paste into chat).

If `link` asks for a password, use **Project Settings → Database** (not the anon key). Override the project ref with `SUPABASE_PROJECT_REF` when calling `bash scripts/supabase-link-and-push.sh` (default is `zrkulovinrubcegrnxwv`).

If you see **`password authentication failed`** / **`SQLSTATE 28P01`** against `pooler.supabase.com`, the CLI password may be wrong **or** the pooler path is rejecting it. Confirm the password with **Database Settings → Reset database password** (then update your local `export`). Retry with a **direct** connection: `export SUPABASE_LINK_SKIP_POOLER=1` before `bash scripts/supabase-link-and-push.sh`. Keep `supabase/config.toml` **`[db] major_version`** aligned with the dashboard (this repo uses **17** for project `zrkulovinrubcegrnxwv`).

### Cloudflare Pages (two projects: Public + Admin)

Deploy the **same SPA** to **two** Pages projects. Default project names: **`taskscare-web`** (public) and **`taskscare-admin`** (admin). Override with **`CLOUDFLARE_PAGES_PROJECT_PUBLIC`** / **`CLOUDFLARE_PAGES_PROJECT_ADMIN`** if you already created different names.

1. **Authenticate:** `npx wrangler login` (browser) or set **`CLOUDFLARE_API_TOKEN`** for CI (token needs **Account → Cloudflare Pages → Edit**).
2. **Multiple Cloudflare accounts:** set **`CLOUDFLARE_ACCOUNT_ID`** to the account that owns **taskscare.com** (copy from `npx wrangler whoami`). Otherwise `pages project create` / `deploy` may fail in non-interactive mode.
3. **Preflight:** `npm run cf:pages:verify` (checks `wrangler whoami`, typecheck, both builds, `_redirects`).
4. **Create projects once:** `npm run cf:pages:bootstrap`.
5. **Build + upload:** `npm run cf:pages:deploy` (or `cf:pages:deploy:public` / `cf:pages:deploy:admin` separately).

#### Custom domains (taskscare.com + admin.taskscare.com)

Use the Cloudflare dashboard (DNS zone **taskscare.com** must be on Cloudflare).

| Pages project (default name) | Custom domain | Where |
|------------------------------|---------------|--------|
| `taskscare-web` | `taskscare.com` (and optional `www.taskscare.com`) | Workers & Pages → **taskscare-web** → Custom domains → Add |
| `taskscare-admin` | `admin.taskscare.com` | Workers & Pages → **taskscare-admin** → Custom domains → Add |

Cloudflare issues certificates automatically. For the **apex** (`taskscare.com`), follow the wizard (often CNAME flattening / proxied record to your `*.pages.dev` target).

#### Environment variables

**Direct upload (`npm run cf:pages:deploy`):** The script loads **`.env`** then **`.env.local`** before `vite build`, so the same Supabase keys as local dev are baked into the static files. Keep those files current (anon key must match **Project Settings → API**).

**Git-connected Pages (build on Cloudflare):** In each project → **Settings → Environment variables** (Production / Preview), set at least:

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_USE_SUPABASE_DATA=true`
- **`VITE_PUBLIC_SITE_URL`:** Use the **main user site** origin on **both** projects (e.g. `https://www.taskscare.com`). This value powers referral links, canonical URL, and redirecting non-admins off the admin host — it must **not** be the admin subdomain.
- Optional: **`VITE_ADMIN_SUBDOMAIN`** — comma-separated admin hostnames if not using the defaults (`admin.taskscare.com`, `admin.taskscare.local`).
- Do **not** set `VITE_BASE_PATH` unless you deploy under a subpath (default `/` for these hosts).

Redeploy after changing vars (`npm run cf:pages:deploy` or trigger a new deployment in the dashboard).

#### Supabase & Edge (avoid “works on pages.dev, breaks on custom domain”)

- **Supabase Auth → URL configuration:** add **Site URL** / **Redirect URLs** for `https://taskscare.com`, `https://admin.taskscare.com`, and `https://www.taskscare.com` if you use `www`.
- **Edge function `CORS_ALLOWED_ORIGINS`:** include the same origins (comma-separated), e.g. `https://taskscare.com,https://www.taskscare.com,https://admin.taskscare.com`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build → `dist/` |
| `npm run build:admin` | Typecheck + production build → `Build Frontend/Admin/` (same SPA; use for admin deploy target) |
| `npm run build:public` | Typecheck + production build → `Build Frontend/Public/` (users + agents deploy target) |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | ESLint over `src/` |
| `npm run format` | Prettier write across the repo |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Hand-rolled smoke (`scripts/e2e-smoke.mjs`) |
| `npm run test:e2e:playwright` | Playwright suite (`e2e/`) |
| `npm run edge:deploy` | Deploy the OTP edge function via the Supabase CLI |
| `npm run edge:deploy:api` | Same, via the Supabase Management API (uses `SUPABASE_ACCESS_TOKEN`) |
| `npm run supabase:login` | `supabase login` (browser or use `login --token` with env var) |
| `npm run supabase:link` | Link working tree to project `zrkulovinrubcegrnxwv` |
| `npm run supabase:db:push` | Push pending migrations to the linked remote DB |
| `npm run supabase:sync` | Non-interactive path: token login (if set) → link → `db push` |
| `npm run cf:pages:verify` | `wrangler whoami` + typecheck + both builds + check `_redirects` |
| `npm run cf:pages:bootstrap` | Create two Cloudflare Pages projects (wrangler; run once) |
| `npm run cf:pages:deploy` | Build Public + Admin folders and `wrangler pages deploy` both |
| `npm run cf:pages:deploy:public` | Build + deploy only `Build Frontend/Public` |
| `npm run cf:pages:deploy:admin` | Build + deploy only `Build Frontend/Admin` |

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

Supabase migrations → `npm run supabase:db:push` (after `supabase:link`), or run SQL from `supabase/migrations/` in the dashboard. See **Supabase CLI** above.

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

