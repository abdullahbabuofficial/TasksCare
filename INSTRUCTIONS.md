# TasksCare Instructions

## Intro

TasksCare is a production microtask earning platform. It has one React/Vite SPA codebase that serves both the public app and the admin app, backed by Supabase Auth, PostgreSQL with RLS, Storage, and Edge Functions.

The product model is:

- A User earns by completing tasks, submitting proofs, withdrawing funds, using referrals, and completing KYC.
- An Agent is an upgraded User with additional campaign/business capabilities. Agents can create tasks, recharge/deposit for task budgets, review submissions on their own campaigns, and receive custom commission/salary/reward settings.
- An Admin operates the platform.
- The Super Admin is the locked highest admin identity configured through `platform_settings.superAdminEmail`.

Agents and Users are the same account family. Keep `role = 'user' | 'agent' | 'admin'` for routing and compatibility, but design product behavior as User plus optional Agent capabilities.

**Consultant desk:** Support operators use a **separate** Vite SPA under `consultant-desk/frontend/` (not the main `src/app` bundle). Access is gated by `profiles.role` in `{ consultant, admin }` via Supabase Auth. It shares the same database, RLS, and support tables/RPCs as the main app. Local dev: `npm run consultant:dev` (port **5182**). Ticket deep links use the query parameter **`?ticket=<uuid>`** so a specific thread can be bookmarked or shared between operators. Test account: **`test@consultant.com`** after `npm run seed:test-accounts:auto` or `npm run seed:test-accounts` (see consultant README; do not commit passwords).

## Current Production Surfaces

| Surface | URL or project |
|---|---|
| Public domain | `https://taskscare.com` |
| Public alias | `https://www.taskscare.com` |
| Alternate public domain | `https://tasks.care` |
| Admin domain | `https://admin.taskscare.com` |
| Public Cloudflare Pages project | `taskscare-frontend` |
| Admin Cloudflare Pages project | `taskscare-admin` |
| Consultant desk Pages project | Deploy with `npm run cf:pages:deploy:consultant` (see `consultant-desk/frontend/README.md`) |
| Supabase project ref | `zrkulovinrubcegrnxwv` |

Do not publish credentials in documentation or commits. If an admin test account is needed, create or rotate it through the secure admin/Supabase path rather than writing passwords into the repo.

## Canonical Files

- `README.md`: public project overview, setup, commands, deployment, and current docs.
- `INSTRUCTIONS.md`: this contributor/agent operating guide.
- `AGENTS.md`: compatibility pointer for AI tooling.
- `consultant-desk/frontend/README.md`: consultant support desk SPA (separate Vite app, same Supabase project).
- `docs/LAUNCH_STATUS_2026-04-29.md`: launch-readiness status from the final production pass.
- `docs/AUTH_MODEL.md`: authentication model.
- `docs/EDGE_ARCHITECTURE.md`: Edge Function architecture.
- `SECURITY.md`: security reporting.

Do not recreate stale audit reports, duplicate TODO documents, or screenshot artifacts unless they are explicitly requested and clearly named as temporary artifacts.

## Project Structure

```text
src/app/App.tsx                 # SPA shell and route/tab rendering
src/app/contexts/AppContext.tsx # Auth/session state, shared data, refresh helpers
src/app/components/             # Shared UI and shell components
src/app/pages/auth/             # Splash, sign-in, sign-up, OTP, onboarding, KYC
src/app/pages/user/             # User earning/wallet/task/referral screens
src/app/pages/agent/            # Agent campaign, wallet, review, report screens
src/app/pages/admin/            # Admin operations screens
src/lib/api/                    # Supabase fetch/mutation/auth helpers
src/lib/models.ts               # Shared TypeScript model types
src/lib/siteUrl.ts              # Public/admin host detection
supabase/migrations/            # Database schema and RLS migrations
supabase/functions/             # Supabase Edge Function source
scripts/                        # Deployment and smoke-test helpers
```

## Local Development

Install dependencies:

```bash
npm ci
```

Create local env:

```bash
cp .env.example .env
```

Run the app:

```bash
npm run dev
```

Useful local split-mode preview:

```bash
npm run dev -- --host 0.0.0.0 --port 5180
npm run dev -- --host 0.0.0.0 --port 5181
```

Port `5180` is treated as public. Port `5181` is treated as admin by `src/lib/siteUrl.ts`.

## Validation Commands

Run these before pushing meaningful work:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

When database migrations or policies change, also run:

```bash
npx supabase@latest db lint --linked
```

For browser-sensitive UI changes, preview both public and admin surfaces and check the console for CORS, routing, and rendering errors.

## Supabase Rules

- Keep migrations idempotent where practical.
- Do not mutate production data casually. Use disposable QA accounts where possible.
- Sensitive mutations must be protected by RLS, RPC guards, triggers, or Edge admin checks.
- Direct profile updates must not bypass:
  - Super Admin lock
  - admin role protection
  - wallet adjustment workflows
  - KYC review workflows
  - per-user access restrictions
