# TasksCare — Complete UI ↔ Backend Audit Report

_Date: 2026-06-07 · Scope: every page (auth, public, user, agent, admin) + the API/data layer + the Supabase backend contract (RPCs, edge endpoints, tables)._

This report lists **verified** UI gaps and UI↔backend mismatches. Findings were produced by a fan-out audit and then **spot-checked against the real code**; four agent-reported "bugs" were investigated and **cleared as false positives** (see the bottom section) so they don't waste your time.

Severity: **High** = misleads operators or breaks a real flow · **Med** = robustness / scale / correctness gap · **Low** = polish.

The remediation order is in [FIX_PLAN.md](./FIX_PLAN.md).

---

## A. Fake / placeholder data shown as real (High)

These are the most important: an operator sees a number or control that looks authoritative but isn't backed by anything.

| # | Area | Finding | Evidence |
|---|------|---------|----------|
| A1 | Admin · Withdrawals | `fraudRisk` is hardcoded `"low"` for every withdrawal. The "High Risk" stat/filter therefore always shows 0. | [AdminWithdrawals.tsx:92](../src/app/pages/admin/AdminWithdrawals.tsx#L92) |
| A2 | Admin · KYC | `riskScore` hardcoded to `50` for every application ("Moderate") — no computation. | AdminKYCReview.tsx (`riskScore: 50`) |
| A3 | Admin · Home | "Platform Health" score is an arbitrary client-side formula (active/total, flagged penalty, deposit thresholds), not a real health metric. | AdminHome.tsx ~81-86 |
| A4 | Admin · Announcements | `views` and `dismissals` are always `0` — the `announcements` table has no such columns and nothing tracks them, yet the UI shows "views" / "dismiss rate". | AdminAnnouncements.tsx (`views: 0, dismissals: 0`) |
| A5 | Admin · Fraud | The fraud-rules list (Duplicate Device, Fake Screenshot, etc.) is a static hardcoded array with no fetch, no save, no enable/disable. Looks configurable; isn't. | AdminFraud.tsx ~236-254 |
| A6 | Admin · Currency | "Fetch Live Rate" just sets `120.50` and toasts "updated from API". No API call. | [AdminCurrency.tsx:74](../src/app/pages/admin/AdminCurrency.tsx#L74) |
| A7 | Agent · Settings | bKash number is the hardcoded literal `01712345678`; the bank row always renders "Not configured" even after a bank account is saved. | [AgentSettings.tsx:265](../src/app/pages/agent/AgentSettings.tsx#L265) |

## B. Dead UI — controls that do nothing (High)

| # | Area | Finding | Evidence |
|---|------|---------|----------|
| B1 | Admin · Users / Agents | "Send Email" (per-row + bulk) only fires `toast.info("Email sent…")`. No email is sent. | [AdminUsers.tsx:427](../src/app/pages/admin/AdminUsers.tsx#L427), [:489](../src/app/pages/admin/AdminUsers.tsx#L489); [AdminAgents.tsx:302](../src/app/pages/admin/AdminAgents.tsx#L302); bulk: AdminUsers.tsx ~162-169 |
| B2 | Agent · Create Task | "Save Draft" only toasts "Draft saved successfully" — no persistence, no `task_drafts` table. | [CreateTask.tsx:235](../src/app/pages/agent/CreateTask.tsx#L235) |
| B3 | Agent · Settings | 4 notification toggles (`notifySubmissions`, `notifyLowBudget`, `notifyCompletion`, `notifyEmail`) are never saved — `handleSave` omits them. | AgentSettings.tsx ~38-50 |

## C. Saved-but-not-enforced / contract mismatches (Med–High)

| # | Area | Finding | Evidence |
|---|------|---------|----------|
| C1 | Admin · Role Access | The role→permission matrix is persisted to `platform_settings.rolePermissions`, but backend RPCs/RLS authorize on the `role` column / `is_admin()` — they never read this matrix. It is effectively cosmetic. | AdminRoleAccess.tsx ~89-92; cross-ref RPCs in migrations |
| C2 | Admin · Settings / Role Access | Super-admin gate compares `user.email` to a default `"Test@admin.com"`; it's only overwritten if `platform_settings.superAdminEmail` loads, and there is **no UI to change it**. A real super-admin email must be seeded or admins are locked out of secrets/role templates. | AdminSettings.tsx ~68-82; AdminRoleAccess.tsx ~68 |
| C3 | Admin · Broadcast | Push + SMS channels are selectable but never delivered (provider-gated); the code filters them out and warns at send. Acceptable if intended, but it's a UI that implies capability. | AdminBroadcast.tsx ~142-184, 217 |
| C4 | Admin · Currency | USD/BDT "locked" and `supportedCurrencies` enable/disable is UI-only (saved as a CSV string); no backend constraint keeps USD/BDT enabled. | AdminCurrency.tsx ~44-64 |

## D. Robustness — missing loading/error states & confirmations (Med)

Pervasive pattern: `fetch().then(set).catch(()=>{})` (or `.catch(console.error)`) with no loading skeleton and no error surface, so a **failed fetch is indistinguishable from "no data"**.

- **Silent fetch / no loading state:** AdminSubmissions (`const _unused = isLoading` — never rendered), AdminKYCReview, AdminDeposits, AdminWithdrawals, AdminWalletAdjust (history), AdminAgents (upgrade requests), AgentReviews, UserBlog, UserEvents, UserReferral (settings). _Med._
- **No confirmation on destructive/bulk actions:** AdminTasks bulk delete (select-all → reject deletes many with no dialog), AdminSubmissions bulk reject, AdminWalletAdjust debit (only form validation + a value dialog). _Med._
- **Bulk reject uses a generic reason** `"Bulk rejected by admin"` instead of the admin's typed reason; the worker never sees the real reason. AdminSubmissions ~100-101. _Med._
- **Errors swallowed → false success:** several exports/imports toast "success" without a try/catch around the actual work (AdminTransactions export, AgentReports export). _Med._

## E. Scale / data-source correctness (Med)

- **Admin KPIs & charts are computed from capped client snapshots** (profiles ≈500, transactions ≈250). At scale the counts (Total Users, KYC Pending, volume charts, agent payout, top earners) **undercount** with no "showing N of M" indicator. Affected: AdminUsers, AdminAgents, AdminTransactions, AdminReports, AdminHome. → Move aggregates to server RPCs; paginate tables. _Med._
- **Wallet staleness:** UserWithdraw reads the initial `user.walletUSD` and computes pending client-side; it never calls `fetchWalletFromProfile()` on mount, so a balance changed on another device is stale. [UserWithdraw.tsx ~35-81]. _Med._
- **No pagination** on large admin tables (Users, Transactions, Tasks). _Med._

## F. Money representation (Med–Low)

- Money is JS `number` mapped from Postgres `numeric`. Safe below ~9×10¹⁵; effectively fine at platform scale but violates strict financial-precision practice. `mappers.ts` uses `Number(row.amount_usd)`. _Low (watch)._
- Two wallet columns (`wallet_usd`, `wallet_bdt`) with a hard `DEFAULT_USD_TO_BDT = 120` and per-page conversion. `money.ts` now rounds conversions to cents (fixed earlier), but **BDT formatting is duplicated** across ~10 pages instead of a shared helper. _Low._

## G. Mapper / model coverage gaps (Low)

- `mapLeaderboardEntry()` hardcodes `walletUSD:0, walletBDT:0, kycStatus:"approved", status:"active"` — fine if intentional anonymization, but undocumented. mappers.ts ~322-340.
- `mapAnnouncementRow()` hardcodes `isRead:false` — banner can't reflect real read state. mappers.ts ~296.
- `profiles.kyc_submitted_at` exists in DB (20260502180000) but is never mapped into the `User` model.
- `User.totalEarnings/totalReferrals/completedTasks` only populated for leaderboard rows, `undefined` on the session profile — pages relying on them can show blanks. _Low._

## H. Auth / onboarding polish (Low)

- Register shows "Details saved. Please verify your email" before any send — but the OTP **is** sent when `OTPVerification` mounts (`/auth/send-otp`), so the flow works; wording is just slightly early. _Low (not broken)._
- "Skip for now" on KYC gives no confirmation toast; KYC resubmit dialog doesn't surface the prior rejection reason. _Low._
- `completeSupabaseOnboarding` builds an empty profile patch when KYC is skipped (no-op update) — harmless but sloppy. _Low._

## I. Real-time freshness (Low, mostly acceptable)

No polling/subscriptions for: event-claim availability (UserEvents), support analytics (AdminSupport), agent payout estimates (AgentWallet), wallet balance. Acceptable for admin/analytics; worth polling for UserEvents claim thresholds.

---

## Investigated & CLEARED (false positives — do not action)

These were reported by sub-agents but **disproved by reading the code**. Listed so nobody re-chases them:

1. ❌ *"All auth pages are never rendered / dead code."* — **False.** [App.tsx:553-609](../src/app/App.tsx#L553) imports and renders Login, Register, OTPVerification, RoleSelection, KYCForm inside `AuthFlow`. (Agent cited a non-existent "AuditTracker".)
2. ❌ *"UserReferral uses `ref.commissionsEarned` which doesn't exist."* — **False.** It's defined in [models.ts:128](../src/lib/models.ts#L128) and populated in [mappers.ts:279](../src/lib/api/mappers.ts#L279).
3. ❌ *"`deleteTaskRemote` is dead code."* — **False.** Used in [AgentTaskList.tsx:61](../src/app/pages/agent/AgentTaskList.tsx#L61) and [AdminTasks.tsx:158/191](../src/app/pages/admin/AdminTasks.tsx#L158).
4. ❌ *"UserLeaderboard rank off-by-one (first place shows '—')."* — **False.** [UserLeaderboard.tsx:91-93](../src/app/pages/user/UserLeaderboard.tsx#L91) uses `findIndex(...) + 1`, so `#1` and `—` are both correct.

---

## Health by area (verified)

| Area | Health | Notes |
|------|--------|-------|
| Public site | 🟢 Good | Contact + newsletter wired (rate-limited RPCs); static pages fine. |
| Auth / onboarding | 🟢 Good | Rendered + wired (OTP, reset, KYC upload). Minor copy/UX nits only. |
| User (worker) | 🟡 Fair | Core flows work; gaps are robustness (loading/error/retry), wallet staleness, currency-format duplication. |
| Agent | 🟡 Fair | Real create/deposit/review; **dead UI** (Save Draft, notif toggles) + hardcoded payment displays. |
| Admin · finance/mgmt | 🟠 Warning | Real RPC wiring, but **fake risk/health metrics**, dead "Send Email", missing confirmations & loading states, capped-snapshot stats. |
| Admin · system/content | 🟠 Warning | Blog/events/mailbox/support/logs wired; **simulated FX rate, cosmetic role matrix, fake fraud rules, 0-views announcements, super-admin email config gap**. |
| API / backend contract | 🟢 Good | Every RPC & edge endpoint the frontend calls exists; all admin endpoints role-gated. Gaps are mapper coverage + money precision policy, not broken calls. |

**Bottom line:** the backend contract is solid and there are **no broken API calls**. The real work is (1) stop showing fake/placeholder metrics, (2) remove or implement dead controls, (3) add loading/error/confirm states, and (4) move admin aggregates server-side for scale.
