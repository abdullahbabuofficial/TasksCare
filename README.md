# TasksCare

TasksCare is a production microtask platform for earning, campaign creation, agent operations, and admin moderation.

Users complete tasks and earn wallet rewards. Agents are upgraded users with extra business capabilities such as task creation, campaign budgets, recharge/deposit history, submission review for their own tasks, custom commissions, and salary/reward settings. Admins operate the platform, while the locked Super Admin controls sensitive role templates and platform-level access rules.

## Live Sites

| Surface | URL |
|---|---|
| Public frontend | `https://taskscare.com` |
| Public frontend alias | `https://www.taskscare.com` |
| Alternate public domain | `https://tasks.care` |
| Admin frontend | `https://admin.taskscare.com` |
| Cloudflare Pages public project | `taskscare-frontend` |
| Cloudflare Pages admin project | `taskscare-admin` |
| Supabase project ref | `zrkulovinrubcegrnxwv` |

Latest launch notes are in [docs/LAUNCH_STATUS_2026-04-29.md](./docs/LAUNCH_STATUS_2026-04-29.md).

## What The App Does

- Public registration with custom OTP email verification through Supabase Edge Functions and Resend.
- Password sign-in, session restore, logout, suspended-account enforcement, and role-based app shells.
- User task marketplace, task proof submission, wallet, withdrawal, referral, notification, profile, KYC, activity, and leaderboard screens.
- Agent upgrade flow where public Agent signup creates a normal user plus an admin-reviewable upgrade request.
- Agent tools for campaign/task creation, deposits, wallet, reporting, submission review, and future business settings.
- Admin clean routes on `admin.taskscare.com`, including users, agents, tasks, submissions, KYC review, deposits, withdrawals, transactions, wallet adjustments, referrals, fraud, announcements, broadcast, currency, permissions, reports, system logs, and settings.
- Role and capability templates where Agent is treated as an upgraded User, not a separate account family.
- Per-user access controls for suspended login, withdrawals disabled, tasks disabled, and restriction notes.
- Super Admin guardrails for protected role templates, Super Admin profile protection, wallet changes, KYC state, and direct sensitive profile updates.
- CSV exports for key admin tables with audit logging.
- In-app and email admin broadcast. Push and SMS are intentionally provider-gated until those providers are configured.
- Super Admin system console for server info, DB health, secret presence, and write-only third-party credential rotation.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript 5.8, Vite 6 |
| Styling | Tailwind CSS 4, Radix UI primitives, lucide-react |
| State and data | React context plus Supabase client helpers |
| Backend | Supabase Auth, PostgreSQL, RLS, Storage, Edge Functions |
| Edge runtime | Deno, Hono, Resend email |
| Tests | Vitest, Playwright, custom smoke tests |
| Deployment | Cloudflare Pages for public/admin frontends, Supabase Edge Functions |

## Repository Layout

```text
TasksCare/
├── .github/workflows/       # CI and deployment workflows
├── capacitor.config.ts      # Capacitor: webDir dist, Android under mobile/android
├── docs/                    # Current architecture and launch notes
├── e2e/                     # Playwright tests
├── mobile/                  # Android shell docs; Gradle project in mobile/android
├── scripts/                 # Deploy, smoke, and Supabase helper scripts
├── src/
│   ├── app/                 # React shell, contexts, components, and pages
│   └── lib/                 # Supabase clients, API helpers, models, utilities
├── supabase/
│   ├── functions/           # Supabase Edge Function source
│   └── migrations/          # PostgreSQL migrations
└── utils/                   # Supabase utility helpers
```

## Android app (Capacitor)

The same Vite bundle is wrapped with **Capacitor** for a Play Store–style APK. **Admin accounts are blocked on native** (web admin only); workers and agents can use the app.

```bash
npm run mobile:sync       # build:mobile + cap sync android
npm run mobile:open       # Android Studio
npm run mobile:apk:debug  # Gradle debug APK → mobile/TasksCare-debug.apk (needs SDK + JDK)
```

Full steps, signing, env notes, sideload path, and **FCM task push** setup: [mobile/README.md](./mobile/README.md).

## Local Setup

Use Node.js 18 or newer.

```bash
npm ci
cp .env.example .env
npm run dev
```

Default Vite dev URL:

```text
http://127.0.0.1:5173
```

For local split previews that match production host behavior:

```bash
npm run dev -- --host 0.0.0.0 --port 5180
npm run dev -- --host 0.0.0.0 --port 5181
```

Port `5180` behaves as the public frontend. Port `5181` behaves as the admin frontend.

## Environment Variables

Browser build variables:

| Variable | Required | Purpose |
|---|---:|---|
| `VITE_SUPABASE_URL` | yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | Supabase public anon key |
| `VITE_USE_SUPABASE_DATA` | prod yes | Set to `true` for real Supabase data |
| `VITE_PUBLIC_SITE_URL` | prod yes | Canonical public site origin |
| `VITE_ADMIN_SUBDOMAIN` | optional | Comma-separated admin hostnames |

Private local/CI variables:

