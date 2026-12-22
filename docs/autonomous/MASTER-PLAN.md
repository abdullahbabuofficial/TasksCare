# TasksCare — 0–100 Master Remediation Plan (`MASTER-PLAN.md`)

**Objective:** Remediate every verified **P0** and **P1** defect and highest-impact **P2** defects across Database/RLS, Edge Functions/Email Worker, CI/CD & Supply Chain, Main Frontend, Consultant Desk, and Automated QA — organized into **4 sequential waves** with **strictly disjoint file ownership** per parallel agent.

---

## Wave Architecture & Dependency Graph

```
Wave 1 (Foundations, Security, CI/CD, Supply Chain & SQL Hotfixes)
  ├── W1-A [database]:   New idempotent SQL migrations (P0-01..06, P0-11, P0-14, P1-01..08, P2 indexes & guards)
  ├── W1-B [backend]:    Edge Functions + Email Worker security hardening (P0-07..08, P1-01, P1-09, P1-21, P2 worker)
  └── W1-C [implementer]: CI/CD workflows, Git hygiene, .env.example, scripts, Gradle fix, npm security updates (P0-09..10, P1-19..20)
         │
         ▼  [Gate 1: local DB migration apply & smoke SQL check + typecheck + email-worker typecheck + npm audit]
Wave 2 (API Layer, Contracts, Security Utilities & Vite/Bundle Foundations)
  ├── W2-A [backend]:    src/lib/api/* & src/lib/{csv,exportCsv,models,roles,siteUrl,renderMarkdown} (P0-14, P1-03..07, P1-10, P2 mappers/KYC/mailbox)
  ├── W2-B [implementer]: AppContext bootstrap/timer fix, vite.config.ts chunking, AuthenticatedApp routes/topbars, shared UI primitives (alert, alert-dialog, sheet, PaymentMethodIcon, SupportChatDialog, NotificationDropdown, ProfileDropdown)
  └── W2-C [ui-ux]:      Consultant Desk full overhaul (DeskShell, App, AuthProvider, InboxPage, TicketPage, TicketSidebar, InboxFilterTabs, ChatComposer, CannedResponsesMenu, AttachmentBlock, LoginPage, styles, _headers, _redirects, vite.config.ts)
         │
         ▼  [Gate 2: lint + typecheck + consultant:typecheck + unit tests + builds]
Wave 3 (User, Agent & Admin Pages — Correctness, A11y, Contrast & 5-State Hardening)
  ├── W3-A [ui-ux]:      User pages (UserWithdraw, TaskDetails, UserEvents, UserHome, UserBlog, UserWallet, UserReferral, UserLeaderboard, UserHelp, UserSettings)
  ├── W3-B [ui-ux]:      Agent pages (CreateTask, AgentHome, AgentReviews, AgentTaskList, AgentWallet, AgentDeposit, AgentSettings)
  └── W3-C [ui-ux]:      Admin pages (AdminHome, AdminTasks, AdminUsers, AdminKYCReview, AdminWithdrawals, AdminDeposits, AdminTransactions, AdminAgents, AdminReports, AdminBroadcast, AdminWalletAdjust, AdminRoleAccess, AdminBlogPosts, AdminEvents, AdminMailbox, AdminSettings, AdminSubmissions)
         │
         ▼  [Gate 3: lint + typecheck + unit tests + both builds]
Wave 4 (QA, Security Regression Tests, ESLint Expansion & Full E2E + Browser Verification)
  ├── W4-A [tester]:     Fix 3 ESLint warnings, expand eslint.config.mjs to consultant-desk, add unit tests (CSV formula injection, renderMarkdown XSS, money/BDT withdrawal math, siteUrl, CSP guard incl. consultant-desk & inline styles)
  └── W4-B [tester]:     Expand Playwright E2E specs + run live verification across 320px–1920px viewports on local Docker stack
         │
         ▼  [Gate 4: Full Verification Gate + Independent Final Acceptance Review]
```

---

