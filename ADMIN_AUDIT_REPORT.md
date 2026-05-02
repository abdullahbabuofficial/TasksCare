# Admin Frontend Audit Report
**Project:** TasksCare  
**Date:** 2026-05-02  
**Branch:** fix/money-flow-hardening  
**Scope:** `src/app/pages/admin/` + `src/app/components/TopBar.tsx` + `src/app/App.tsx`

---

## Executive Summary

The admin frontend is approximately **68% complete**. The core financial and user-management flows are solid. However, several critical features are missing (task creation, agent task approval queue), a structural bug makes the header action buttons non-functional on key pages, and almost every page duplicates UI controls that should be centralised in the header only. This report lists every issue, ranked by severity.

---

## Part 1 — Critical Bugs (Broken Right Now)

### BUG-01: Header Search & Filter buttons do nothing on Tasks and Users pages

**File:** [src/app/App.tsx](src/app/App.tsx#L873-L886)

```tsx
// App.tsx line 873-886 — TopBar is rendered with NO onSearchClick / onFilterClick handlers
<TopBar
  showSearch={activeTab === "tasks" || activeTab === "users"}
  showFilter={activeTab === "tasks" || activeTab === "users"}
  // ❌ onSearchClick is never passed
  // ❌ onFilterClick is never passed
  ...
/>
```

`showSearch` and `showFilter` are `true` on the Tasks and Users tabs so the icons appear in the header. But because `onSearchClick` and `onFilterClick` are never wired up, clicking those header buttons does **nothing**. Each page already has its own embedded search/filter that works — the header icons are silent duplicates.

**Fix:** Either wire the handlers so the header buttons trigger the page-level search/filter state, or remove `showSearch`/`showFilter` from App.tsx and rely solely on the in-page controls (the cleaner option — see Part 3).

---

### BUG-02: "Pending Review" tab in AdminTasks shows submission count, not pending task count

**File:** [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx#L203-L205)

```tsx
// Line 203 — label says "Pending Review" but pendingSubmissionCount is user submissions,
// not tasks waiting for agent-task approval
<TabsTrigger value="pending">
  Pending Review ({pendingSubmissionCount})   // ← this is submission count
</TabsTrigger>
```

The tab content (lines 247–261) also renders submission cards, not task cards. An admin clicking "Pending Review" inside the **Tasks** page sees user proof submissions — a completely different entity. This is confusing and logically wrong. Pending task-submissions belong in **AdminSubmissions**, not AdminTasks.

**Fix:** Remove this tab from AdminTasks entirely. If you add an agent-task approval queue (see MISS-01 below), replace it with that.

---

## Part 2 — Critical Missing Features

### MISS-01: Admin cannot create tasks

**File:** [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx)

`AdminTasks.tsx` has zero "Create Task" button or form. Admins can only moderate tasks that agents already created. The API function `createTaskRemote` exists in [src/lib/api/mutationApi.ts](src/lib/api/mutationApi.ts) and the full `CreateTask` form exists at [src/app/pages/agent/CreateTask.tsx](src/app/pages/agent/CreateTask.tsx) — it just isn't accessible to admins.

**What's needed:**
- A "Create Task" button in the TopBar header (use the existing `showCreate` / `onCreateClick` props — currently never used for admin)
- Reuse or adapt the `CreateTask` component, rendering it as a dialog or route under the admin tasks page

---

### MISS-02: No agent task approval workflow

**File:** [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx)

Agents create tasks and they go live immediately (status `open` or `available`). There is no state where an agent-submitted task sits as `pending` awaiting **admin approval before going live**. The "Approve" action on a task card (`updateTaskStatusRemote(id, "available")`) just changes an already-existing task status — it is not a real approval gate.

The database `tasks` table supports a `status` of `"open"` but there is no admin queue that catches newly created agent tasks before they are visible to users.

**What's needed:**
- A `pending_review` status (or reuse `open`) for tasks just created by agents
- A dedicated "Awaiting Approval" tab in AdminTasks that surfaces only those tasks
- Approve → sets status `available`; Reject → sets status `expired` or deletes

---

### MISS-03: TopBar "Create" button never appears for any admin page

**File:** [src/app/App.tsx](src/app/App.tsx#L873-L886)  
**File:** [src/app/components/TopBar.tsx](src/app/components/TopBar.tsx#L72-L77)

`TopBar` has a fully-built `showCreate` / `onCreateClick` prop that renders a "+ Create" button. In `App.tsx`, this is never set to `true` for any admin tab. The header "Create" affordance therefore never appears anywhere in the admin UI.

**What's needed:**
- Pass `showCreate={activeTab === "tasks"}` and `onCreateClick={() => setShowCreateTask(true)}` in App.tsx
- Same pattern for Announcements and Blog Posts where an admin-initiated "Create" is natural

---

### MISS-04: No dedicated "Agent Upgrade Requests" visibility on dashboard

**File:** [src/app/pages/admin/AdminHome.tsx](src/app/pages/admin/AdminHome.tsx)

`AdminHome` shows pending deposits, withdrawals, submissions, and KYC counts as action items — but not pending agent upgrade requests. `fetchAgentUpgradeRequestsRemote` is called only inside `AdminAgents.tsx` on component mount. The dashboard has no badge or shortcut for this queue.

---

### MISS-05: Flagged submissions in AdminSubmissions have no bulk actions

**File:** [src/app/pages/admin/AdminSubmissions.tsx](src/app/pages/admin/AdminSubmissions.tsx#L251-L257)

The Pending tab renders `<SubmissionCard showCheckbox />` enabling bulk select. The Flagged tab renders `<SubmissionCard />` (no checkbox), so bulk approve/reject is silently unavailable on flagged items. Flagged submissions can pile up with no batch-processing tool.

---

### MISS-06: No reject-reason templates for KYC and Submissions

**Files:** [src/app/pages/admin/AdminKYCReview.tsx](src/app/pages/admin/AdminKYCReview.tsx), [src/app/pages/admin/AdminSubmissions.tsx](src/app/pages/admin/AdminSubmissions.tsx)

Both rejection flows use a free-text textarea with no predefined templates. Admins have to type the same reasons repeatedly. The backend `rejection_reason` field supports any string.

---

### MISS-07: No bulk suspend/unsuspend for users

**File:** [src/app/pages/admin/AdminUsers.tsx](src/app/pages/admin/AdminUsers.tsx)

`AdminUsers` supports bulk export and bulk access-restriction but not bulk suspend. Suspending users is single-record only (confirm dialog per user). The API `banUserRemote` / `unbanUserRemote` are single-call functions that could be run in parallel like the existing bulk export.

---

### MISS-08: Admin cannot directly reset a user's password from the Users table

**File:** [src/app/pages/admin/AdminSettings.tsx](src/app/pages/admin/AdminSettings.tsx)

`adminResetPasswordRemote(email, newPassword)` exists in the API and is accessible only from the Super Admin console in Settings. Regular admins managing users have no password-reset option from the Users page.

---

## Part 3 — Duplicate UI (Things That Exist Twice)

This is the core UX problem. The TopBar was designed to be the single location for cross-page actions (search, filter, create). But every admin page also embeds its own search bar and filter button at the top of its body. The result is redundant controls — and for Tasks/Users, a non-functional header set (BUG-01).

### DUP-01: Search bar duplicated in header AND page body

| Page | Header (TopBar) | Page Body | Impact |
|------|-----------------|-----------|--------|
| AdminTasks | ✅ showSearch (broken — no handler) | ✅ `<Input placeholder="Search tasks...">` line 181 | Two search UIs, one broken |
| AdminUsers | ✅ showSearch (broken — no handler) | ✅ `<Input placeholder="Search users...">` | Two search UIs, one broken |
| AdminAgents | ❌ not in header | ✅ inline search in page | Fine but inconsistent |
| AdminSubmissions | ❌ not in header | ✅ inline search line 186 | Fine but inconsistent |
| AdminDeposits | ❌ not in header | ✅ inline search | Fine but inconsistent |
| AdminWithdrawals | ❌ not in header | ✅ inline search | Fine but inconsistent |
| AdminTransactions | ❌ not in header | ✅ inline search | Fine but inconsistent |

**Recommended fix:** Remove in-page search/filter bars from all admin pages. Wire the `TopBar` `onSearchClick` → opens a search sheet or focuses a search input. Apply this consistently to all pages that need it (not just tasks and users). This is the "header actions only" approach the user wants.

---

### DUP-02: Filter button duplicated in header AND page body

Same as DUP-01. Every page that has a search bar also has a `<Button><Filter /></Button>` right next to it. For tasks and users this also appears as a (broken) icon in the header. The filter dialog logic lives inside each page, not shared.

---

### DUP-03: AdminMore is a duplicate of the sidebar navigation

**File:** [src/app/pages/admin/AdminMore.tsx](src/app/pages/admin/AdminMore.tsx)

`AdminMore` is a "Control Center" page that renders quick-link cards to every other admin section — the exact same set of links already in `DesktopSidebar.tsx` and `MobileSidebar.tsx`. Its only unique value is showing badge counts (pending deposits, KYC, etc.). That badge information belongs on the **Dashboard** (AdminHome) or in the sidebar itself, not as a separate page.

---

### DUP-04: "Quick Actions" in AdminHome duplicate AdminMore links

**File:** [src/app/pages/admin/AdminHome.tsx](src/app/pages/admin/AdminHome.tsx)

AdminHome has a "Quick Actions" card at the bottom with shortcut buttons. AdminMore also has the same shortcuts as its primary content. Both pages exist in the navigation sidebar under different names.

---

### DUP-05: Submissions review exists in both AdminTasks and AdminSubmissions

**Files:** [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx#L247-L276), [src/app/pages/admin/AdminSubmissions.tsx](src/app/pages/admin/AdminSubmissions.tsx)

AdminTasks contains a "Pending Review" tab and a "Flagged" tab that render submission cards (proof, user name, task title). AdminSubmissions is the dedicated page for the same data with full functionality (approve/reject dialogs, bulk actions, rejection reasons). The AdminTasks tabs are a read-only subset of AdminSubmissions with no actions — they should be removed.

---

## Part 4 — UX / Consistency Issues

### UX-01: Header only activates search/filter for 2 of 12+ pages that need it

In `App.tsx` lines 874–875, `showSearch` and `showFilter` are only `true` for `tasks` and `users`. But AdminAgents, AdminSubmissions, AdminDeposits, AdminWithdrawals, AdminTransactions, AdminKYCReview, AdminFraud, AdminBroadcast, AdminSystemLogs — all have search/filter needs. The header is inconsistently activated.

---

### UX-02: No page headings or breadcrumbs in the main content area

Every admin page starts with either a search bar or a stat card — there is no visible page title (e.g., "Users", "Submissions"). On mobile, the sidebar is hidden and the top bar only shows "TasksCare". A user navigating to `/kyc-review` has no visible confirmation of where they are except the sidebar highlight.

---

### UX-03: AdminTasks has no task edit dialog accessible from the UI

The API `editTaskRemote` exists. The `AdminTasks` detail dialog (lines 346–395) shows task info but has no "Edit" button. Admins can only view, approve, pause, or delete — not correct a task's title, description, or reward.

---

### UX-04: Rejection in AdminSubmissions requires 2 dialogs (view → review action)

Clicking "Review" on a submission opens a proof-view dialog. To reject, the admin clicks "Reject" inside that dialog, which opens a second dialog asking for a reason. The "Reject" button on the card itself (`onClick={() => { setSelectedSubmission(s); setReviewAction("reject"); }}`) skips the proof view and goes directly to the reason dialog — inconsistent behavior.

---

### UX-05: Currency display hardcodes BDT multiplier as 120

**File:** [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx#L361)

```tsx
formatCurrency(currency === "USD" ? selectedTask.rewardUSD : selectedTask.rewardUSD * 120, currency)
```

The exchange rate is hardcoded as `120`. The dynamic rate from `AdminCurrency.tsx` and `platform_settings` is not used here. If the rate changes, this display goes stale.

---

## Part 5 — Feature Coverage Summary

| Section | Status | Missing |
|---------|--------|---------|
| Dashboard (AdminHome) | ✅ Good | Agent upgrade request badge |
| Users | ✅ Good | Bulk suspend, password reset from table |
| Agents | ⚠️ Partial | No agent creation, no task approval queue |
| Tasks | ❌ Incomplete | No admin task create, no agent task approval, duplicate submission tabs |
| Submissions | ✅ Good | Bulk actions on flagged, rejection templates |
| Deposits | ✅ Good | — |
| Withdrawals | ✅ Good | — |
| Transactions | ✅ Good | — |
| KYC Review | ⚠️ Partial | Rejection templates, document zoom |
| Referrals | ✅ Good | — |
| Fraud Monitor | ⚠️ Partial | Fraud rule tuning UI, fraud score config |
| Wallet Adjust | ✅ Good | — |
| Announcements | ✅ Good | — |
| Broadcast | ⚠️ Partial | SMS/Push provider-gated, no per-broadcast analytics |
| Currency | ✅ Good | Hardcoded rate still used in AdminTasks |
| Role & Permissions | ✅ Good | — |
| Settings | ✅ Good (Super Admin gated) | — |
| System Logs | ✅ Good | Real-time streaming, log level filter |
| Reports | ✅ Good | Per-agent revenue breakdown |
| Blog Posts | ✅ Good | — |
| AdminMore | ❌ Duplicate | Entire page is redundant — remove |

---

## Part 6 — Prioritised Fix List

### P0 — Fix immediately (broken or misleading)
1. **BUG-01** Wire or remove non-functional header Search/Filter buttons in App.tsx
2. **BUG-02** Remove the "Pending Review" and "Flagged" submission tabs from AdminTasks

### P1 — Core missing features
3. **MISS-01** Add "Create Task" for admin (reuse agent CreateTask component, trigger from TopBar `onCreateClick`)
4. **MISS-02** Add agent task approval workflow: `pending_review` status + "Awaiting Approval" tab in AdminTasks
5. **MISS-03** Wire `showCreate` in TopBar for tasks, announcements, blog posts

### P2 — Duplicate UI cleanup
6. **DUP-01/02** Remove in-page search + filter bars; centralise in TopBar with proper handlers in App.tsx
7. **DUP-03/04** Remove AdminMore page; merge its badge counts into AdminHome and/or the sidebar
8. **DUP-05** Remove submission tabs from AdminTasks

### P3 — Quality improvements
9. **MISS-05** Add bulk actions (checkboxes) to the Flagged tab in AdminSubmissions
10. **MISS-06** Add rejection reason templates for KYC and Submissions
11. **MISS-04** Add agent upgrade request count to AdminHome action items
12. **UX-01** Activate header search/filter for all pages that need it, not just tasks/users
13. **UX-02** Add page title/heading inside the main content area
14. **UX-03** Add "Edit" button in AdminTasks detail dialog
15. **UX-05** Replace hardcoded `* 120` with live exchange rate from context

---

## Appendix — File Reference

| File | Lines | Notes |
|------|-------|-------|
| [src/app/App.tsx](src/app/App.tsx) | 1021 | TopBar wiring at line 873; renderAdminPage at line 813 |
| [src/app/components/TopBar.tsx](src/app/components/TopBar.tsx) | 92 | showSearch/showFilter/showCreate props all defined |
| [src/app/pages/admin/AdminTasks.tsx](src/app/pages/admin/AdminTasks.tsx) | 398 | Missing create, broken pending tab |
| [src/app/pages/admin/AdminSubmissions.tsx](src/app/pages/admin/AdminSubmissions.tsx) | 334 | Flagged tab missing bulk checkbox |
| [src/app/pages/admin/AdminAgents.tsx](src/app/pages/admin/AdminAgents.tsx) | 690 | No agent creation UI |
| [src/app/pages/admin/AdminHome.tsx](src/app/pages/admin/AdminHome.tsx) | 366 | Missing agent-upgrade badge |
| [src/app/pages/admin/AdminMore.tsx](src/app/pages/admin/AdminMore.tsx) | 227 | Candidate for removal |
| [src/app/pages/agent/CreateTask.tsx](src/app/pages/agent/CreateTask.tsx) | — | Reusable for admin task creation |
| [src/lib/api/mutationApi.ts](src/lib/api/mutationApi.ts) | — | createTaskRemote, editTaskRemote exist but unused in admin |
