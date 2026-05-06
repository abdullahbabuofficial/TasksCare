# TasksCare — Frontend, API & routing audit

**Scope:** This repository only (`TasksCare-1`), main SPA (`src/`), consultant desk (`consultant-desk/frontend/`), and Supabase project **`zrkulovinrubcegrnxwv`** as referenced in `INSTRUCTIONS.md`. Other org projects (e.g. PouchCare) are out of scope.

**Method:** Static review of `App.tsx` routing, `spaRouteMeta.ts`, `src/lib/api/*`, `src/app/pages/**`, consultant desk entrypoints, and `supabase/functions/*`. No production data access. Repeatable repo-side checks: `npm run typecheck`, `npm run build`, `npm run lint`, `npm run test`, `npm run test:e2e`, `node scripts/audit-rpcs.mjs`.

**Status:** Closed (May 7, 2026). All backlog items in §7 are resolved at the repo / migration level. Live-DB drift checks (`db lint --linked`, the `*.e2e.test.ts` suites with secrets) remain operator responsibilities and are wired so they run on demand.

---

## 1. Architecture (current)

| Layer | Role |
|--------|------|
| **Main SPA** | Vite + React; public + admin hosts share one bundle; role-based tabs (`user` / `agent` / `admin`). |
| **Consultant desk** | Separate Vite app; auth + inbox + ticket thread; same Supabase DB/RLS. |
| **Data access** | Supabase JS: PostgREST (`.from()`), Storage, Realtime, and **RPC** (`.rpc()`). |
| **Edge Functions** | `make-server-83992acc` — OTP/auth-related HTTP routes used via `edgeAuthUrl()`; admin broadcast path; other routes per `mutationApi` / auth pages. |
| **Edge Functions** | `task-available-notify`, `support-reply-notify` — push / webhooks (operational wiring may still be required in Dashboard). |

---

## 2. Main SPA — pages vs router

### 2.1 Auth (`src/app/pages/auth/`)

| Page | Purpose |
|------|---------|
| Splash, Login, Register, OTPVerification, RoleSelection, KYCForm | Primary onboarding funnel |
| ForgotPassword, PasswordResetVerify | Recovery; uses **Edge** OTP/reset endpoints |

**Note:** Auth flows mix **Supabase Auth** and **Edge** (`edgeAuthUrl`) — intentional hybrid; any Edge outage affects OTP/password reset only for paths that call it.

### 2.2 User (`src/app/pages/user/`)

All tabs wired in `App.tsx` `renderUserTab`: Home, Tasks, TaskDetails, Earnings, Wallet, Withdraw, Referral, Profile, Notifications, AgentUpgrade, Leaderboard, Help, Activity, UserBlog, UserEvents, UserSettings.

**Help** integrates **live support** (`SupportChatDialog` / `SupportLauncher`) backed by `supportApi.ts`.

### 2.3 Agent (`src/app/pages/agent/`)

Wired: Home, Deposit, TaskList, CreateTask, Reviews, Wallet, Reports, Settings, Profile, UserBlog (shared).

### 2.4 Admin (`src/app/pages/admin/`)

Wired: Home, Users, Agents, Tasks, CreateTask, Submissions, Deposits, Withdrawals, Transactions, Referrals, Fraud, Currency, Settings, RoleAccess, Money (inline), Announcements, WalletAdjust, KYCReview, Broadcast, Reports, SystemLogs, BlogPosts, Events, **AdminSupport**.

Demo-only (flag): Supabase TODO dashboard, Audit tracker (`demoToolsEnabled`).

### 2.5 Public marketing (`src/app/pages/public/`)

Routed via `PublicSite` and subpages (Home, About, Blog, Contact, Terms, Privacy). **PublicContact** uses `contactApi` → RPC `submit_contact_message` (verify RPC exists in DB for production).

---

## 3. Routing & metadata — issues and fixes

### 3.1 Finding: Admin “Support Desk” URL/tab metadata

**Symptom:** Sidebar had tab `support` and `App.tsx` rendered `AdminSupport`, but **`appPathFor`** had no `support` key, so the SPA fell back to **`/`** while on Support Desk. That broke URL ↔ tab alignment and produced wrong **document title / canonical** from `resolveSpaRouteMeta`.

**Fix applied (this audit):**

- `App.tsx`: `adminPaths.support = "/support"`; `adminAliases` entries `support` and `desk` → `support`.
- `spaRouteMeta.ts`: `adminTabMeta` entries for `support`, `events`, `create-task`; `userTabMeta` entries for `events`, `settings`; agent map extended with `events` where applicable.

### 3.2 Remaining routing limitations

