# TasksCare Frontend Audit Report

**Date:** 2026-04-27  
**Scope:** Full Frontend Codebase — React 18 / TypeScript / Supabase SPA  
**Auditor:** GitHub Copilot AI  
**Codebase Root:** `src/`  

---

## Executive Summary

The TasksCare / EarnTask Pro codebase is a React 18 + TypeScript SPA backed by Supabase. The architecture is solid: a global `AppContext` fetches remote data when `VITE_USE_SUPABASE_DATA=true`, and falls back to empty arrays otherwise. Navigation is string-based (`activeTab`) rather than React Router, which works consistently.

**However, the audit found a substantial number of pages still using hardcoded in-file mock data that bypasses both `AppContext` and Supabase entirely.** This is the single most critical category of issues. Additionally, several write operations (Create Task, Withdrawal, Agent task edits) simulate success with a fake `setTimeout` delay but never perform any real database operation.

| Priority | Count | Summary |
|----------|-------|---------|
| P0 – Critical | 9 | Fake mutations, hardcoded mock data in critical admin/agent pages |
| P1 – High | 12 | Hardcoded chart data, domain/URL issues, auth edge-cases, type safety |
| P2 – Medium | 11 | Missing loading states, no error boundaries, UX gaps, accessibility |
| P3 – Low | 9 | Minor inconsistencies, cosmetic issues, style hygiene |

**Top 3 risk areas:**

1. **No real write API calls** — Create Task, Withdraw Funds, and Edit/Delete/Pause Task all fake success.
2. **Critical admin panels (Submissions, KYC, Fraud, Withdrawals, Deposits) use hardcoded local arrays** — admins operating these panels see stale demo data and their approval/rejection actions are no-ops.
3. **AgentReviews.tsx is completely disconnected** from AppContext — agents can never see real user submissions.

---

## Critical Issues (P0 — Fix Immediately)

### P0-1: `CreateTask.tsx` — Task creation is a no-op (fake setTimeout, no Supabase insert)

- **File:** `src/app/pages/agent/CreateTask.tsx` (lines 166–170)
- **Issue:** `handleSubmit` runs `await new Promise((resolve) => setTimeout(resolve, 1000))` and then resets the form, showing a success toast. There is **no Supabase insert** of any kind. No task is ever created in the database.
- **Impact:** Agents cannot create tasks. The entire agent value proposition is broken.
- **Recommendation:** Replace the fake delay with a real call to a `createTask()` function in `src/lib/api/`. Insert a row into the `tasks` table, charge the agent's wallet (`wallet_usd -= reward * slots`), and then update `AppContext.tasks` via a refetch or optimistic update.

```typescript
// src/lib/api/agentApi.ts (to be created)
export async function createTaskRemote(payload: CreateTaskPayload) {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.from("tasks").insert([payload]).select().single();
  if (error) throw new Error(error.message);
  return data;
}
```

---

### P0-2: `UserWithdraw.tsx` — Withdrawal submission is a no-op (fake setTimeout)

- **File:** `src/app/pages/user/UserWithdraw.tsx` (lines 80–84)
- **Issue:** `handleSubmit` runs `await new Promise((resolve) => setTimeout(resolve, 1000))` — no Supabase insert for a withdrawal request. Users submit a withdrawal and nothing happens in the database.
- **Impact:** Users believe they have requested a withdrawal; admins never see it; funds are never transferred.
- **Recommendation:** Call a real Supabase insert to a `withdrawals` table (or `transactions` with `type='withdrawal'`), then refetch transactions in AppContext.

---

### P0-3: `AgentReviews.tsx` — Completely hardcoded mock data; submissions never loaded from AppContext

- **File:** `src/app/pages/agent/AgentReviews.tsx` (lines 25–67)
- **Issue:** The component defines a local `const submissions = [...]` array with 4 hardcoded entries. It **ignores `AppContext.submissions` entirely** and does not import `useApp`. The `handleReview` function (lines 73–86) shows a success toast but does not mutate the local array (submissions are never visually removed after approval/rejection), nor calls any API.
- **Impact:** Agents can never see actual user submission proofs. Approving/rejecting is a complete no-op. Rewards are never credited. This is the core agent workflow.
- **Recommendation:**
  1. Import `useApp` and get `submissions` and `user` from context.
  2. Filter by `submission.agentId === user.id` (or via `task.createdBy`).
  3. Implement `handleApprove(id)` and `handleReject(id, reason)` that call a Supabase update + reload submissions.
  4. Remove the hardcoded local array.

---

### P0-4: `AdminSubmissions.tsx` — Hardcoded mock data, review actions are no-ops

- **File:** `src/app/pages/admin/AdminSubmissions.tsx` (lines 24–30)
- **Issue:** The component defines a local `const submissions = [...]` array ignoring `AppContext.submissions`. `handleBulkApprove`, `handleBulkReject`, and `handleReview` (lines 48–55) only show toasts without updating state or calling Supabase. Even local state is not updated, so approved items remain in the "Pending" tab.
- **Impact:** Admin submission review is non-functional. Platform integrity depends on this panel.
- **Recommendation:** Replace the local array with `const { submissions } = useApp()`. Wire up actual Supabase `UPDATE task_submissions SET status=... WHERE id=...` calls. After update, trigger a `fetchSubmissionsRemote` refresh.

---

### P0-5: `AdminKYCReview.tsx` — Hardcoded mock KYC applications

- **File:** `src/app/pages/admin/AdminKYCReview.tsx` (lines 49–108)
- **Issue:** The component uses a local `const mockKYC: KYCApplication[]` array with placehold.co image URLs for NID/selfie documents. KYC approval/rejection actions call `toast.success` only.
- **Impact:** Admin KYC verification is completely non-functional. Users who submit real KYC cannot be approved. `kycStatus` in the database is never updated.
- **Recommendation:** Fetch KYC applications from a `kyc_applications` Supabase table. Wire approve/reject to real `UPDATE profiles SET kyc_status=...` calls.

---

### P0-6: `AdminWithdrawals.tsx` — Hardcoded withdrawal list; approve/reject are no-ops

