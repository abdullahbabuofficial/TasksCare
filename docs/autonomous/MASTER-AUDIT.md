# TasksCare — Chief Architect Consolidated Audit (`MASTER-AUDIT.md`)

**Date:** 2026-12-22 · **Baseline Commit:** `7b2999b` · **Sources:** 8 independent read-only specialist discovery agents (`D01–D14`), deduplicated by root cause.

## Deduplicated Severity Totals

| Severity | Deduplicated Root Causes | Primary Domains |
|---|---:|---|
| **P0 (Critical Release Blocker)** | **14** | DB Financial Exploits (6), Edge Auth Escalation (2), CI/CD & Supply Chain (3), Frontend/Consultant UX Blockers (3) |
| **P1 (Major Functionality / Security / A11y)** | **22** | DB RLS/Self-Service RPCs (6), Edge OTP/CORS/FCM (3), CSV/Storage Security (2), Frontend Bugs/Perf/Contrast/A11y (11) |
| **P2 (Quality / Maintainability / Coverage)** | **16** | Indexes & Schema Drift, Email Worker Reliability, Silent Error Swallowing, Payment Picker Parity, Pagination & Test Gaps |
| **P3 (Polish & Defense-in-Depth)** | **8** | Minor UI/A11y nits, HSTS/CSP tightening, Edge fetch timeouts, TOCTOU micro-hardening |

---

## P0 — Critical Release Blockers (14 Deduplicated)