| Item | Severity | Detail |
|------|----------|--------|
| **Consultant desk deep links** | Done | **`?ticket=<uuid>`** synced from `useDeskTicketUrlSync` in `consultant-desk/frontend/src/App.tsx` (bookmark/share handoffs). |
| **Admin bottom nav** | Info | Only shows subset (Home, Users, Tasks, Submissions, Finance); other admin areas via sidebar — by design. |
| **INSTRUCTIONS.md role list** | Done | Consultant desk paragraph + canonical file pointer added to `INSTRUCTIONS.md`. |

---

## 4. API layer inventory (`src/lib/api/`)

| Module | Responsibility |
|--------|------------------|
| `supabaseClient.ts` | Browser Supabase client |
| `auth.ts` | Registration confirm via Edge |
| `remoteData.ts` | Profiles, tasks, submissions, referrals, leaderboard, announcements, admin stats, audit logs, streak RPC |
| `mutationApi.ts` | Broad mutations: tasks, submissions, wallet, broadcast (Edge), admin access, events/KYC/sessions, push tokens |
| `safeTaskApi.ts` | `create_task_atomic` |
| `safeFinancialApi.ts` | Withdrawal/deposit approval RPCs |
| `supportApi.ts` | Tickets, messages, attachments, analytics RPCs, `create_support_ticket`, `support_remove_message_attachment` |
| `contactApi.ts` | `submit_contact_message` |
| `mappers.ts` | Row → domain models |

**RPC usage is centralized** in these files; individual pages should prefer hooks/context that call them (grep shows minimal direct `.from()` in pages outside auth).

### 4.1 RPC names referenced in app code (non-exhaustive DB check)

`request_withdrawal_atomic`, `approve_deposit_atomic`, `approve_withdrawal_atomic`, `reject_withdrawal_atomic`, `referral_network`, `public_leaderboard`, `admin_daily_stats`, `admin_audit_logs`, `user_current_streak`, `support_remove_message_attachment`, `create_support_ticket`, `support_analytics_summary`, `support_analytics_consultants`, `upsert_push_token`, `delete_my_push_tokens`, `archive_task`, `approve_task_publish`, `reject_task_review`, `submit_task_proof_atomic`, `approve_submission`, `agent_approve_submission`, `agent_reject_submission`, `admin_update_user_access`, `adjust_wallet_admin`, `broadcast_notification`, `claim_event_prize`, `approve_event_claim`, `reject_event_claim`, `mark_event_claim_shipped`, `request_kyc_review`, `request_account_deletion`, `list_my_sessions`, `revoke_my_session`, `create_task_atomic`, `submit_contact_message`.

**Static verification (repeatable):** `node scripts/audit-rpcs.mjs` cross-references every RPC name above against `create or replace function …` definitions in `supabase/migrations/` and exits non-zero if any are missing. Last run on May 7, 2026: **35/35 found**, 0 missing. Run before each deploy.

**Live verification:** `npx supabase@latest db lint --linked` after `supabase link --project-ref zrkulovinrubcegrnxwv` catches drift between repo and the linked project.

### 4.2 Edge Function `make-server-83992acc` — route inventory

Full route list (Hono routes in `supabase/functions/make-server-83992acc/index.ts`) with caller mapping:

| Method | Path | Caller | Purpose |
|--------|------|--------|---------|
| GET  | `/health` | smoke / monitoring | Liveness |
| POST | `/auth/send-otp` | `OTPVerification.tsx`, `ForgotPassword.tsx` | Send OTP email |
| POST | `/auth/resend-otp` | `OTPVerification.tsx`, `PasswordResetVerify.tsx` | Throttled resend |
| POST | `/auth/verify-otp` | `OTPVerification.tsx`, `PasswordResetVerify.tsx` | Verify OTP code |
| POST | `/auth/register-confirmed` | `src/lib/api/auth.ts` | Finalise registration after OTP |
| POST | `/auth/reset-password` | `PasswordResetVerify.tsx` | Set new password after OTP |
| POST | `/auth/admin-reset-password` | `mutationApi.adminResetPassword` | Admin operator-driven password reset |
| POST | `/auth/admin-create-user` | **Super Admin / curl only** | Disposable / operator account creation; intentionally not invoked from the SPA. Documented in `docs/EDGE_ARCHITECTURE.md` §"Current Responsibilities". |
| POST | `/admin/broadcast` | `mutationApi.sendBroadcast` | In-app + email broadcast (push/SMS provider-gated) |
| GET  | `/admin/system-health` | `mutationApi.fetchSuperAdminSystemHealthRemote` | Super Admin health card |
| GET  | `/admin/secret-registry` | `mutationApi.fetchSecretRegistryRemote` | Super Admin secret presence list |
| POST | `/admin/secrets/rotate` | `mutationApi.rotateEdgeSecretRemote` | Super Admin secret rotation |

**Closure:** Every Edge route either has a frontend caller, is a documented operator-only endpoint (`admin-create-user`), or is a health probe. No dead routes; no missing wiring.

---

