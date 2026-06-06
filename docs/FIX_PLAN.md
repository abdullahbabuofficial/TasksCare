# TasksCare — Phased Fix Plan

_Companion to [COMPLETE_AUDIT_REPORT.md](./COMPLETE_AUDIT_REPORT.md). Finding IDs (A1, B2, …) refer to that report._

Guiding principle: **never show an operator a number or control that isn't real.** Phases are ordered by trust impact ÷ effort. Each phase is independently shippable; run the existing gates after each (`npm run typecheck && npm run lint && npm run test`, plus `npm run test:e2e:money-flow` for anything touching money RPCs).

Legend — effort: ⏱S (≤1h) · ⏱M (½ day) · ⏱L (1–2 days). Each item: **what → how → done-when**.

---

## Phase 0 — Stop the lies (quick wins, highest trust impact) ⏱S–M

Pure frontend; no migrations. Either hide a fake control or bind it to data that already exists.

- [ ] **A7 Agent payment displays** ⏱S — bind the bKash/bank rows to `user.paymentMethods` instead of the literal `01712345678` / "Not configured". **Done-when:** the cards reflect saved methods (or show "Not added").
- [ ] **B1 "Send Email" buttons** ⏱S — remove the per-row + bulk "Send Email" items (AdminUsers, AdminAgents) **or** disable them with a "Coming soon" tooltip. **Done-when:** no button claims to send email without doing so.
- [ ] **B2 "Save Draft"** ⏱S — hide the button (cleanest now) or wire it in Phase 4. **Done-when:** no no-op draft button.
- [ ] **A5 Fraud rules list** ⏱S — replace the static "rules" card with an honest read-only note ("Automated checks run server-side") until configurable rules exist. **Done-when:** UI no longer implies editable rules.
- [ ] **A6 "Fetch Live Rate"** ⏱S — remove the simulated button (admins set the rate manually) or move to Phase 4 to wire a real FX edge call. **Done-when:** no button fakes an API fetch.
- [ ] **A1/A2 Fake risk scores** ⏱S — until real scoring exists (Phase 4), **hide** the fraudRisk badge/filter (Withdrawals) and the riskScore line (KYC) rather than showing a constant. **Done-when:** no constant risk value is displayed as if computed.
- [ ] **A3 Platform Health / A4 announcement views** ⏱S — relabel the health tile as "Activity snapshot" (it's a heuristic) and remove the views/dismiss-rate stats until tracking exists. **Done-when:** no fabricated metric is labeled authoritative.

**Phase 0 acceptance:** a walkthrough of every admin page shows zero controls/metrics that are placeholders mislabeled as live.

---

## Phase 1 — Robustness: loading, error, confirm (Med) ⏱M–L

Cross-cutting; ship as one PR per layer (user pages, then admin pages).

- [ ] **D1 Loading + error states** ⏱L — introduce a tiny shared pattern (`useAsync`/`<AsyncBoundary>` or just `{loading?<Skeleton/>:err?<ErrorRetry onRetry/>:<content/>}`) and apply to every silent fetch listed in §D: AdminSubmissions, AdminKYCReview, AdminDeposits, AdminWithdrawals, AdminWalletAdjust, AdminAgents (upgrades), AgentReviews, UserBlog, UserEvents, UserReferral. Replace `.catch(()=>{})` with a surfaced error + retry. **Done-when:** every list distinguishes loading / error / empty.
- [ ] **D2 Confirmation dialogs** ⏱M — reuse `ConfirmDialog` before: AdminTasks bulk delete, AdminSubmissions bulk reject, AdminWalletAdjust debit, AdminUsers suspend/disable. **Done-when:** no destructive/bulk action fires without an explicit confirm.
- [ ] **D3 Bulk-reject reason** ⏱S — add a reason textarea to the bulk-reject flow (AdminSubmissions) and pass it through instead of the hardcoded `"Bulk rejected by admin"`. **Done-when:** workers see the admin's actual reason.
- [ ] **D4 Export error handling** ⏱S — wrap CSV exports (AdminTransactions, AgentReports) in try/catch; only toast success after the download is created. **Done-when:** a failed export shows an error, not a false success.

---

## Phase 2 — Truthful metrics, server-side (Med) ⏱L

Backend work so the Phase-0-hidden metrics can come back as real.

- [ ] **A1/A2 Real risk scoring** ⏱L — add a deterministic risk function (e.g. `withdrawal_risk(p_tx)` / `kyc_risk(p_user)` SECURITY DEFINER RPC, or a `meta.risk_score` written at insert) using signals already present: withdrawal amount vs wallet & history, withdrawal velocity, KYC status, account age. Surface it in Withdrawals/KYC. **Done-when:** risk varies per record and the High-Risk filter returns real rows.
- [ ] **E1 Admin aggregates RPC** ⏱L — add `admin_overview_stats()` (counts: users/agents/active/kyc_pending; sums: volume, pending deposits/withdrawals) and daily-aggregate RPCs for the charts, so KPIs/charts don't depend on capped client snapshots. Wire AdminHome/Users/Agents/Transactions/Reports to them. **Done-when:** KPIs are correct regardless of row caps; charts show full-range totals.
- [ ] **A3 Platform Health (optional)** ⏱M — if a real score is wanted, compute from `/admin/system-health` (DB health, pending queues) already exposed by the edge fn; otherwise leave as the relabeled snapshot from Phase 0.

---

## Phase 3 — Scale & money correctness (Med) ⏱M–L

- [ ] **E3 Pagination** ⏱L — server-side pagination (range queries) for AdminUsers, AdminTransactions, AdminTasks; keep the aggregates from Phase 2 for headline numbers. **Done-when:** tables work with >1k rows.
- [ ] **E2 Wallet freshness** ⏱S — UserWithdraw (and UserWallet) call `fetchWalletFromProfile()` on mount / before submit. **Done-when:** balance reflects server state on load.
- [ ] **F1 Money policy** ⏱M — decide & document: keep `numeric`→`number` (add a guard/test that no balance exceeds the safe range) **or** adopt a cents-integer / Decimal approach. Add round-trip tests for USD↔BDT. **Done-when:** a written policy + tests exist.
- [ ] **F2 Shared BDT formatter** ⏱S — extract `formatMoney(usd, currency)` to one util and replace the ~10 duplicated inline formatters. **Done-when:** one source of truth for currency display.

---

## Phase 4 — Implement the dead features (or formally drop them) ⏱M–L

Decide per feature: build the backend, or remove the UI for good.

- [ ] **B3 Agent notification prefs** ⏱S — persist the 4 toggles into `platform_settings` JSONB via `update_my_profile_settings` (same pattern as user notif prefs). **Done-when:** toggles round-trip.
- [ ] **B2 Task drafts** ⏱M — `task_drafts` table + `save_task_draft` / `list_my_task_drafts` RPCs, or store drafts in `platform_settings`. Wire Save Draft + a "Resume draft" entry. **Done-when:** a draft survives reload.
- [ ] **C2 Super-admin email setter** ⏱S — add a guarded field in AdminSettings (super-admin only) that writes `platform_settings.superAdminEmail` (the `guard_sensitive_platform_settings` trigger already protects it). Load it into context at startup so the gate isn't keyed off the `"Test@admin.com"` default. **Done-when:** the platform owner's email is configurable in-app.
- [ ] **C1 Role-permission matrix** ⏱L — **decide:** either (a) make RPCs/RLS consult `rolePermissions` (large, security-sensitive — design first), or (b) drop the matrix UI and document that authorization is role-based. Recommended: (b) now, (a) only if granular permissions are a real requirement. **Done-when:** the matrix either enforces or is gone.
- [ ] **B1 Email sending** ⏱M — if operators need it, add an edge endpoint `/admin/email-user` (Resend, role-gated, audited) and wire the buttons; else keep them removed from Phase 0. **Done-when:** the button either sends a real, audited email or doesn't exist.
- [ ] **C3 Broadcast push/SMS** ⏱L — wire FCM (push token table already exists) + an SMS provider, or remove those channel options. **Done-when:** selectable channels actually deliver.
- [ ] **A6 Real FX rate** ⏱M — if auto-rate is wanted, an edge endpoint that calls an FX API and updates `currency_usd_bdt`; else keep manual entry. **Done-when:** "Fetch" pulls a real rate or is gone.
- [ ] **A4 Announcement analytics** ⏱M — add `views`/`dismissals` columns + increment RPC + client tracking, then restore the stats. **Done-when:** counts reflect reality.

---

## Phase 5 — Polish (Low) ⏱S each

- [ ] **G2** Map real announcement `isRead`; **G3** map `kyc_submitted_at`; **G1** document leaderboard anonymization (or populate real fields).
- [ ] **H** Auth copy: defer the Register success toast wording; add a "KYC skipped" toast; show the prior rejection reason in the KYC-resubmit dialog.
- [ ] **I** Add light polling (or Supabase realtime) to UserEvents claim thresholds; optional for AdminSupport analytics.
- [ ] **C4** Backend constraint ensuring USD/BDT remain enabled in `supportedCurrencies`.

---

## Suggested sequencing & sizing

| Phase | Theme | Rough size | Risk |
|-------|-------|-----------|------|
| 0 | Hide/bind fake & dead UI | ~1 day | Very low (FE only) |
| 1 | Loading/error/confirm | ~2 days | Low |
| 2 | Real metrics (RPCs) | ~2–3 days | Med (new RPCs + e2e) |
| 3 | Scale + money | ~2–3 days | Med |
| 4 | Build/drop dead features | ~3–5 days | Med (scope per feature) |
| 5 | Polish | ~1 day | Low |

**Do Phase 0 first** — it's a day of work that removes every "this looks real but isn't" trap, which is the single biggest credibility risk in the current build. Phases 2/4 need migrations + an edge redeploy; run the live e2e money-flow suite and the standard gates before each production deploy, and follow the documented deploy order (DB → edge → frontends).