| ID | Domain | Finding & Verified Locations | Root Cause |
|---|---|---|---|
| **P0-01** | DB / Financial | `agent_approve_submission` & `agent_reject_submission` `p_agent_id` spoofing (`20260507073000:241-275`, `20260502120000:529-568`) | `SECURITY DEFINER` RPCs check `profiles.role` & `tasks.created_by` against caller-supplied `p_agent_id` instead of `auth.uid()`. Any worker can approve their own submission. |
| **P0-02** | DB / Financial | Infinite wallet minting & moderation bypass via direct `UPDATE public.tasks` + `archive_task` (`tasks_update_owner`, `guard_task_updates`, `archive_task`) | Direct owner `UPDATE` permits inflating `reward_usd`, restoring `slots_available`, or setting `status = 'available'` from `pending_review`/`expired`, then refunding via `archive_task`. |
| **P0-03** | DB / Financial | Unconstrained direct `INSERT` on `public.transactions` (`20260429173000:158-173`) | `transactions_insert_withdrawal_allowed` permits zero-balance `withdrawal` inserts (reject-to-mint) and forged `earning`/`commission` rows even by suspended users. |
| **P0-04** | DB / Financial | Unbounded escrow drain in `approve_submission` / `agent_approve_submission` (`20260507073000:88-415`, `archive_task`) | Neither approval RPC verifies `v_task.slots_available > 0` or `v_task.status in ('available','paused')`; `archive_task`/`auto_expire_tasks` refund without rejecting pending submissions. |
| **P0-05** | DB / Integrity | Direct `INSERT` on `public.task_submissions` allows self-setting `status = 'approved'` (`submissions_insert_self`, `guard_task_submission_integrity`) | Policy lacks `status = 'pending'`, and `BEFORE INSERT` trigger never forces `status := 'pending'`, enabling instant milestone prize claims. |
| **P0-06** | DB / DR Safety | Missing `CREATE TRIGGER` DDL for `trg_guard_task_budget_integrity` and `trg_guard_task_submission_integrity` (`20260502140000`) | Fresh DB / `supabase db reset` / DR restore has zero task-escrow enforcement because triggers only existed out-of-band. |
| **P0-07** | Edge / Security | Normal Admin can reset Super Admin's (and any Admin's) password (`make-server-83992acc/index.ts:895-982`) | `/auth/admin-reset-password` only calls `requireAdminUser` without checking target `role` or `platform_settings.superAdminEmail`. |
| **P0-08** | Edge / Security | Unauthenticated self-provisioning of `agent` role & `newUserRegistration` kill-switch bypass (`make-server-83992acc/index.ts:698-768`) | `/auth/register-confirmed` trusts client-supplied `role: "agent"` via service-role insert and skips `newUserRegistration` check. |
| **P0-09** | Supply Chain | Critical `@capacitor/android` Same-Origin Proxy Bypass (`package.json:55`, `GHSA-rvm3-566m-v7fv`) | Installed `8.3.1` is vulnerable (`8.0.0–8.3.4`); requires `>=8.3.5`. Also High `ws` (`8.0.0–8.22.2`) in root & consultant desk. |
| **P0-10** | CI/CD / Security | Shell command injection in `.github/workflows/cloudflare-pages.yml:26-30,165-169,300` & hardcoded `Test@1234` prod scripts (`scripts/*.mjs`) | `workflow_dispatch` `deploy_branch` interpolated directly into bash; seed/smoke scripts commit `Test@1234` defaulting to production ref `zrkulovinrubcegrnxwv`. |
| **P0-11** | DB / Analytics | `admin_daily_volume(3650)` 21,900-subquery bomb + PostgREST `max_rows = 1000` truncation (`20260608000000:60-124`, `AdminHome/Agents/Reports/Transactions`) | Calling with 3650 days executes 21.9k correlated subqueries and returns only 2016–2019 all-zero rows for Admin lifetime KPIs! |
| **P0-12** | Frontend / A11y | `CreateTask` requirement inputs unmount & lose focus on every keystroke (`src/app/pages/agent/CreateTask.tsx:457-468`) | React `key` embeds controlled text (`req.substring(0, 30)`); also omits `refreshTasks()`/`refreshProfile()` after creation. |
| **P0-13** | Consultant Desk | 3-pane layout collapses/overflows `< 1024px`, infinite realtime/fetch loop, and infinite loading traps (`DeskShell.tsx`, `InboxPage.tsx`, `TicketPage.tsx`, `App.tsx`, `AuthProvider.tsx`) | Fixed `380px + 320px` `shrink-0` panes fail 320–1024px reflow; `users` state in `loadUsersFor`/realtime deps loops infinitely; `!ticket` / `!profile` share `loading` branch forever. |
| **P0-14** | Frontend / Perf | Unbounded N+1 RPC & Storage signing storms + Worker task list HTTP 414 URI blowup (`AdminWithdrawals`, `AdminKYCReview`, `mutationApi.ts:589`, `remoteData.ts:194-213`) | `not.in.(uuid1,uuid2,...)` in GET query breaks at ~300 completed tasks; `mapReviewSubmissionRows` fires up to 1,000 parallel `createSignedUrl` calls; `AdminWithdrawals`/`AdminKYCReview` fire 1 risk-score RPC per row. |

---

## P1 — Major Functionality, Security & Accessibility Defects (22 Deduplicated)