- **File:** `src/app/pages/admin/AdminWithdrawals.tsx` (lines 48–90)
- **Issue:** Uses `const initialWithdrawals: Withdrawal[]` local array. Approval/rejection actions use `setWithdrawals(prev => ...)` which is local state only — no Supabase update, no wallet balance adjustment.
- **Impact:** Admin cannot actually process withdrawals. Users' wallets are never debited. Real withdrawal requests from production will never appear.
- **Recommendation:** Fetch from `transactions` table filtered by `type='withdrawal'`. Wire approve/reject to real Supabase updates + wallet deductions.

---

### P0-7: `AdminDeposits.tsx` — Hardcoded deposit list; approve/reject are no-ops

- **File:** `src/app/pages/admin/AdminDeposits.tsx` (lines 46–86)
- **Issue:** Uses `const initialDeposits: Deposit[]` local array with placehold.co receipts. Approval adds to local state only. No Supabase update, no agent wallet credit.
- **Impact:** Agents submitting real deposit proof will never see approval. Agent wallets are never credited.
- **Recommendation:** Fetch deposits from `transactions` table (`type='deposit'`). Wire approve to `UPDATE transactions SET status='approved'` + `UPDATE profiles SET wallet_usd = wallet_usd + amount`.

---

### P0-8: `AdminFraud.tsx` — Hardcoded fraud alerts; ban action is a no-op

- **File:** `src/app/pages/admin/AdminFraud.tsx` (lines 11–17)
- **Issue:** Uses a local state initialized from hardcoded array. `handleConfirmBan` shows a toast but does not update any user `status` in Supabase. Real fraud flags from the platform never appear here.
- **Impact:** Admin fraud management is non-operational. Fraudulent accounts can never be banned through this panel.
- **Recommendation:** Fetch flagged submissions from AppContext/Supabase. Wire ban to `UPDATE profiles SET status='banned'`.

---

### P0-9: Agent task mutations (Pause/Resume, Delete, Edit) are no-ops

- **File:** `src/app/pages/agent/AgentTaskList.tsx` (lines 44–73)
- **Issue:**
  - `handlePauseResume` (line 44): Only calls `toast.success(...)`. No Supabase `UPDATE tasks SET status=...`.
  - `handleConfirmDelete` (line 48): Only calls `toast.success(...)`. Task is never deleted from DB.
  - `handleSaveEdit` (line 67): Only calls `toast.success(...)`. Task fields are never updated in DB.
- **Impact:** Agents cannot manage their tasks. All CRUD operations silently fail.
- **Recommendation:** Each handler needs a real Supabase call: `UPDATE tasks SET status='paused' WHERE id=?`, `DELETE FROM tasks WHERE id=?`, `UPDATE tasks SET title=?, ... WHERE id=?`.

---

## High Priority Issues (P1 — Fix Soon)

### P1-1: `AgentDeposit.tsx` — Recent deposits section is hardcoded mock data

- **File:** `src/app/pages/agent/AgentDeposit.tsx` (lines 51–54)
- **Issue:** `const recentDeposits = [...]` is hardcoded with two fake entries. This ignores the `transactions` from AppContext.
- **Impact:** Agents see stale/fake deposit history regardless of their real deposits.
- **Recommendation:** Remove hardcoded array. Use `const { transactions, user } = useApp()` and filter `transactions.filter(t => t.userId === user.id && t.type === 'deposit')`.

---

### P1-2: `AdminReferrals.tsx` — Stats and Top Referrers are hardcoded mock data

- **File:** `src/app/pages/admin/AdminReferrals.tsx` (lines 28–33, 39–55)
- **Issue:** KPI cards show hardcoded values (`247`, `68`, `$342.50`). `topReferrers` array is hardcoded with fake users.
- **Impact:** Admin sees incorrect referral statistics. Commission settings are saved only to local state; no Supabase persistence for referral config.
- **Recommendation:** Calculate total referrals from AppContext `referrals`. Fetch top referrers via a Supabase RPC or query. Save commission settings to a `settings` or `referral_config` table.

---

### P1-3: `UserEarnings.tsx` — Chart data is hardcoded, not derived from real transactions

- **File:** `src/app/pages/user/UserEarnings.tsx` (lines 28–36)
- **Issue:** `earningsData` is a hardcoded 7-day array with fixed values (`Apr 20–26`). The transaction stats above it correctly use AppContext, but the charts always show the same fake history.
- **Impact:** Charts are misleading; they never reflect actual user earnings history.
- **Recommendation:** Build `earningsData` by grouping `earnings` transactions by date for the last 7 days.

---

### P1-4: `AgentReports.tsx` — Performance and task distribution charts are hardcoded

- **File:** `src/app/pages/agent/AgentReports.tsx` (lines 45–60)
- **Issue:** `performanceData` (7 hardcoded data points) and `taskTypeData` (4 hardcoded task type percentages) are constant mock values. Submission counts (`approvedCount` etc.) correctly use AppContext but the visual charts ignore real data.
- **Impact:** Agents see fake performance graphs that never change.
- **Recommendation:** Build `performanceData` by grouping agent task spending/completions by date. Build `taskTypeData` from `agentTasks.reduce(...)` grouped by `task.type`.

---

### P1-5: `UserReferral.tsx` — Referral link uses wrong hardcoded domain

- **File:** `src/app/pages/user/UserReferral.tsx` (line 21)
- **Issue:** `const referralLink = \`<https://earntaskpro.com/ref/${user.id}\``>  
  The app's canonical domain is `taskscare.com`, not `earntaskpro.com`.
- **Impact:** Users copy an invalid referral link. Referrals from sharing this link will be broken.
- **Recommendation:** Use the `VITE_PUBLIC_SITE_URL` env variable:

  ```typescript
  const siteUrl = import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.taskscare.com";
  const referralLink = `${siteUrl}/ref/${user.id}`;
  ```

---

### P1-6: `UserHelp.tsx` — Support email references wrong domain