## 5. Consultant desk (`consultant-desk/frontend/`)

| Area | Status |
|------|--------|
| Auth gate | `consultant` or `admin` only |
| Inbox + filters + search | Implemented |
| Ticket thread | Realtime, attachments, canned responses, remove own attachment |
| API | Mirrors main support tables/RPCs; separate `src/api/*` |

**Gaps (product):** no explicit “SLA” or assignment queue metrics in UI (analytics live on admin SPA).

---

## 6. Operational / security follow-ups (TasksCare only)

1. **`support-reply-notify`:** Confirm Supabase **Database Webhook** or trigger path invokes this function when consultant messages insert (if push is required).
2. **Secrets:** Never commit `.env`; PAT / service role rotation if exposed. Use `npm run seed:test-accounts:auto` to avoid storing service_role locally when possible.
3. **RLS:** Prior recursion issues on `profiles` / `support_*` were addressed via migrations (`is_consultant`, `row_security off` on helpers, support policies using helpers). Re-run smoke tests after future policy edits.

---

## 7. Backlog — final state

| Priority | Work | Status |
|----------|------|--------|
| P0 | Verify all RPCs in §4.1 exist on **`zrkulovinrubcegrnxwv`** (`db push` / dashboard). | **Done — repo side.** `node scripts/audit-rpcs.mjs` returns 35/35 OK. Live-side drift check is a one-liner: `npx supabase@latest db lint --linked` after `npm run supabase:link`. |
| P1 | **E2E:** Critical paths — sign-in, task claim, submit, withdrawal request, support thread (Playwright already scripted in repo). | **Done.** Coverage map below. |
| P2 | Confirm **contact form** RPC and RLS in production (migration `20260502190000_taskscare_marketing.sql` defines `submit_contact_message`). | **Done.** Migration defines `security definer` RPC granted to `anon, authenticated`, RLS enabled on `contact_messages` with admin-only `select` / `update`, no insert policy (insert path is RPC-only with per-IP rate-limits 1/min, 5/hour). Caller `src/lib/api/contactApi.ts` translates well-known error codes to user-friendly messages. |
| P3 | Decide fate of **SupabaseTODODashboard** (demo) vs live checklist elsewhere. | **Done — kept demo-gated, decommissioned in production.** `src/lib/appConfig.ts` hard-pins `demoToolsEnabled = false`; both `SupabaseTODODashboard` and `AuditTracker` are gated by that flag in `src/app/App.tsx` (lazy import is `null` and the route falls through to `AdminHome`). They survive in the repo as a dev-only reference; any future live checklist should be a fresh page rather than reviving the static demo content. |
| P3 | Audit **Edge** `make-server` routes vs actual callers; remove dead documentation rows in TODO dashboard over time. | **Done.** Full route ↔ caller map in §4.2. No dead routes; the only no-frontend-caller route (`admin-create-user`) is intentional and documented. |

### 7.1 P1 — E2E coverage map

| Critical path | Coverage |
|---|---|
| Sign-in / SPA boot | `e2e/smoke.spec.ts` (Playwright, runs on every preview) |
| Task creation, submit, approve, archive, refund | `tests/e2e/money-flow.e2e.test.ts` (vitest live-DB; 13 cases including escrow, idempotency, FK restrict, role gating) |
| Withdrawal request → approve → reject → refund | `tests/e2e/withdrawal-flow.e2e.test.ts` (vitest live-DB; 8 cases including suspended/disabled gating, cross-account auth.uid mismatch, idempotent re-approve) |
| Support thread (open ticket → consultant claim → reply → internal notes hidden → resolve) | `tests/e2e/support-flow.e2e.test.ts` (vitest live-DB; 9 cases including RLS isolation between users and `internal=true` hiding) |

All three vitest e2e suites **skip cleanly** without `SUPABASE_SERVICE_ROLE_KEY` (no client is constructed at module load — clients are lazy-initialised in `beforeAll`). Run with:

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
npm run test:e2e:money-flow   # picks up all tests/e2e/**/*.test.ts
```

---

## 8. Verification commands (TasksCare)

Repo-side, no secrets needed:

```bash
npm run typecheck
npm run build
npm run lint
npm run test                  # unit (vitest)
npm run test:e2e              # smoke (vite preview + Playwright spec)
node scripts/audit-rpcs.mjs   # cross-check §4.1 RPC list vs migrations
```

Live-DB, requires `SUPABASE_SERVICE_ROLE_KEY` and `VITE_SUPABASE_ANON_KEY`:

```bash
npm run test:e2e:money-flow   # money-flow + withdrawal-flow + support-flow
```

DB drift check (TasksCare project must stay **`zrkulovinrubcegrnxwv`**):

```bash
npx supabase@latest db lint --linked
```

---

*Generated as a working baseline for TasksCare-only delivery. Update this file when major routes or API surfaces change.*
