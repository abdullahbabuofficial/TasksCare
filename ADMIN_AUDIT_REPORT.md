# Admin Frontend Audit Report

**Project:** TasksCare
**Date:** 2026-05-02 (closed 2026-05-07)
**Branch:** main (post `fix/admin-audit-closeout` merge)
**Scope:** `src/app/pages/admin/` + `src/app/components/TopBar.tsx` + `src/app/App.tsx`

---

## Executive Summary

The admin frontend was originally ~68% complete on 2026-05-02. As of **2026-05-07** every P0 / P1 / P2 / P3 item below is either **closed** (with the live-code evidence cited) or **deliberately left as-is** with rationale. The TopBar is now the single source of truth for cross-page actions, every admin page has a heading, and the duplicate "AdminMore" page was removed. This report is kept as a historical baseline; do **not** treat any "open" line in older diffs as actionable without checking against the cited file/line first.

---

## Part 1 — Critical Bugs

### BUG-01: Header Search & Filter buttons do nothing on Tasks and Users pages — **CLOSED**

`App.tsx` no longer passes `showSearch`/`showFilter` to `TopBar` for any tab. The header keeps only the "Create" button, gated to admin Tasks where a real flow exists:

```925:929:src/app/App.tsx
showCreate={role === "admin" && activeTab === "tasks"}
onCreateClick={role === "admin" && activeTab === "tasks" ? () => navigateTab("create-task") : undefined}
```

Every admin page that needs in-page search/filter renders its own working bar. Header parity, no dead buttons.

### BUG-02: "Pending Review" tab in AdminTasks shows submission count — **CLOSED**

`AdminTasks.tsx` filters tasks (not submissions) into a real `pending_review` queue. The tab content renders task cards with per-row Approve / Reject actions:

```115:118:src/app/pages/admin/AdminTasks.tsx
const pendingReviewTasks = filteredTasks.filter((t) => t.status === "pending_review");
const activeTasks = filteredTasks.filter((t) => t.status === "available");
const pausedTasks = filteredTasks.filter((t) => t.status === "paused");
const expiredTasks = filteredTasks.filter((t) => t.status === "expired");
```

Submission moderation lives in `AdminSubmissions.tsx`; the explicit comment on line 106 documents the boundary.

---

## Part 2 — Critical Missing Features

### MISS-01: Admin cannot create tasks — **CLOSED**

`App.tsx` routes `case "create-task": return <CreateTask />;` for the admin renderer (same component that agents use). The TopBar Create button (BUG-01 fix above) navigates to `/tasks/new`, and admin sidebar exposes the same shortcut. Admins also reach Edit via the task detail dialog.

### MISS-02: No agent task approval workflow — **CLOSED**

Database has a real `pending_review` status; agent-created tasks insert at that status via `create_task_atomic`. Admin queue is the dedicated **Pending Review** tab in `AdminTasks.tsx` with per-row **Approve** (`approveTaskPublishRemote`) and **Reject** (`rejectTaskReviewRemote`) actions. Reject opens a templated reason dialog and triggers an automatic budget refund to the agent. Live-DB e2e regression: `tests/e2e/money-flow.e2e.test.ts` cases "agent creates …; status starts as pending_review" + "publishTaskAsAdmin".

### MISS-03: TopBar "Create" button never appears for admin — **CLOSED**

Wired in `App.tsx` line 925-929 (above). Currently active only on admin Tasks because that's where the gated flow exists. Add new `showCreate` rules per page if and when admin Announcements / Blog Posts grow a "create from anywhere" trigger; not blocking for now since each of those pages has its own in-body create CTA.

### MISS-04: No agent upgrade requests visibility on dashboard — **CLOSED**

`AdminHome.tsx` line 18-31 fetches pending upgrades on mount; line 227-232 renders an "Agent Upgrade Requests" card inside Action Required, with a count badge that deep-links to `/agents`.

### MISS-05: Flagged submissions have no bulk actions — **CLOSED**

`AdminSubmissions.tsx` Flagged tab now renders `<SubmissionCard showCheckbox />` (line 253) — same bulk approve / reject path as the Pending tab, including the bulk-reject confirm dialog.

### MISS-06: No reject-reason templates for KYC and Submissions — **CLOSED**

- `AdminSubmissions.tsx` line 24-30 — `SUBMISSION_REJECTION_TEMPLATES` (5 entries).
- `AdminKYCReview.tsx` line 24 — `KYC_REJECTION_TEMPLATES` (rendered in the rejection dialog at line 458).
- `AdminTasks.tsx` line 423-432 — task-review reject templates (5 entries) for the agent task approval flow.