1. **P1-01 (DB AuthZ):** `is_admin()`, `is_consultant()`, `is_super_admin()`, `requireAdminUser()`, support RPCs, inline RLS subqueries, and Consultant Desk `<Gate>` ignore `status = 'active'` — suspended admins/consultants keep full access. `requireSuperAdminUser()` also falls back to `"Test@admin.com"`.
2. **P1-02 (DB Broken Feature):** `request_kyc_review` & `request_account_deletion` (`20260507070000`) omit `set_config('taskscare.bypass_profile_guard', 'on', true)`, causing 100% failure for normal users/agents; Super Admin can also self-delete.
3. **P1-03 (DB + API Broken Feature):** `rejectDepositRemote` (`mutationApi.ts:380-393`) executes direct `UPDATE transactions` with **no `FOR UPDATE` RLS policy** -> silent 0-row no-op + false audit log; needs `reject_deposit_atomic` RPC.
4. **P1-04 (DB + API Integrity):** `rejectSubmissionRemote` / `flagSubmissionRemote` can overwrite already-`approved` submissions (`guard_task_submission_status_changes` only blocks `new.status = 'approved'`); needs terminal-state guard + atomic RPCs.
5. **P1-05 (DB + API Atomicity):** `approveAgentUpgradeRemote` (`mutationApi.ts:1270-1288`) splits request update and profile role update across two browser calls with no `pending` guard or audit log; needs atomic RPC.
6. **P1-06 (DB Security):** `profiles_insert_own` allows unguarded client profile insert; `profiles_select_task_review_participants` exposes submitters' full `profiles` PII (KYC URLs, bank/bKash accounts, phone, address) to Agents; `adjust_wallet_admin` / `increment_wallet_usd` bypass Super Admin/admin lock.
7. **P1-07 (API Broken Query):** `fetchAdminEventClaimsRemote` (`remoteData.ts:632`) fails with PostgREST `PGRST201` ambiguous FK join (`user:profiles(full_name, email)` -> needs `user:profiles!event_claims_user_id_fkey(...)`).
8. **P1-08 (Storage Security):** Missing bucket-level `allowed_mime_types` and `file_size_limit` on `avatars` (public bucket allows `image/svg+xml` XSS!), `task-proofs`, `kyc-documents`, `support-attachments`; client `assertImageFile`/`assertProofImageFile`/`uploadImageToStorage` allow SVG or skip checks.
9. **P1-09 (Edge Security):** Pre-registration account hijack (no `registrationToken` binding `/auth/verify-otp` -> `/auth/register-confirmed`), weak `Math.random()` OTPs, spoofable `x-forwarded-for` before `cf-connecting-ip`, non-constant-time HMAC compare, `password-reset-83992acc` fail-open CORS + localhost fallback, wildcard CORS on webhook functions, unvalidated OTP `purpose`.
10. **P1-10 (CSV Security):** CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) + unescaped headers across `src/lib/exportCsv.ts`, `src/lib/csv.ts`, and `AgentWallet.tsx:65-75`.
11. **P1-11 (Frontend Financial Bug):** `UserWithdraw.tsx:167-172,399` double-converts USD→BDT by 120× (`$10` -> `≈ ৳144000`), and `TaskDetails.tsx:166` / `AdminTasks.tsx:285,383,385` omit USD→BDT conversion (`formatCurrency` instead of `formatMoney`).
12. **P1-12 (Frontend Broken Flow):** `UserSettings` advertises saved payout accounts pre-fill `UserWithdraw`, but `UserWithdraw` never reads `user.paymentMethods`.
13. **P1-13 (Frontend Routing & Dead CTAs):** `/blogs` route collision ejects logged-in users/agents to `PublicSite`; `NotificationDropdown` "View All Notifications" is dead for `agent`/`admin`; `ProfileDropdown` shows dead "Profile" for `admin`.
14. **P1-14 (Frontend Mobile Overlap & Modals):** `TaskDetails.tsx:269-272` sticky submit bar overlaps floating `BottomNav` (and uses inline `style=`); `AlertDialogContent` & top/bottom `SheetContent` lack `max-h`/`overflow-y-auto`; `SupportChatDialog` header lacks right clearance for close `X`.
15. **P1-15 (WCAG Contrast):** Severe contrast failures (`1.10:1`–`2.77:1`) in `AdminBroadcast`, `AdminWalletAdjust`, `UserReferral`, `AdminRoleAccess`, `UserLeaderboard`, `PaymentMethodIcon.tsx:127` (`text-foreground` on white `.pay-logo-3d` in dark mode), `alert.tsx:13`, `AuthenticatedApp.tsx:1256`, Consultant Desk `text-slate-500`, and bare `text-destructive`/`text-warning`/`text-success` on `/10`–`/20` tints.
16. **P1-16 (WCAG Keyboard & Landmarks):** Keyboard-inoperable cards (`UserHome`, `UserBlog`, `AgentHome`, `AdminTransactions`), invisible focus ring on `UserWithdraw` payment radios, missing `<h1>` across User/Agent/Admin pages + auth edge `<main>`, Consultant Desk skip-link/labels/`aria-label`/`prefers-reduced-motion`/reflow.
17. **P1-17 (Consultant Desk CSP Violation):** `consultant-desk/frontend/src/App.tsx:53-55` passes inline `toastOptions={{ style: ... }}` blocked by `style-src-attr 'none'` in `consultant-desk/frontend/public/_headers`. Also missing `consultant-desk/frontend/public/_redirects`.
18. **P1-18 (Frontend Performance):** `AppContext` 2×–4× startup bulk-fetch storm & uncleaned 45s timer; `UserEvents` 30s `setInterval` unmounts prize grid & polls hidden tabs; `vite.config.ts` greedy `id.includes('react')` leaks `lucide-react` into `vendor-react`.
19. **P1-19 (CI/CD Security & Gates):** Missing `permissions:` in `ci.yml` & `production-quality-gate.yml`, workflow-wide secrets + uncleaned `.email-worker-secrets.json` in `cloudflare-email-worker.yml`, `consultant:ci` & `typecheck:email-worker` skipped in CI, `cancel-in-progress: true` on `main` deploys, concurrent prod-mutating E2E race.
20. **P1-20 (Build/Git Hygiene):** Accidental Gradle `9.7.1` bump breaks Android AGP `8.13.0`; `7b2999b` committed generated files (`consultant-desk/frontend/tsconfig.tsbuildinfo`, `vite.config.js`, `vite.config.d.ts`, `supabase/.branches/_current_branch`); real Cloudflare IDs in `.env.example`.
21. **P1-21 (Edge Legacy FCM):** `support-reply-notify` and `task-available-notify` call shut-down `fcm.googleapis.com/fcm/send` and read `FCM_SERVER_KEY` (mismatching `FIREBASE_SERVER_KEY`), without DB error checking. *(Note: Full FCM HTTP v1 migration requires a Google Service Account credential secret not present locally — we will harden error handling, CORS, token pagination, and document the FCM v1 service-account requirement explicitly.)*
22. **P1-22 (QA & Security Tests):** 0 tests for CSV formula injection, `renderMarkdown` XSS, `UserWithdraw` BDT math, `siteUrl.ts`, and `consultant-desk/frontend` CSP/UI; 3 ESLint warnings in tests; `eslint.config.mjs` omits `consultant-desk/frontend/src/**`.