## Explicit Disjoint File Ownership Matrix

### Wave 1 (3 Parallel Agents — Zero File Overlap)
- **W1-A (`database`)** — Owns ONLY new migration files:
  - `supabase/migrations/20260724120000_p0_financial_and_rls_hardening.sql`
  - `supabase/migrations/20260724130000_p1_rpcs_storage_and_indexes.sql`
  - Key deliverables:
    1. Fix `agent_approve_submission` & `agent_reject_submission` to bind caller strictly to `auth.uid()` (reject spoofed `p_agent_id`); enforce `slots_available > 0 AND status in ('available', 'paused')` in `approve_submission` and `agent_approve_submission`; reject remaining pending submissions atomically in `archive_task` & `auto_expire_tasks`.
    2. Harden `guard_task_updates()` (using `taskscare.bypass_task_guard` for trusted RPCs): prevent non-admin client edits to `reward_usd`, `slots_available`, `total_slots`, `created_by`, and forbid transitions out of `pending_review`/`rejected`/`expired`; tighten `tasks_update_owner` to `active` & `not tasks_disabled`.
    3. Replace `transactions_insert_withdrawal_allowed` with strict deposit-only policy (`type = 'deposit' AND status = 'pending' AND active AND role in ('agent','admin')`) + add `request_deposit_atomic` & `reject_deposit_atomic` RPCs.
    4. Drop `submissions_insert_self`; force `new.status := 'pending'` and align `v_role in ('user','agent')` in `guard_task_submission_integrity` & `claim_event_prize`; make `old.status = 'approved'` terminal in `guard_task_submission_status_changes`; add `admin_reject_submission` & `admin_flag_submission` & `admin_approve_agent_upgrade` & `admin_reject_agent_upgrade` & `admin_review_kyc` RPCs with audit logging.
    5. Explicitly `DROP TRIGGER IF EXISTS ...; CREATE TRIGGER` for `trg_guard_task_budget_integrity` and `trg_guard_task_submission_integrity`.
    6. Add `AND status = 'active'` to `is_admin()`, `is_consultant()`, `is_super_admin()`, support RPCs, and inline role RLS policies; add `set_config('taskscare.bypass_profile_guard', 'on', true)` to `request_kyc_review` & `request_account_deletion` (and block Super Admin self-deletion).
    7. Drop `profiles_insert_own`; replace `profiles_select_task_review_participants` with narrow `task_review_submitters` view/RPC `(id, full_name, avatar_url)`; revoke `authenticated` execute on `increment_wallet_usd`; protect admin/Super Admin targets in `adjust_wallet_admin` and record `auth.uid()` in audit logs for deposit/withdrawal/wallet RPCs.
    8. Rewrite `admin_daily_volume(days_back)` with single-pass `GROUP BY` + clamp `days_back <= 365`, fix `admin_overview_stats()` (`kyc_pending` for `user`/`agent` only + lifetime totals + `processing` withdrawals), add `list_available_tasks_for_worker()` RPC (eliminating HTTP 414 `NOT IN` URLs), and add batch `withdrawal_risk_scores(uuid[])` / `kyc_risk_scores(uuid[])` RPCs.
    9. Configure bucket `allowed_mime_types` + `file_size_limit` for `avatars` (no SVG, 2 MB), `task-proofs` (10 MB), `kyc-documents` (10 MB + RLS), `support-attachments` (5 MB); tighten `support_tickets` user update trigger, `support_attachments_storage_select`, `agent_upgrade_requests` insert guard, safe numeric cast in `enforce_transaction_minimums`/`enforce_task_reward_minimum`, and all hot composite indexes.