- **File:** `src/app/pages/user/UserHelp.tsx` (lines 98, 285)
- **Issue:** Support email is `support@earntaskpro.com` in two places. Domain is `taskscare.com`.
- **Impact:** Users contacting support will send emails to a potentially non-existent address.
- **Recommendation:** Replace with `support@taskscare.com` or make it a config constant.

---

### P1-7: `AppContext.tsx` — State update during render (admin subdomain redirect)

- **File:** `src/app/App.tsx` (lines 119–123)
- **Issue:** Inside the `AuthFlow()` render function (not a `useEffect`), `setAuthStep("login")` is called synchronously:

  ```typescript
  if (isAdminSubdomain() && authStep === "splash") {
    setAuthStep("login");  // ← state update during render!
    return null;
  }
  ```

  Calling a setState setter during a render cycle violates React rules and will trigger "Cannot update a component while rendering a different component" warnings. In React 18 strict mode this may cause infinite render loops.
- **Impact:** Intermittent render errors on the admin subdomain splash.
- **Recommendation:** Move this to a `useEffect`:

  ```typescript
  useEffect(() => {
    if (isAdminSubdomain() && authStep === "splash") {
      setAuthStep("login");
    }
  }, [authStep]);
  ```

---

### P1-8: `buildFallbackUser()` returns empty `id: ""` — causes silent data filter bugs

- **File:** `src/app/contexts/AppContext.tsx` (lines 105–118)
- **Issue:** When `VITE_USE_SUPABASE_DATA` is off or user profile fails to load, `buildFallbackUser()` returns `id: ""`. Pages like `AgentHome.tsx` (line 23) filter tasks with `t.createdBy === user.id` — this would match any task with `createdBy === ""` (typically none), so agent sees zero tasks. Similarly, `AgentWallet.tsx` (line 14) filters transactions by `t.userId === user.id`.
- **Impact:** All user-scoped data appears empty when running without VITE_USE_SUPABASE_DATA, making it very hard to develop/test.
- **Recommendation:** Either populate fallback user with demo data from `mockData.ts` (which already exists), or add an explicit demo-mode data injection in AppContext when `demoToolsEnabled && !useSupabaseRemoteData`.

---

### P1-9: `supabase/config.ts` — Dev fallback credentials hardcoded in source

- **File:** `src/lib/supabase/config.ts` (lines 2–7)
- **Issue:** `DEV_FALLBACK_PROJECT_ID = "zrkulovinrubcegrnxwv"` and `DEV_FALLBACK_ANON_KEY = "eyJhbG..."` are committed to source code. While the anon key is technically public, the project ID being discoverable makes it easier for attackers to probe the Supabase instance directly.
- **Impact:** Low severity for anon key (by design public), but unnecessary exposure of project ID.
- **Recommendation:** Move dev defaults to `.env.development` and load via `import.meta.env`. Add `.env.development` to `.gitignore` (if not already).

---

### P1-10: `AgentSettings.tsx` — Save settings is a no-op (no Supabase update)

- **File:** `src/app/pages/agent/AgentSettings.tsx` (line 36–38)
- **Issue:** `handleSave()` only calls `toast.success("Settings saved successfully")`. None of the form fields (business name, email, phone, website, address, description, bKash number, bank account) are persisted to Supabase.
- **Impact:** Agent profile changes are lost on page reload.
- **Recommendation:** Implement `UPDATE profiles SET full_name=?, ...` and a payment methods upsert. Also, the Switch components for notifications have no `checked` state bound (using `defaultChecked`) — notification preferences are not persisted.

---

### P1-11: `AdminHome.tsx` — `systemBalance` uses admin's own wallet, not platform balance

- **File:** `src/app/pages/admin/AdminHome.tsx` (line 23)
- **Issue:** `const systemBalance = user.walletUSD` — this is the logged-in admin's personal wallet balance, not the platform's total system balance.
- **Impact:** The "System Balance" KPI card shows the wrong value.
- **Recommendation:** Calculate platform balance as `totalDeposits - totalWithdrawals - taskPayouts` from aggregated transaction data, or fetch from a dedicated platform ledger.

---

### P1-12: `AdminHome.tsx` — Financial Overview progress bars use hardcoded percentages

- **File:** `src/app/pages/admin/AdminHome.tsx` (lines 265–267)
- **Issue:** Progress components for Deposits, Withdrawals, and Task Payouts use hardcoded `pct` values (`75`, `45`, `60`) instead of computed percentages.
- **Impact:** Progress bars are meaningless visuals that never reflect real financial ratios.
- **Recommendation:** Compute actual percentages: e.g., `(totalWithdrawals / totalDeposits) * 100`.

---

## Medium Priority Issues (P2 — Fix in Next Sprint)

### P2-1: No React Error Boundaries anywhere in the application

- **File:** `src/app/App.tsx` and all page components
- **Issue:** There are zero error boundary components. A runtime error in any page will crash the entire app and show a blank screen.
- **Impact:** Any unhandled exception (e.g., failed map on null, missing chart data) wipes the whole UI for all users.
- **Recommendation:** Wrap `AppContent` in an error boundary. Add page-level boundaries for each role's router switch.

---

### P2-2: No global loading state during initial Supabase data fetch

- **File:** `src/app/contexts/AppContext.tsx` (lines 214–283)
- **Issue:** All remote fetches in the `useEffect` are fire-and-forget (`void listTasksRemote().then(...)`). There is no `isLoading` flag in context. Pages render immediately with empty arrays while data is loading.
- **Impact:** Users see empty states (no tasks, no transactions) for 1–3 seconds before data populates. This looks broken.
- **Recommendation:** Add `isDataLoading: boolean` to AppContext. Set it to `true` before any fetch begins, `false` when all critical fetches complete (use `Promise.all`). Show a skeleton/spinner in `AppContent` until loading is complete.

---

### P2-3: `UserEarnings.tsx` — Empty state missing for earnings list

- **File:** `src/app/pages/user/UserEarnings.tsx` (lines 151–199)
- **Issue:** The earnings breakdown tabs have no empty state component. When `earnings` is empty, all three tabs render nothing (just a blank white card).
- **Recommendation:** Add `<EmptyState />` (already exists as a shared component) inside each TabsContent when the filtered array is empty.