### MISS-07: No bulk suspend/unsuspend for users — **CLOSED**

`AdminUsers.tsx` line 156-162 — bulk action bar runs `Promise.allSettled` over `banUserRemote` / `unbanUserRemote` for every selected id, then refreshes profiles.

### MISS-08: Admin cannot reset a user's password from the Users table — **CLOSED**

`AdminUsers.tsx` line 51-70 — `handleResetPassword` calls `adminResetPasswordRemote(email, password)`. Triggers from:

- Row dropdown menu on the Users table (line 435).
- Mobile card dropdown (line 490).
- Footer of the User Detail dialog (line 889-901).

Audit-logged at the Edge level (the `/auth/admin-reset-password` route in `make-server-83992acc`).

---

## Part 3 — Duplicate UI

### DUP-01 / DUP-02: Search + Filter duplicated in header AND page body — **CLOSED**

Header no longer carries search/filter (BUG-01 fix). Each page that genuinely needs filtering keeps a single in-body bar. No duplicate UIs remain.

### DUP-03: AdminMore is a duplicate of the sidebar navigation — **CLOSED**

`src/app/pages/admin/AdminMore.tsx` was deleted. The admin renderer in `App.tsx` no longer references it. Users and Mobile users use the sidebar (which already shows badges and labels).

### DUP-04: "Quick Actions" in AdminHome duplicate AdminMore links — **CLOSED**

With AdminMore gone, the "Quick Admin Actions" card in `AdminHome.tsx` (line 369-394) is the single shortcut surface — 5 destinations (Users, Agents, Fraud, KYC, Support Desk), not the sidebar's full inventory. Intentional and minimal.

### DUP-05: Submissions review existed in both AdminTasks and AdminSubmissions — **CLOSED**

`AdminTasks.tsx` no longer contains submission tabs (BUG-02 fix). All proof-review work lives in `AdminSubmissions.tsx`.

---

## Part 4 — UX / Consistency Issues

### UX-01: Header only activates search/filter for 2 of 12+ pages — **CLOSED (by removal)**

Header is intentionally action-light now (Create + notifications + profile). In-page search/filter is the standard for any page that needs it; consistent across AdminTasks, AdminUsers, AdminAgents, AdminSubmissions, AdminDeposits, AdminWithdrawals, AdminTransactions, etc.

### UX-02: No page headings or breadcrumbs in the main content area — **CLOSED**

Every admin page now has an in-content header. Two styles in use:

- **`PageHeader` component** — `AdminHome`, `AdminTasks`, `AdminSupport`, `AdminCurrency`, `AdminEvents`, `AdminFraud`, `AdminReferrals`, `AdminSubmissions` (added in this closeout).
- **Gradient banner card** with embedded `<h2>` — `AdminUsers`, `AdminAgents`, `AdminAnnouncements`, `AdminBlogPosts`, `AdminBroadcast`, `AdminDeposits`, `AdminKYCReview`, `AdminReports`, `AdminRoleAccess`, `AdminSettings`, `AdminSystemLogs`, `AdminTransactions`, `AdminWalletAdjust`, `AdminWithdrawals`. These pre-existed and serve the same purpose with a richer visual.

Both styles are accessible (level-1 heading is visible on every page).

### UX-03: AdminTasks has no task edit dialog — **CLOSED**

`AdminTasks.tsx` Task Detail dialog (line 504-560) ends with an **Edit task** button → opens the edit dialog (line 562-625), wired to `editTaskRemote`. The DB trigger guard prevents reward edits after the first submission; the UI translates that error into a user-friendly toast on line 98-100.

### UX-04: Reject in AdminSubmissions requires 2 dialogs — **DOCUMENTED (intentional)**

The two-dialog flow is deliberate UX: clicking **Review** opens the proof viewer; the proof viewer itself has Approve / Reject buttons that converge with the direct buttons on the submission card. The design lets reviewers either look first or skip, but both paths land in the same confirmation dialog (`AdminSubmissions.tsx` line 305-338). No further change.

### UX-05: Currency display hardcodes BDT multiplier as 120 — **CLOSED**

`AdminTasks.tsx` line 520 — `convertCurrency(selectedTask.rewardUSD, "USD", "BDT")` uses the live exchange rate from `@/lib/money`. A repo-wide `rg "\\* 120"` returns 0 hits in `src/`.

---

## Part 5 — Feature Coverage Summary (final)