- **W1-B (`backend`)** — Owns ONLY:
  - `supabase/functions/make-server-83992acc/index.ts`
  - `supabase/functions/password-reset-83992acc/index.ts`
  - `supabase/functions/support-reply-notify/index.ts`
  - `supabase/functions/task-available-notify/index.ts`
  - `cloudflare/email-worker/src/index.ts`
  - Key deliverables:
    1. `/auth/admin-reset-password`: block resetting Super Admin (`403`) and require Super Admin to reset any `role = 'admin'`; check `status === 'active'` in `requireAdminUser`; remove `"Test@admin.com"` fallback in `requireSuperAdminUser` (fail closed).
    2. `/auth/register-confirmed`: force `role = "user"` (ignore/reject client `"agent"`), check `platform_settings.newUserRegistration !== 'false'`, allowlist `user_metadata`, validate KYC paths, require cryptographic `registrationToken` issued by `/auth/verify-otp` (stored as SHA-256 hash, verified constant-time), and rollback `auth.users` on profile insert failure.
    3. CSPRNG OTP (`crypto.getRandomValues` rejection sampling), constant-time HMAC compare, prefer `cf-connecting-ip` over `x-forwarded-for`, restrict `make-server-83992acc` OTP `purpose` to `"verification"`, post-send rate-limit + Resend failure cleanup, check `{ error }` on `audit_log` inserts, add JSON parse helper (`400`) & `AbortSignal.timeout(15_000)`.
    4. Fail-closed production CORS in `password-reset-83992acc` (omit `ACAO` for disallowed origins, include `https://tasks.care`); remove wildcard CORS from internal webhooks (`support-reply-notify`, `task-available-notify`) and add DB `{ error }` checks + fetch timeouts + `FIREBASE_SERVER_KEY` fallback notice.
    5. Email Worker: neutralize active attachment MIME types (`application/octet-stream` for HTML/SVG/JS), guard `atob`, cap attachment count (`<= 20`), deduplicate by `provider_message_id`, and run compensating cleanup on attachment upload/insert failure.

- **W1-C (`implementer`)** — Owns ONLY:
  - `.github/workflows/ci.yml`
  - `.github/workflows/cloudflare-pages.yml`
  - `.github/workflows/production-quality-gate.yml`
  - `.github/workflows/cloudflare-email-worker.yml`
  - `scripts/seed-test-accounts.mjs`, `scripts/smoke-test-accounts.mjs`, `scripts/smoke-self-service.mjs`
  - `mobile/android/gradle/wrapper/gradle-wrapper.properties`
  - `.env.example`, `.gitignore`
  - `package.json`, `package-lock.json`, `consultant-desk/frontend/package.json`, `consultant-desk/frontend/package-lock.json`
  - Git index cleanup (`git rm --cached` generated files from `7b2999b`, never touching `.codex/config.toml`).
  - Key deliverables: Fix `deploy_branch` shell injection via `env:` + regex validation; add least-privilege `permissions:` & `timeout-minutes:`; scope secrets & `trap rm` `.email-worker-secrets.json`; set `cancel-in-progress: false` on `main` deploys; run `consultant:ci` + `typecheck:email-worker` in CI; isolate/guard production-mutating E2E workflow; remove hardcoded `Test@1234` from `scripts/*.mjs` (require `SEED_TEST_PASSWORD` env + prod safety guard); revert Gradle to `8.13-all.zip` (compatible with AGP `8.13.0`); scrub CF IDs from `.env.example`; upgrade `@capacitor/android` to `>=8.3.5` and `ws` to `>=8.22.3`.