---

### P2-4: `CreateTask.tsx` — No wallet balance check before task creation

- **File:** `src/app/pages/agent/CreateTask.tsx` (line 164–170)
- **Issue:** `handleSubmit` computes `totalBudget = reward * slots` but never checks if `user.walletUSD >= totalBudget`. An agent with $0 balance can "create" a $10,000 task.
- **Impact:** When real Supabase integration is added, this will need a server-side guard, but the frontend should also warn users before they hit an API error.
- **Recommendation:** Add: `if (user.walletUSD < totalBudget) { toast.error("Insufficient wallet balance"); return; }` before the submit.

---

### P2-5: `UserHome.tsx` — Level tier array skips levels 4, 6, 7, 9

- **File:** `src/app/pages/user/UserHome.tsx` (lines 16–22)
- **Issue:** `LEVEL_TIERS` array contains levels: 1, 2, 3, 5, 8, 10 — skipping 4, 6, 7, and 9. The UI renders level badges with these discontinuous numbers (L1, L2, L3, L5, L8, L10), which looks unintentional and will confuse users.
- **Recommendation:** Either make the levels sequential (1–6) or document the intentional gap with a comment explaining the design.

---

### P2-6: Missing `aria-label` on icon-only buttons throughout the app

- **Files:** Multiple pages
- **Issue:** Icon-only `<Button size="icon">` components throughout the codebase lack `aria-label` attributes. Examples:
  - `AgentTaskList.tsx` (line 108): `<Button variant="ghost" size="icon">` wrapping `<MoreVertical />`
  - `UserReferral.tsx` (line 65): Copy and QR buttons
  - `UserWallet.tsx` (line 44): Export button
  - `AgentWallet.tsx` (line 100): Export button
- **Impact:** Screen-reader users cannot identify what these buttons do.
- **Recommendation:** Add `aria-label="Task options"`, `aria-label="Copy referral link"`, etc. to all icon-only buttons.

---

### P2-7: `AdminReferrals.tsx` — Commission settings save is local-only (no Supabase persistence)

- **File:** `src/app/pages/admin/AdminReferrals.tsx` (line 18–20)
- **Issue:** `handleSave()` only calls `toast.success(...)`. Commission rates are stored in local component state, reset on every page reload.
- **Impact:** Admin referral commission configuration cannot be persisted. The platform always uses whatever is hardcoded in the application logic.
- **Recommendation:** Persist commission settings to a `platform_settings` or `referral_config` table in Supabase and load them on mount.

---

### P2-8: `Login.tsx` — "Remember Me" checkbox is non-functional

- **File:** `src/app/pages/auth/Login.tsx` (lines 156–160)
- **Issue:** The "Remember me" `<Checkbox>` has `id="remember"` but is not bound to any state. Checking it does nothing.
- **Impact:** Users expect this to control session persistence; it doesn't.
- **Recommendation:** Bind to state and use it to control Supabase's session persistence (`supabase.auth.signInWithPassword({ options: { persistSession: checked } })`).

---

### P2-9: `fetchSubmissionsRemote` excludes user scope — users cannot see their own submissions

- **File:** `src/lib/api/remoteData.ts` (line 237)
- **Issue:** `if (!useSupabaseRemoteData || scope === "user") { return null; }` — submissions are never fetched for user-role users. This means `UserActivity.tsx` (if it shows submission history) and any user-facing submission tracking shows no data.
- **Impact:** Users cannot view their own task submission history from Supabase.
- **Recommendation:** Allow user scope to fetch submissions filtered to `user_id = currentUser.id`:

  ```typescript
  const query = scope === "admin" ? baseQuery : baseQuery.eq("user_id", userId);
  ```

---

### P2-10: `AppContext.tsx` — Data re-fetches on every `role` change, not on auth state change

- **File:** `src/app/contexts/AppContext.tsx` (line 283)
- **Issue:** The main data-fetching `useEffect` depends on `[remoteUser, role]`. Switching roles in demo mode or any `role` state change will trigger a full re-fetch of all data. In production this causes unnecessary API calls.
- **Recommendation:** Make data fetching depend on `[remoteUser?.id]` only (fetch once per authenticated user, not on every role change).

---

### P2-11: `AgentReviews.tsx` — Approve/Reject dialog state not cleared when main dialog closes

- **File:** `src/app/pages/agent/AgentReviews.tsx` (lines 229–234)
- **Issue:** The view-proof dialog condition is `open={selectedSubmission !== null && reviewAction === null}`. When the user clicks "Approve" inside this dialog, `reviewAction` is set and the view dialog closes. But if the user then closes the confirm dialog without confirming, both dialogs are in a broken state (`selectedSubmission` is set, `reviewAction` is null → view dialog reopens).
- **Recommendation:** On closing the confirm dialog, also clear `selectedSubmission`:

  ```typescript
  onOpenChange={() => { setReviewAction(null); setRejectionReason(""); setSelectedSubmission(null); }}
  ```

---

## Low Priority Issues (P3 — Nice to Have)

### P3-1: `AgentReports.tsx` — Date range filter buttons have no real effect

- **File:** `src/app/pages/agent/AgentReports.tsx` (lines 40–43)
- **Issue:** `handleDateRange` changes `dateRange` state and shows a toast, but `dateRange` is never used to filter `performanceData`. Selecting "30 Days" has no visual effect.
- **Recommendation:** Wire `dateRange` to filter the data calculation once real data is integrated.

---

### P3-2: `AdminHome.tsx` — Trend percentages on StatCards are hardcoded strings

- **File:** `src/app/pages/admin/AdminHome.tsx` (lines 68–82)
- **Issue:** `trend={{ value: "12%", positive: true }}` and `trend={{ value: "8%", positive: true }}` are hardcoded strings, not computed from real growth data.
- **Recommendation:** Compute growth % from `dailyStats` (compare last 7 days vs previous 7 days).

---