---

## Key P2 Items Included in This Remediation Cycle

- Hot DB composite indexes (`transactions`, `task_submissions`, `tasks`, `profiles`, `audit_log`, `support_tickets`, `announcements`, `agent_upgrade_requests`, `event_claims`, `contact_messages`, `blog_subscribers`) + safe numeric parsing in `enforce_transaction_minimums` / `enforce_task_reward_minimum` + `support_tickets` user-update trigger + `agent_upgrade_requests` insert guard + `admin_overview_stats` role filter + `audit_log` writes on deposit/withdrawal RPCs.
- Resolve KYC paths via `createKycSignedUrl()` in `AdminUsers` / `AdminKYCReview`; sanitize `isSafeImageUrl()` in `UserBlog`/`AdminBlogPosts`; force `download` on mailbox attachments & neutralize active MIME types in `cloudflare/email-worker/src/index.ts` (plus compensating cleanup on attachment failure).
- Fix `Consultant Desk` Inbox tab counts, `AgentReviews` showing `flagged` submissions, `UserHelp` stale FAQ / fake phone number, `AdminHome` `kycPending` stat wiring, `AdminBroadcast` persistent history from `audit_log`, `O(N)` referral count, `deleteTaskRemote` -> `archiveTaskRemote`, `mappers.ts` `consultant` role & synthetic `fraudRisk` fix, unlabeled checkboxes/selects/dialogs, and inline `style={{ maxHeight }}` cleanup in `UserBlog`/`AdminBlogPosts`.