### Wave 2 (3 Parallel Agents — Zero File Overlap)
- **W2-A (`backend`)** — Owns ONLY:
  - `src/lib/api/mutationApi.ts`, `src/lib/api/remoteData.ts`, `src/lib/api/safeFinancialApi.ts`, `src/lib/api/safeTaskApi.ts`, `src/lib/api/mappers.ts`, `src/lib/api/auth.ts`, `src/lib/api/mailboxApi.ts`, `src/lib/api/supportApi.ts`, `src/lib/supabase/config.ts`
  - `src/lib/csv.ts`, `src/lib/exportCsv.ts`, `src/lib/models.ts`, `src/lib/roles.ts`, `src/lib/safeUrl.ts` (new shared helper if needed)
  - Key deliverables: Wire `reject_deposit_atomic`, `admin_reject_submission`, `admin_flag_submission`, `admin_approve_agent_upgrade`, `admin_reject_agent_upgrade`, `admin_review_kyc`, `list_available_tasks_for_worker`, batch `withdrawal_risk_scores` / `kyc_risk_scores`; pass `registrationToken` through OTP→register flow; fix `fetchAdminEventClaimsRemote` FK hint (`!event_claims_user_id_fkey`); fix `fetchFlaggedSubmissions` & `fetchSubmissionsRemote` signed proof URLs + joins; batch `createSignedUrls` instead of 1-by-1 N+1; replace `O(N²)` referral counting with `Map`; fix `mappers.ts` (`consultant` role, `expiresAt`, `submittedAtIso`, stop synthesizing `fraudRisk`); restrict image upload MIME allowlist (block SVG); force `{ download }` on mailbox signed URLs; cleanup orphaned support attachments on message error; unify RFC-4180 + formula-safe CSV export (`=`, `+`, `-`, `@`, `\t`, `\r` neutralized + escaped headers).

- **W2-B (`implementer`)** — Owns ONLY:
  - `vite.config.ts`
  - `src/app/App.tsx`, `src/app/AuthenticatedApp.tsx`, `src/app/contexts/AppContext.tsx`
  - `src/app/components/ui/alert.tsx`, `src/app/components/ui/alert-dialog.tsx`, `src/app/components/ui/sheet.tsx`
  - `src/app/components/PaymentMethodIcon.tsx`, `src/app/components/PaymentMethodGrid.tsx` (new shared 4+3 picker), `src/app/components/NotificationDropdown.tsx`, `src/app/components/ProfileDropdown.tsx`, `src/app/components/SupportChatDialog.tsx`, `src/app/components/SupportAttachmentBlock.tsx`
  - Key deliverables: Fix `vite.config.ts` `vendor-react` regex so `lucide-react` isn't hoisted into `vendor-react`; fix `/blogs` route collision for authenticated users; wire `notifications` tab for Agent/Admin & hide dead Admin `Profile` item; deduplicate `AppContext` startup fetch storm + clean up 45s timer + memoize context value; add `role="status" aria-live="polite"` to `Suspense` & `<main>` to auth edge states; fix `alert.tsx` (`text-destructive-text`), `AlertDialogContent`/`SheetContent` `max-h` scroll, `PaymentMethodIcon` dark-mode `text-slate-900`, `SupportChatDialog` header clearance + labels + error/retry + `aria-label` on `SupportAttachmentBlock`; create reusable accessible `<PaymentMethodGrid>`.

- **W2-C (`ui-ux`)** — Owns ONLY `consultant-desk/frontend/**`:
  - `consultant-desk/frontend/vite.config.ts`
  - `consultant-desk/frontend/public/_headers`, `consultant-desk/frontend/public/_redirects`
  - `consultant-desk/frontend/src/App.tsx`, `consultant-desk/frontend/src/auth/AuthProvider.tsx`, `consultant-desk/frontend/src/lib/env.ts`, `consultant-desk/frontend/src/lib/supabase.ts`, `consultant-desk/frontend/src/styles/index.css`
  - `consultant-desk/frontend/src/components/{DeskShell,TicketSidebar,InboxFilterTabs,TicketListItem,ChatComposer,CannedResponsesMenu,AttachmentBlock,EmptyTicketState}.tsx`
  - `consultant-desk/frontend/src/pages/{InboxPage,TicketPage,LoginPage,NotConsultant}.tsx`
  - Key deliverables: Remove CSP-violating inline `toastOptions={{ style }}` in `App.tsx`; add `_redirects`; block `profile.status !== 'active'` & handle profile load failure with Retry + Sign Out; fix `InboxPage` `users` dependency loop & `visibilitychange` guard & real tab counts & inline error/retry; fix `TicketPage` infinite spinner (distinct loading / error / not-found states) + cleanup orphaned upload; rebuild 3-pane layout to responsive `h-dvh overflow-hidden` with mobile Inbox↔Thread view switching and `< xl` slide-over `TicketSidebar`; fix WCAG AA contrast (`text-slate-500` -> `text-slate-400`), skip link, `<main>`, `<h1>`, `htmlFor`/`id`, `aria-label`, `role="tablist"`, `prefers-reduced-motion`, and `vite.config.ts` chunking.