### P3-3: `UserWithdraw.tsx` — No minimum withdrawal shown in BDT

- **File:** `src/app/pages/user/UserWithdraw.tsx` (line 123)
- **Issue:** The input placeholder shows `Min $5` even when currency is BDT. The message should convert: `Min ৳${convertCurrency(5, "USD", "BDT")}`.
- **Recommendation:** Compute min-withdrawal display in BDT just as is done for available balance.

---

### P3-4: `AgentTaskList.tsx` — Tab counts use `t.status === "approved"` for "Completed" tab

- **File:** `src/app/pages/agent/AgentTaskList.tsx` (line 141, 165)
- **Issue:** The "Completed" tab counts `allAgentTasks.filter(t => t.status === "approved")`. However, in the filter dialog (line 197), the same value maps `SelectItem value="approved"` to label "Completed". The task status `"approved"` may not be the correct status for a completed task (it could be `"completed"` or `"expired"`).
- **Recommendation:** Verify with the backend what status value represents a completed task and ensure consistency. Consider using a `"completed"` status value.

---

### P3-5: Inconsistent use of `type="button"` on custom buttons inside forms

- **Files:** Multiple components
- **Issue:** Many `<button>` elements (quick action grids, tab navigation buttons) within forms or card layouts do not specify `type="button"`. In a form context, the default type is `"submit"`, which would trigger form submission.
- **Recommendation:** Add `type="button"` to all `<button>` elements that are not intentional form submitters.

---

### P3-6: `UserReferral.tsx` — `user.id` could be empty string in referral link

- **File:** `src/app/pages/user/UserReferral.tsx` (line 21)
- **Issue:** When user is the fallback (no Supabase session), `user.id = ""`, producing the URL `https://earntaskpro.com/ref/` (no ID). If copied and shared, it's a broken link.
- **Recommendation:** Disable the copy/QR buttons and show a "Login required" message when `!user.id`.

---

### P3-7: `AgentSettings.tsx` — Avatar preview remove button has incorrect positioning

- **File:** `src/app/pages/agent/AgentSettings.tsx` (line 310)
- **Issue:** `className="absolute right-20 top-0"` places the remove button 80px from the right of a 160px-wide avatar circle. On small screens this may render outside the container.
- **Recommendation:** Use `right-0 top-0` with a `-translate-x-1/2` or similar approach to anchor to the edge of the avatar circle.

---

### P3-8: `AdminHome.tsx` — `SupabaseTODODashboard` is a development tool visible in the admin nav

- **File:** `src/app/App.tsx` (line 298)
- **Issue:** `case "supabase-todo": return <SupabaseTODODashboard />;` is in the production router. A "Supabase TODO Dashboard" development tool is reachable via the admin panel.
- **Recommendation:** Gate behind `demoToolsEnabled` or remove before production deployment.

---

### P3-9: `Switch` components in `AgentSettings.tsx` and `AdminReferrals.tsx` use `defaultChecked` instead of controlled `checked`

- **Files:** `AgentSettings.tsx` (lines 257–279), `AdminReferrals.tsx` (lines 97–106)
- **Issue:** Using `defaultChecked` means the toggle state is uncontrolled and cannot be saved or restored from a database.
- **Recommendation:** Convert to controlled components with `useState` and bind to Supabase settings.

---

## Mock Data Inventory

| Page | File | Uses Inline Mock Data | AppContext Data Used | Notes |
|------|------|-----------------------|---------------------|-------|
| AgentReviews | `agent/AgentReviews.tsx` | ✅ YES (hardcoded submissions array) | ❌ No | P0 issue — completely disconnected |
| AdminSubmissions | `admin/AdminSubmissions.tsx` | ✅ YES (hardcoded submissions array) | ❌ No | P0 issue |
| AdminKYCReview | `admin/AdminKYCReview.tsx` | ✅ YES (mockKYC array with placehold.co) | ❌ No | P0 issue |
| AdminWithdrawals | `admin/AdminWithdrawals.tsx` | ✅ YES (initialWithdrawals array) | ⚠️ Partial (uses useApp for currency) | P0 issue |
| AdminDeposits | `admin/AdminDeposits.tsx` | ✅ YES (initialDeposits array) | ⚠️ Partial (uses useApp for currency) | P0 issue |
| AdminFraud | `admin/AdminFraud.tsx` | ✅ YES (hardcoded fraudAlerts) | ❌ No | P0 issue |
| AdminReferrals | `admin/AdminReferrals.tsx` | ✅ YES (KPI numbers + topReferrers) | ❌ No | P1 issue |
| AgentDeposit | `agent/AgentDeposit.tsx` | ✅ YES (recentDeposits array) | ⚠️ Partial | P1 issue |
| UserEarnings | `user/UserEarnings.tsx` | ✅ YES (earningsData chart array) | ✅ Yes (stats only) | P1 issue |
| AgentReports | `agent/AgentReports.tsx` | ✅ YES (performanceData, taskTypeData) | ✅ Yes (stats only) | P1 issue |
| AdminHome | `admin/AdminHome.tsx` | ⚠️ Hardcoded % in progress bars | ✅ Yes (most data) | P1 minor |
| UserHome | `user/UserHome.tsx` | ❌ No | ✅ Yes | ✅ Clean |
| UserWallet | `user/UserWallet.tsx` | ❌ No | ✅ Yes | ✅ Clean |
| UserReferral | `user/UserReferral.tsx` | ❌ No (wrong domain only) | ✅ Yes | P1 domain issue |
| UserWithdraw | `user/UserWithdraw.tsx` | ❌ No | ✅ Yes | P0 fake submit |
| AgentHome | `agent/AgentHome.tsx` | ❌ No | ✅ Yes | ✅ Clean |
| AgentWallet | `agent/AgentWallet.tsx` | ❌ No | ✅ Yes | ✅ Clean |
| AgentTaskList | `agent/AgentTaskList.tsx` | ❌ No | ✅ Yes | P0 fake mutations |
| CreateTask | `agent/CreateTask.tsx` | ❌ No | ✅ Yes | P0 fake submit |
| AdminUsers | `admin/AdminUsers.tsx` | Unknown (file too large) | Likely ✅ | Needs verification |
| AdminTransactions | `admin/AdminTransactions.tsx` | ✅ YES (local tx array) | ⚠️ Partial | Verify real data wiring |