| Variable | Purpose |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase CLI or Management API deploys |
| `SUPABASE_PROJECT_REF` | Supabase project ref override |
| `CLOUDFLARE_API_TOKEN` or `CF` | Cloudflare Pages deploys |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account selection when needed |
| `CLOUDFLARE_PAGES_PROJECT_PUBLIC` | Public Pages project, defaults to `taskscare-frontend` |
| `CLOUDFLARE_PAGES_PROJECT_ADMIN` | Admin Pages project, defaults to `taskscare-admin` |

Cloudflare Email Worker secrets:

| Secret | Required | Purpose |
|---|---:|---|
| `SUPABASE_URL` | yes | Supabase project URL used by the Email Worker |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-side mailbox insert and private storage upload |
| `MAILBOX_ALLOWED_RECIPIENTS` | recommended | Comma-separated inbound addresses, defaults to `contacts@taskscare.com,info@taskscare.com` |
| `MAILBOX_FORWARD_TO` | optional | Verified destination address for a forwarded operator copy |

Supabase Edge Function secrets:

| Secret | Required | Purpose |
|---|---:|---|
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-side admin operations |
| `RESEND_API_KEY` | yes | OTP and broadcast email delivery |
| `OTP_HMAC_SECRET` | yes | HMAC hashing for OTP codes |
| `EMAIL_FROM` | recommended | Verified sender, for example `TaskCare <noreply@taskscare.com>` |
| `CORS_ALLOWED_ORIGINS` | prod yes | Comma-separated frontend origins |
| `MANAGEMENT_API_TOKEN` | optional | Fine-grained Supabase Management API token with secrets read/write permissions. Enables Super Admin credential rotation. |

Never commit real `.env`, service-role, Resend, Cloudflare, or Supabase access-token values.

## Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npm run test:e2e:playwright
```

Supabase:

```bash
npm run supabase:link
npm run supabase:db:push
npx supabase@latest db lint --linked
npm run edge:deploy
```

Cloudflare Pages:

```bash
npm run cf:pages:deploy:public
npm run cf:pages:deploy:admin
```

Cloudflare Email Worker:

```bash
npm run typecheck:email-worker
npm run cf:email-worker:deploy
```

## Deployment Notes

- Public site deploys to the existing Cloudflare Pages project `taskscare-frontend`.
- Admin site deploys to the existing Cloudflare Pages project `taskscare-admin`.
- GitHub Actions workflow `Build and Deploy to Cloudflare Pages` deploys both projects automatically on every push to `main`.
- Pull requests from this repository create Cloudflare Pages preview deployments using branch `pr-<number>`.
- Manual deploys can be started from GitHub Actions with `workflow_dispatch`.
- Admin clean URLs are canonical, for example `/users`, `/tasks`, `/agents`, `/broadcast`, `/mailbox`, and `/system-logs`.
- Legacy admin URLs under `/app/admin/...` are normalized to the clean route where supported.
- Supabase Auth redirect URLs and Edge CORS origins must include production domains, Pages preview domains, and any local QA ports being used.
- The Edge function is deployed from `supabase/functions/make-server-83992acc`.
- The Email Worker is deployed from `cloudflare/email-worker`; route `contacts@taskscare.com` and `info@taskscare.com` to Worker `taskscare-mailbox-email` after the `taskscare.com` zone is verified in Cloudflare Email Routing.

GitHub deployment secrets:

| Secret | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` or `CF` | Required for Cloudflare Pages direct uploads. Needs Account -> Cloudflare Pages -> Edit. |
| `VITE_SUPABASE_URL` | Required production Supabase URL. |
| `VITE_SUPABASE_ANON_KEY` | Required production Supabase anon key. |
| `VITE_PUBLIC_SITE_URL` | Canonical public site URL. |
| `SUPABASE_ACCESS_TOKEN` | Optional Edge Function deploy token. |

GitHub deployment variables:

| Variable | Value |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account for the Pages projects. |
| `CLOUDFLARE_PAGES_PROJECT_PUBLIC` | `taskscare-frontend` |
| `CLOUDFLARE_PAGES_PROJECT_ADMIN` | `taskscare-admin` |
| `SUPABASE_PROJECT_REF` | `zrkulovinrubcegrnxwv` |

## Validation Baseline

Before pushing release changes, run:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npx supabase@latest db lint --linked
```

The latest production pass also smoke-tested:

- `https://taskscare.com/sign-in`
- `https://taskscare.com/sign-up`
- `https://taskscare.com/verify`
- `https://admin.taskscare.com/sign-in`
- `https://admin.taskscare.com/broadcast`

## Current Docs

- [INSTRUCTIONS.md](./INSTRUCTIONS.md) is the canonical contributor and AI-agent guide.
- [docs/LAUNCH_STATUS_2026-04-29.md](./docs/LAUNCH_STATUS_2026-04-29.md) records the final production-readiness pass.
- [docs/AUTH_MODEL.md](./docs/AUTH_MODEL.md) describes authentication architecture.
- [docs/EDGE_ARCHITECTURE.md](./docs/EDGE_ARCHITECTURE.md) describes the Supabase Edge Function architecture.
- [SECURITY.md](./SECURITY.md) explains vulnerability reporting.

Historical audits, stale TODOs, placeholder guidelines, and generated screenshots were removed so this repository only keeps current source-of-truth documentation.