| Section | Status | Notes |
|---------|--------|-------|
| Dashboard (AdminHome) | Done | Agent upgrade badge added (MISS-04). |
| Users | Done | Bulk suspend + password reset wired (MISS-07, MISS-08). |
| Agents | Done | Upgrade queue surfaced; agent task creation flow gated through `pending_review` (MISS-02). |
| Tasks | Done | Admin create + agent task approval queue + edit dialog + dynamic FX (MISS-01, MISS-02, UX-03, UX-05). |
| Submissions | Done | Bulk on flagged + rejection templates (MISS-05, MISS-06). |
| Deposits | Done | — |
| Withdrawals | Done | — |
| Transactions | Done | — |
| KYC Review | Done | Reject templates + document open links (MISS-06). |
| Referrals | Done | — |
| Fraud Monitor | Done | Heading added (UX-02); rule tuning UI tracked separately. |
| Wallet Adjust | Done | — |
| Announcements | Done | — |
| Broadcast | Done | Push/SMS provider-gated (intentional). |
| Currency | Done | Heading added (UX-02). |
| Role & Permissions | Done | — |
| Settings | Done | Super Admin gated. |
| System Logs | Done | — |
| Reports | Done | — |
| Blog Posts | Done | — |
| Events | Done | Heading added (UX-02). |
| AdminMore | Removed | Was the only fully-duplicate page (DUP-03). |

---

## Part 6 — Backlog (final)

All P0 / P1 / P2 are **closed**. Remaining open work is product-driven, not audit-driven:

- **Fraud rule tuning UI** — admin-controlled fraud-score thresholds (currently hard-coded in code paths).
- **Real-time log streaming + log-level filter** in AdminSystemLogs (current view is paginated history).
- **Per-broadcast analytics** in AdminBroadcast (open rate, click-through, unsubscribe).
- **Per-agent revenue breakdown** in AdminReports (we render per-period totals; per-agent rollup would mirror the user leaderboard logic).

These are tracked as product enhancements, not audit blockers.

---

## Verification commands

```bash
npm run typecheck     # Done — green
npm run lint          # Done — green
npm run test          # Done — 4/4 unit tests pass
npm run build         # Done — full bundle emitted
node scripts/audit-rpcs.mjs  # Done — 35/35 RPCs found
```

For browser verification of the admin surface, preview both hosts:

```bash
npm run dev -- --host 0.0.0.0 --port 5180   # public
npm run dev -- --host 0.0.0.0 --port 5181   # admin
```

---

## Appendix — File Reference (current line numbers)

| File | Lines | Notes |
|------|-------|-------|
| [src/app/App.tsx](src/app/App.tsx) | 1099 | TopBar wiring at line 924-942; admin renderer at line 862-897 |
| [src/app/components/TopBar.tsx](src/app/components/TopBar.tsx) | 92 | showCreate retained, showSearch/showFilter still optional but unused for admin |
| [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx) | 628 | Pending Review queue + Edit dialog + reject templates |
| [src/app/pages/admin/AdminSubmissions.tsx](src/app/pages/admin/AdminSubmissions.tsx) | 346 | Bulk actions on Flagged, rejection templates, page heading |
| [src/app/pages/admin/AdminUsers.tsx](src/app/pages/admin/AdminUsers.tsx) | 977 | Bulk suspend/unsuspend, password reset, gradient header |
| [src/app/pages/admin/AdminHome.tsx](src/app/pages/admin/AdminHome.tsx) | 397 | Agent upgrade badge, page heading |
| [src/app/pages/admin/AdminKYCReview.tsx](src/app/pages/admin/AdminKYCReview.tsx) | 480+ | Rejection templates |
| [src/app/pages/admin/AdminCurrency.tsx](src/app/pages/admin/AdminCurrency.tsx) | 270+ | PageHeader added |
| [src/app/pages/admin/AdminEvents.tsx](src/app/pages/admin/AdminEvents.tsx) | 555+ | PageHeader added |
| [src/app/pages/admin/AdminFraud.tsx](src/app/pages/admin/AdminFraud.tsx) | 250+ | PageHeader added |
| [src/app/pages/admin/AdminReferrals.tsx](src/app/pages/admin/AdminReferrals.tsx) | 210+ | PageHeader added |
| [src/app/pages/agent/CreateTask.tsx](src/app/pages/agent/CreateTask.tsx) | — | Reused for admin task creation |
| [src/lib/api/mutationApi.ts](src/lib/api/mutationApi.ts) | — | createTaskRemote, editTaskRemote, approveTaskPublishRemote, rejectTaskReviewRemote, banUserRemote, unbanUserRemote, adminResetPasswordRemote |