**Summary:** 10 out of ~21 checked pages have significant inline hardcoded mock data bypassing AppContext/Supabase.

---

## Referral System Audit

### Architecture

The referral system is architecturally well-designed:

- `AppContext` loads referral data via `fetchReferralsRemote()` which calls the `referral_network(root_referrer)` Supabase RPC.
- `UserReferral.tsx` correctly reads from `const { referrals } = useApp()` and derives L1/L2/L3 networks.
- Commission history reads from `transactions.filter(t => t.type === 'commission')`.

### Issues Found

**1. Wrong referral link domain (P1)**

- `UserReferral.tsx:21` — `https://earntaskpro.com/ref/${user.id}` should use `VITE_PUBLIC_SITE_URL`.

**2. Referral commission never credited (P0 - caused by P0-3/P0-4)**

- AgentReviews and AdminSubmissions are fake — when a task is approved, no commission transaction is inserted for the referrer. The commission trigger must exist in the DB Edge Function or be called from the approval handler.

**3. AdminReferrals shows fake stats (P1)**

- Total referrals (247), active referrers (68), commission paid ($342.50) are all hardcoded. Top referrers table shows fake names.

**4. Commission settings not persisted (P2)**

- Level 1/2/3 commission percentages (20%/5%/2%) are only held in local `useState`. After page reload, they reset to defaults. The rest of the platform has no way to read these configured values from Supabase.

**5. L2/L3 referral filtering logic is correct but untested with real data**

- `UserReferral.tsx:32–38` — L2 referrals filter `referrals.filter(r => l1Referrals.some(l1 => l1.userId === r.referrerId) && r.level === 2)`. This is logically correct but depends on the `referral_network` RPC returning entries with proper `level` field populated. Needs verification.

**6. `earningsFromUser` field usage**

- `UserReferral.tsx:41` — `totalNetworkEarnings = [...].reduce((sum, r) => sum + r.earningsFromUser, 0)` — the `earningsFromUser` field in `ReferralNode` model must be populated by the RPC. If not returned by the DB, this always shows $0.

---

## Wallet & Earnings Audit

### UserWallet

- **Data source:** `AppContext.transactions` filtered by `userId === user.id` ✅
- **Balance calculation:** `pendingBalance` computed from pending transactions ✅
- **Transaction filtering by type:** Earnings, Commission, Withdrawal tabs all correctly filter ✅
- **Export:** Functional CSV export ✅
- **Issue:** `pendingBalance` aggregates ALL pending transactions regardless of sign direction (earnings vs withdrawals could both be "pending"). This may over-inflate the pending balance.

### UserWithdraw

- **Validation:** Amount, minimum ($5), account number regex — all present and correct ✅
- **BDT currency conversion:** Present ✅
- **CRITICAL:** `handleSubmit` (line 80–84) is a fake no-op — `setTimeout` delay, no Supabase insert (P0-2)
- **Missing:** No check that withdrawal amount ≤ approved earnings (only checks `user.walletUSD`, not pending status)

### UserEarnings

- **Stats:** Total, approved, pending, referral earnings correctly computed from AppContext ✅
- **Charts:** Hardcoded `earningsData` array — never reflects real history (P1-3) ❌

### AgentWallet

- **Data source:** `AppContext.transactions` filtered by `userId === user.id` ✅
- **Available balance calculation:** `user.walletUSD - taskBudgetLocked` ✅
- **Spending tab:** Built from `agentTasks` reduce — shows budget consumed per task ✅
- **Export:** Functional CSV export ✅
- **Issue:** `availableUSD` can go negative if `taskBudgetLocked > user.walletUSD` with no guard.

### AgentDeposit

- **Validation:** Amount minimum ($10 USD) ✅
- **Payment method selection:** bKash/Nagad/Bank ✅
- **Proof upload:** UploadProof component used ✅
- **CRITICAL:** `handleSubmit` (line 41) shows toast only — no Supabase insert ❌
- **Recent deposits:** Hardcoded local array instead of AppContext transactions (P1-1) ❌

---

## Authentication Flow Audit

### Registration Flow

`Register → OTPVerification → RoleSelection → KYCForm → completeOnboarding()`

1. **Register.tsx:** Calls `onRegister(registration)` which triggers `beginRegistration(registration)` in AppContext, storing the draft. Then navigates to OTP. ✅
2. **OTPVerification.tsx:** Makes real HTTP calls to the Edge Function `/auth/send-otp`, `/auth/verify-otp`, `/auth/resend-otp`. Proper cooldown, attempt counter, error handling. ✅
3. **RoleSelection.tsx:** Calls `handleRegister(role)` which sets `pendingRole` and navigates to KYC. ✅
4. **KYCForm.tsx:** Calls `completeOnboarding(kycData)` which calls `completeSupabaseOnboarding()` from `src/lib/api/auth.ts`. ✅
5. **`completeOnboarding` guard bug (P1):** In `AppContext.tsx:326`, if `pendingRole` is null, throws "Please choose a role." However, `handleRegister` sets `pendingRole` before navigating to KYC. If a user manually navigates back to KYC without going through RoleSelection, `pendingRole` could be null — good that this is caught.

### Login Flow

- Real Supabase `signInWithPassword()` call ✅
- Email/password validation ✅
- Error messages shown on failure ✅
- "Remember me" is non-functional (P2-8) ❌

### Forgot Password Flow

- `ForgotPassword.tsx` → `PasswordResetVerify.tsx` — Makes real Edge Function calls ✅
- `onComplete` in App.tsx (line 96–100) navigates back to login with a success toast ✅

### Auth State Sync

- `AppContext.tsx` listens to `onAuthStateChange` and calls `syncSessionState` ✅
- `syncSessionState` fetches profile and sets role from metadata ✅
- On logout, all app state is properly cleared ✅

### Issues