- Keep `platform_settings.superAdminEmail` and protected `rolePermissions` Super Admin-only.
- Use service-role only inside trusted server/Edge code.
- Never expose service-role keys, Supabase access tokens, Resend keys, or Cloudflare tokens to browser code.

## Role And Capability Rules

### User

Users can browse tasks, start tasks, submit proofs, earn rewards, withdraw, manage wallet/profile/KYC, use referrals, and request an Agent upgrade.

### Agent

Agents are upgraded users. They keep normal user earning features unless specifically restricted, and gain:

- task/campaign creation
- campaign budget and recharge/deposit flows
- deposit/recharge history
- submission review for their own tasks
- custom commission eligibility
- external salary/reward notes
- agent-specific business settings stored in `profiles.platform_settings`

### Admin

Admins operate platform workflows: users, agents, KYC, withdrawals, deposits, wallet adjustments, reports, announcements, broadcast, permissions templates, and logs.

Normal Admins must not edit, demote, suspend, restrict, or bypass the locked Super Admin.

### Super Admin

The Super Admin is configured in `platform_settings.superAdminEmail`. The Super Admin:

- is locked from demotion and restriction
- can update role/capability templates
- can create disposable/operator accounts through the protected admin endpoint
- controls the highest-risk platform settings

## User Restrictions

Individual account restrictions belong in Admin Users detail, not in role templates.

Supported profile restriction columns:

- `status = 'suspended'`: blocks login/session continuation.
- `withdrawals_disabled = true`: blocks withdrawal submission.
- `tasks_disabled = true`: blocks task picking/proof submission.
- `access_restriction_note`: internal operator note.
- `access_restricted_at`: timestamp.
- `access_restricted_by`: admin actor id.

Frontend checks are UX only. Backend policies/RPCs/triggers must also reject restricted actions.

## Admin UI Rules

- Use clean admin routes on `admin.taskscare.com`: `/users`, `/tasks`, `/agents`, `/broadcast`, `/system-logs`, etc.
- Keep Users and Agents connected as lifecycle states:
  - Users page defaults to normal users.
  - Agents page shows upgraded users.
  - KYC review shows only users and agents, never admins.
- Permissions page is "Role & Capability Templates"; it is not for blocking individual users.
- Super Admin permissions are locked.
- Only Super Admin can edit protected templates.
- Export actions should create escaped CSV files and write `admin_export` audit rows.
- Destructive or financial admin actions should be auditable and clearly confirmed in UI.

## Auth And OTP Rules

- Public registration uses custom OTP verification.
- OTP values are HMAC-hashed before KV storage using `OTP_HMAC_SECRET`.
- Registration account creation goes through the confirmed-registration Edge path after OTP verification.
- Direct `/verify` visits should not send to fallback addresses.
- Password reset OTP stays separate from registration OTP purpose.
- Deployed Edge CORS must be explicitly allowlisted; fail closed if production origins are missing.

## Broadcast Rules

- In-app broadcast is live.
- Email broadcast is live through Resend.
- Push and SMS are provider-gated and must remain skipped until provider credentials, templates, subscriptions, unsubscribe/compliance behavior, and delivery logs exist.
- Broadcasts must be audience-filtered and audit-logged.

## Deployment

Supabase Edge Function:

```bash
npm run edge:deploy
```

Cloudflare Pages:

```bash
npm run cf:pages:deploy:public
npm run cf:pages:deploy:admin
```

GitHub Actions:

- Push to `main` runs CI, builds both frontends, deploys `taskscare-frontend` and `taskscare-admin`, and deploys the Supabase Edge Function when `SUPABASE_ACCESS_TOKEN` is configured.
- Pull requests from this repository create Cloudflare Pages preview deployments using branch `pr-<number>`.
- Manual builds/deploys use the `Build and Deploy to Cloudflare Pages` workflow in GitHub Actions.
- Copilot agents should follow `.github/copilot-instructions.md`.

After deployment, smoke-test at least:

- `https://taskscare.com/sign-in`
- `https://taskscare.com/sign-up`
- `https://taskscare.com/verify`
- `https://admin.taskscare.com/sign-in`
- one authenticated admin route such as `/broadcast`

## Git Hygiene

- Keep source, migrations, and current docs in git.
- Do not commit `.env`, build output, screenshots, generated browser artifacts, `node_modules`, Supabase temp state, or local deployment payloads.
- Prefer small, intentional commits with clear messages.
- Do not revert user or teammate changes unless explicitly asked.
- Before final push, inspect `git status`, run validation, and confirm that only intended files are staged.

## Production Readiness Notes

As of the April 29, 2026 production pass:

- No known code, schema, deployment, CORS, or route blocker remains from the audited pass.
- Live OTP initial send and resend were verified.
- Confirmed-registration backend path is live.
- Wallet adjustment, broadcast, platform settings, and agent upgrade flows were QA-tested with guarded/disposable paths.
- Email and in-app broadcast are live.
- Push/SMS broadcast remains intentionally disabled pending provider setup.
- Super Admin credential rotation is write-only; existing secret values must never be returned to the browser.
- One full public registration inbox code-entry pass still requires a human who can read the delivered OTP email.