### Wave 3 (3 Parallel Agents — Zero File Overlap)
- **W3-A (`ui-ux`)** — Owns ONLY `src/app/pages/user/**` and `src/app/pages/auth/KYCForm.tsx`:
  - `UserWithdraw.tsx` (fix 120× BDT double-conversion, pre-fill from `user.paymentMethods`, add `focus-within:ring-[3px]` on radio cards, fix BDT `Min` placeholder, add `<h1>`), `TaskDetails.tsx` (fix `formatMoney` BDT bug, fix mobile sticky bar overlap using Tailwind `bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]` without inline `style=`, associate labels, add `<h1>`), `UserEvents.tsx` (separate background refresh from initial loading + pause hidden-tab polling + `<h1>`), `UserHome.tsx` (keyboard-accessible Featured card + `<h1>`), `UserBlog.tsx` (keyboard-accessible post cards + `<DialogDescription>` + `isSafeImageUrl` + remove inline `style={{ maxHeight }}` + `<h1>`), `UserWallet.tsx` (surface `walletError` visibly + `isDataLoading` skeleton + `<h1>`), `UserReferral.tsx` (dark-safe hero gradient + `aria-label` on referral input + `<h1>`), `UserLeaderboard.tsx` (contrast-safe #1 badge + `isDataLoading` + `<h1>`), `UserHelp.tsx` (update stale payment methods FAQ + remove fake `+8801700000000` phone + accessible accordion + `<h1>`), `UserSettings.tsx` (use `<PaymentMethodGrid>`, fix contrast tokens, remove dead `"about"` dialog + `<h1>`), `KYCForm.tsx` (align DOB/Gender row heights), plus `<h1>` / contrast token sweep on remaining `src/app/pages/user/*.tsx`.

- **W3-B (`ui-ux`)** — Owns ONLY `src/app/pages/agent/**`:
  - `CreateTask.tsx` (fix P0 requirement input stable ID keys + `aria-label` + call `refreshTasks()` & `refreshProfile()` after create + `<h1>`), `AgentHome.tsx` (keyboard-accessible pending row + `isDataLoading` skeleton + `<h1>`), `AgentReviews.tsx` (surface `flagged` submissions + label `htmlFor` + `<h1>`), `AgentTaskList.tsx` (route delete -> `archiveTaskRemote` + `isDataLoading` skeleton), `AgentWallet.tsx` (replace hand-rolled CSV with formula-safe `downloadCsv` + `isDataLoading` + `<h1>`), `AgentDeposit.tsx` (use `<PaymentMethodGrid>`, `<form onSubmit>`, `aria-invalid`/`role="alert"`, `<h1>`), `AgentSettings.tsx` (use `<PaymentMethodGrid>` with all 7 methods + `<h1>`).

- **W3-C (`ui-ux`)** — Owns ONLY `src/app/pages/admin/**`:
  - `AdminHome.tsx` (switch from `3650` to `30`/`90` + `overviewStats` lifetime totals & `kycPending` + `isDataLoading`), `AdminAgents.tsx`, `AdminReports.tsx`, `AdminTransactions.tsx` (stop calling `fetchAdminDailyVolumeRemote(3650)`; make `AdminTransactions` mobile card keyboard-accessible + `isDataLoading`), `AdminTasks.tsx` (fix `formatMoney` BDT conversion + route delete -> `archiveTaskRemote`), `AdminWithdrawals.tsx` & `AdminKYCReview.tsx` (use batch risk scores RPC instead of N+1 + resolve KYC images via `createKycSignedUrl` + label checkboxes/selects/dialogs), `AdminUsers.tsx` (resolve KYC links via `createKycSignedUrl` instead of raw `href` + `isDataLoading` + select labels), `AdminDeposits.tsx` & `AdminSubmissions.tsx` (checkbox/select labels), `AdminBroadcast.tsx` (contrast-safe hero + load persistent broadcast history from `audit_log` + `<h1>`), `AdminWalletAdjust.tsx` & `AdminRoleAccess.tsx` (contrast-safe hero/role `<Icon3D>` + `<h1>`), `AdminBlogPosts.tsx` (inline error+retry + `<DialogDescription>` + `isSafeImageUrl` + remove inline `style={{ maxHeight }}`), `AdminEvents.tsx` & `AdminMailbox.tsx` & `AdminSupport.tsx` (inline error+retry + select labels), `AdminSettings.tsx` (replace raw `<select>` with Radix `<Select>` + `<h1>`).

### Wave 4 (2 Parallel Agents — Zero File Overlap)
- **W4-A (`tester`)** — Owns ONLY `eslint.config.mjs`, `src/lib/**/*.test.ts(x)`, `src/app/**/*.test.ts(x)`:
  - Fix 3 ESLint unused-var warnings in `safeFinancialApi.test.ts` & `safeTaskApi.test.ts`.
  - Extend `eslint.config.mjs` to lint `consultant-desk/frontend/src/**`.
  - Expand `src/lib/csp.test.ts` to cover `consultant-desk/frontend/public/_headers` and assert zero JSX `style={{` across both SPAs.
  - Add unit tests for CSV formula injection & header escaping, `renderMarkdown` XSS sanitization, `money.ts` / USD→BDT withdrawal formatting, `siteUrl.ts`, and `safeUrl.ts`.
- **W4-B (`tester`)** — Owns ONLY `tests/**`:
  - Add Playwright E2E regression tests covering public routes, CSP/console-error checks, responsive overflow (`320px–1920px`), and Consultant Desk responsive/invalid-ticket smoke checks against local Docker servers (`5180`, `5181`, `5182`).

---

## Mandatory Acceptance Criteria & Verification Gates
- **Gate 1 (Post-Wave 1):** New SQL migrations apply cleanly to local Docker Postgres (`127.0.0.1:54322`) with zero errors; SQL exploit regression assertions pass (spoofed `p_agent_id` rejected, direct `tasks.reward_usd` update blocked, direct `transactions` withdrawal insert blocked, `request_kyc_review` succeeds); `npm run typecheck:email-worker` passes; `npm audit --omit=dev` shows 0 critical vulnerabilities.
- **Gate 2 (Post-Wave 2):** `npm run typecheck`, `npm run consultant:typecheck`, `npm run build`, `npm run consultant:build` all pass; `vendor-react` bundle shrinks (no `lucide-react` leak).
- **Gate 3 (Post-Wave 3):** `npm run lint` (0 errors, 0 warnings), `npm run typecheck`, `npm run test`, `npm run build`, `npm run consultant:build` all pass.
- **Gate 4 (Post-Wave 4 + Independent Acceptance):** Full unit test suite + Playwright E2E suite + live browser visual verification pass, followed by fresh independent `reviewer` + `security-auditor` sign-off on `git diff`.


---

## Independent Plan Review Amendments & Canonical SQL↔TS Contracts (Locked Before Wave 1)

Incorporated all findings from independent Contracts (`5548168e`) and Security (`c7c83aab`) plan reviews:

### Canonical SQL↔TS RPC & View Contracts
1. `public.request_deposit_atomic(p_amount numeric, p_method text, p_transaction_id text, p_proof_url text default null, p_note text default null) RETURNS uuid`
2. `public.reject_deposit_atomic(p_tx uuid, p_reason text default null) RETURNS void`
3. `public.admin_reject_submission(p_submission_id uuid, p_reason text default null) RETURNS void`
4. `public.admin_flag_submission(p_submission_id uuid, p_reason text default null) RETURNS void`
5. `public.admin_approve_agent_upgrade(p_request_id uuid) RETURNS void`
6. `public.admin_reject_agent_upgrade(p_request_id uuid, p_reason text default null) RETURNS void`
7. `public.admin_review_kyc(p_user_id uuid, p_decision text, p_reason text default null) RETURNS void` (`p_decision` in `('approved','rejected')`)
8. `public.list_available_tasks_for_worker(p_limit integer default 300) RETURNS SETOF public.tasks` (uses `NOT EXISTS` on `task_submissions` for `auth.uid()`, excludes `created_by = auth.uid()`, filters `status = 'available' AND slots_available > 0 AND (expires_at IS NULL OR expires_at > now())`)
9. `public.withdrawal_risk_scores(p_tx_ids uuid[]) RETURNS TABLE(tx_id uuid, score integer, level text, reasons text[])`
10. `public.kyc_risk_scores(p_user_ids uuid[]) RETURNS TABLE(user_id uuid, score integer, level text, reasons text[])`
11. `public.admin_overview_stats()` — `DROP FUNCTION IF EXISTS public.admin_overview_stats();` then recreate adding `lifetime_deposits_usd numeric`, `lifetime_withdrawals_usd numeric`, `lifetime_earnings_usd numeric`, fixing `kyc_pending` (`role in ('user','agent')`), and including `status in ('pending','processing')` for pending withdrawals.
12. `public.task_review_submitters` view (`security_invoker = false`, granted `SELECT` to `authenticated`): exposes `(id, full_name, avatar_url)` only for profiles who submitted on a task where `tasks.created_by = auth.uid()` OR `public.is_admin()`.
13. `OTPVerification.tsx` (`W2-B`) ↔ `auth.ts` (`W2-A`): `onVerified?: (registrationToken: string) => void`; `PendingRegistrationDraft.registrationToken?: string` stored in `sessionStorage` and cleared on `clearAuthFlowStorage()`; Edge `/auth/verify-otp` returns `registrationToken` and `/auth/register-confirmed` atomically consumes `otp-verified:<email>:verification` before `createUser`.

### Ownership Refinements Applied
- `W1-C` also owns `scripts/seed-with-access-token.mjs`, `scripts/smoke-marketing.mjs`, and adds `"consultant:ci"` to root `package.json`.
- `W2-A` also owns `src/lib/api/mutationApiReject.test.ts`, `src/lib/api/safeFinancialApi.test.ts`, `src/lib/api/safeTaskApi.test.ts` (updates mocks to RPCs & fixes the 3 ESLint warnings so Gate 2 passes cleanly), wires `submitDepositRemote` -> `request_deposit_atomic`, updates `fetchSubmissionsForAgent` to batch-query `task_review_submitters`, and keeps `Task.expiresAt: string` (`""` when null) and `Submission.fraudRisk: "low" | "medium" | "high"` (default `"low"`).
- `W2-B` also owns `src/app/pages/auth/OTPVerification.tsx`.
- `W2-C` also owns `consultant-desk/frontend/src/components/Avatar.tsx` (replace inline `style=` with Tailwind classes).
- `W3-A` also owns `src/app/pages/user/AgentUpgrade.tsx` (upload KYC to `${user.id}/upgrade-${Date.now()}.jpg`).
- `W3-B` also makes `rewardUSD` read-only in `AgentTaskList.tsx` edit dialog and omits `reward_usd` from `editTaskRemote`.
- `W3-C` also wires `fetchAdminOverviewStatsRemote()` into `AdminTransactions.tsx` and ensures fail-closed `createKycSignedUrl` (zero fallback to raw DB URL).
- `W4-A` scopes JSX `style={{` guard with a documented allowlist for dynamic runtime transforms (`progress.tsx`, `chart.tsx`, `PublicBlog.tsx` reading bar, `AdminReports.tsx` chart bars).