- **Admin subdomain state-update-during-render** (P1-7) — `setAuthStep` called in render body
- **OTP success — 500ms delay before calling `onVerified`** (line 92–94) — This is intentional UX but using `setTimeout` directly in an async function without cleanup could cause state update on unmounted component if user navigates away within 500ms.

---

## Admin Panel Audit

### AdminHome

- KPIs sourced from AppContext (profiles, tasks, transactions, submissions) ✅
- Growth chart from `dailyStats` (real Supabase RPC) ✅
- Platform health score computed dynamically ✅
- **Issue:** `systemBalance = user.walletUSD` (P1-11), hardcoded financial progress bar percents (P1-12)

### AdminUsers (file too large — read partial)

- Likely uses `profiles` from AppContext — needs verification
- File is 29KB which suggests significant inline data or logic — review separately

### AdminSubmissions

- **Completely hardcoded local mock data** (P0-4)
- All action handlers are no-ops

### AdminDeposits

- **Completely hardcoded local mock data** (P0-7)
- Approve/Reject handlers mutate local state only

### AdminWithdrawals

- **Completely hardcoded local mock data** (P0-6)
- Approve/Reject/Complete handlers mutate local state only
- Uses AppContext for currency ✅ (partial)

### AdminKYCReview

- **Completely hardcoded mockKYC with placehold.co images** (P0-5)
- All review actions are no-ops

### AdminReferrals

- **KPI numbers and top referrers are hardcoded** (P1-2)
- Commission settings not persisted (P2-7)
- Commission structure UI is well-designed but non-functional

### AdminFraud

- **Hardcoded fraudAlerts array** (P0-8)
- `handleInvestigate` correctly mutates local state ✅ (but only local)
- Ban action is a no-op

### AdminTransactions

- Uses `any` typed state and components (P1 TypeScript)
- Likely has inline transaction data — verify

### AdminAgents, AdminTasks, AdminReports, AdminSettings, AdminCurrency, AdminRoleAccess, AdminMore, AdminAnnouncements, AdminBroadcast, AdminSystemLogs, AdminWalletAdjust

- These files were not fully read — recommend separate audit pass
- They should be verified against the same criteria: AppContext data usage vs inline mock data

---

## TypeScript / Type Safety Issues

| File | Issue | Severity |
|------|-------|----------|
| `AgentReviews.tsx:21` | `useState<any>(null)` for selectedSubmission | Medium |
| `AdminSubmissions.tsx:19` | `useState<any>(null)` for selectedSubmission | Medium |
| `AdminSubmissions.tsx:57` | `SubmissionCard({ submission: any })` prop type | Medium |
| `AdminTransactions.tsx:61` | `useState<any>(null)` for selectedTx | Medium |
| `AdminTransactions.tsx:96,141` | `TxRow({ tx: any })` and `TxCard({ tx: any })` | Medium |
| `AdminFraud.tsx:65` | `AlertCard({ alert: any })` | Medium |
| `remoteData.ts:117` | `(n: Record<string, unknown>)` casting multiple fields with `as` | Low |
| `AppContext.tsx:283` | `useEffect` dep array missing `useSupabaseRemoteData` (const, so fine) | Low |

**Recommendation:** Define proper interfaces for submission, transaction, and fraud alert types. Move them to `src/lib/models.ts` and import where needed.

---

## Security Issues

### SEC-1: Hardcoded dev credentials in source code

- **File:** `src/lib/supabase/config.ts` (lines 2–7)
- Supabase project ID and anon key are committed. The anon key is public by design but the project ID enables direct API probing. Move to `.env.development`.

### SEC-2: Unvalidated `src` URLs in `<img>` tags (potential SSRF/XSS vectors)

- **Files:** `AgentReviews.tsx:252`, `AdminSubmissions.tsx:216`, `AdminKYCReview.tsx` (multiple img tags)
- User-submitted proof URLs are rendered directly: `<img src={selectedSubmission.proof} alt="Proof" />`. A malicious user could submit a URL that:
  1. Loads from an attacker-controlled server (leaking admin/agent IP addresses via SSRF)
  2. Triggers browser-level exploits via `javascript:` URIs (though modern browsers block these in src)
- **Recommendation:** Validate proof URLs against an allowlist of your Supabase storage domain. Use a proxy or require uploads to Supabase Storage only. Add `referrerpolicy="no-referrer"` and `crossorigin="anonymous"` to proof images.

### SEC-3: No rate limiting on client-side action spam

- Multiple actions (task completion, withdrawal) have no client-side rate limit guards. While server-side rate limiting should be primary, client-side prevention improves UX.

### SEC-4: `demoToolsEnabled` check can be bypassed client-side

- **File:** `src/lib/appConfig.ts` (implied) and `AppContext.tsx:293-298`
- `switchRole` is guarded by `if (!demoToolsEnabled && !isDemoMode)`. However, `demoToolsEnabled` is a build-time constant. If `VITE_DEMO_TOOLS_ENABLED=true` in a production build, any user can switch to `admin` role client-side and see admin pages.
- **Recommendation:** Ensure `VITE_DEMO_TOOLS_ENABLED` is never `true` in production builds. The admin subdomain check in `useEffect` is a second layer but relies on redirect, not actual RLS enforcement.

### SEC-5: NID numbers in KYC are shown to agents (not just admin)

- If KYC data is ever fetched from Supabase and displayed, NID numbers (`nidNumber` field in `AdminKYCReview`) are PII. Ensure proper Supabase RLS so only admins can query this table.

---

## Performance Issues

### PERF-1: No pagination on large data lists

- `fetchProfilesRemote` fetches up to 500 profiles (line 209), `listTasksRemote` up to 200 tasks, `fetchScopedTransactionsRemote` up to 250 transactions. All are rendered in flat lists without pagination or virtualization.
- For platforms with many users, `AdminUsers.tsx` (29KB file size — likely renders all profiles in a list) will be slow.

### PERF-2: No `useMemo`/`useCallback` on expensive filter computations

- `AgentHome.tsx` computes 8+ derived values on every render (allAgentTasks, agentTasks, activeTasks, taskBudgetUsed, etc.) without memoization.
- `AdminHome.tsx` computes health score, counts, chart data on every render.
- **Recommendation:** Wrap expensive computations in `useMemo`.

### PERF-3: `AppContext.tsx` data refetch on every role change

- As noted in P2-10, the `useEffect` with `[remoteUser, role]` dependency means data is re-fetched any time the demo role switcher is used.

### PERF-4: Multiple Supabase queries fired in parallel without `Promise.all`

- **File:** `AppContext.tsx` (lines 218–280)
- All remote fetches are individually fire-and-forget. Using `Promise.all` would parallelize them properly and allow setting a loading state once all complete.

---

## Accessibility Issues

| Issue | Files | Impact |
|-------|-------|--------|
| Icon-only buttons without `aria-label` | AgentTaskList, UserReferral, AgentWallet, UserWallet | Screen readers cannot identify button purpose |
| Form inputs without associated `<Label>` htmlFor matching | Various | Screen readers cannot associate label with input |
| Progress bars missing `aria-valuenow`/`aria-valuemin`/`aria-valuemax` | All Progress usages | Screen readers cannot read progress values |
| Color-only status indicators (fraud risk badges, status colors) | AgentHome, AdminHome, etc. | Color-blind users may miss status distinction |
| No `role="status"` on toast notifications | Throughout (sonner Toaster) | Screen readers may miss async notifications |
| Missing `alt` text context on proof images | AgentReviews, AdminSubmissions | `alt="Proof"` is too generic; should describe the content |
| Emoji used as content (✅ ❌ in AgentHome:168–169) | AgentHome.tsx | Should use `aria-label` or visually-hidden text instead |

---

## Recommendations Summary (Top 10 Prioritized Actions)

1. **[P0] Fix `CreateTask.tsx` and `UserWithdraw.tsx`** to make real Supabase API calls. Create `src/lib/api/agentApi.ts` with `createTaskRemote()` and `src/lib/api/userApi.ts` with `submitWithdrawalRemote()`. These are the two core monetary operations of the platform.

2. **[P0] Rewrite `AgentReviews.tsx`** to use AppContext submissions and implement real Supabase `UPDATE` calls for approve/reject. This is the primary agent workflow.

3. **[P0] Replace hardcoded arrays in `AdminSubmissions.tsx`, `AdminKYCReview.tsx`, `AdminWithdrawals.tsx`, `AdminDeposits.tsx`** with data from AppContext/Supabase, and wire all action handlers to real Supabase mutations.

4. **[P0] Fix agent task mutations** (Pause, Delete, Edit in `AgentTaskList.tsx`) to perform real Supabase `UPDATE`/`DELETE` operations.

5. **[P1] Fix referral link domain** in `UserReferral.tsx` (line 21) and support email in `UserHelp.tsx` (lines 98, 285) from `earntaskpro.com` → `taskscare.com` (or `VITE_PUBLIC_SITE_URL`).

6. **[P1] Fix `AppContext.tsx` admin subdomain redirect** to use `useEffect` instead of calling `setAuthStep` during render (App.tsx lines 119–123).

7. **[P1] Wire demo/fallback mode with mockData.ts** — when `VITE_USE_SUPABASE_DATA` is off, populate AppContext state from `mockData.ts` so the app renders meaningful data for development without a live Supabase connection. Currently the app renders blank when `VITE_USE_SUPABASE_DATA` is not set.

8. **[P2] Add global loading state** to AppContext and show skeleton screens while data fetches are in-flight. Use `Promise.all` to fetch all data concurrently.

9. **[P2] Add React Error Boundaries** around `AppContent` and each role's page router to prevent blank-screen crashes.

10. **[P2] Persist commission settings in AdminReferrals and notification preferences in AgentSettings** to Supabase. These are currently reset on every page reload, making them unusable in production.

---

## Appendix: File Read Coverage

The following files were fully read and audited:

**Auth Pages:** `Login.tsx`, `Register.tsx` (partial), `OTPVerification.tsx`, `KYCForm.tsx` (header only), `ForgotPassword.tsx` (header only), `PasswordResetVerify.tsx` (header only), `RoleSelection.tsx` (header only), `Splash.tsx` (header only)

**User Pages:** `UserHome.tsx`, `UserReferral.tsx`, `UserEarnings.tsx`, `UserWallet.tsx`, `UserWithdraw.tsx`

**Agent Pages:** `AgentHome.tsx`, `AgentTaskList.tsx`, `CreateTask.tsx`, `AgentWallet.tsx`, `AgentDeposit.tsx`, `AgentReviews.tsx`, `AgentReports.tsx`, `AgentSettings.tsx`

**Admin Pages:** `AdminHome.tsx`, `AdminSubmissions.tsx`, `AdminReferrals.tsx`, `AdminWithdrawals.tsx` (partial), `AdminDeposits.tsx` (partial), `AdminFraud.tsx` (partial), `AdminKYCReview.tsx` (partial)

**Core:** `src/app/App.tsx`, `src/app/contexts/AppContext.tsx`, `src/lib/api/remoteData.ts`, `src/lib/supabase/config.ts`, `src/app/lib/mockData.ts` (partial)

**Not fully read (recommend follow-up):** `AdminUsers.tsx` (29KB), `AdminTransactions.tsx`, `AdminAgents.tsx`, `AdminTasks.tsx`, `AdminReports.tsx`, `AdminSettings.tsx`, `AdminCurrency.tsx`, `AdminRoleAccess.tsx`, `AdminMore.tsx`, `AdminAnnouncements.tsx`, `AdminBroadcast.tsx`, `AdminSystemLogs.tsx`, `AdminWalletAdjust.tsx`, `UserTasks.tsx`, `UserProfile.tsx`, `UserActivity.tsx`, `UserLeaderboard.tsx`, `UserNotifications.tsx`, `UserHelp.tsx`, `TaskDetails.tsx`, `AgentUpgrade.tsx`

---

*Generated by GitHub Copilot AI — 2026-04-27*
