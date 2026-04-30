# TasksCare — Final Fix Plan

**Priority order:** P0 (financial safety) → P1 (correctness) → P2 (hardening)

---

## Step 1 — Fix `AdminWithdrawals.tsx` (P0 — Financial Integrity)

**File:** `src/app/pages/admin/AdminWithdrawals.tsx`  
**Problem:** `approveWithdrawalRemote` and `rejectWithdrawalRemote` imported from `mutationApi` are non-atomic plain UPDATEs. Rejection does not return funds.

**Change:**
```diff
- import {
-   fetchWithdrawalsForAdmin,
-   approveWithdrawalRemote,
-   logAdminExportRemote,
-   rejectWithdrawalRemote,
- } from "@/lib/api/mutationApi";
+ import {
+   fetchWithdrawalsForAdmin,
+   logAdminExportRemote,
+ } from "@/lib/api/mutationApi";
+ import {
+   approveWithdrawalRemote,
+   rejectWithdrawalRemote,
+ } from "@/lib/api/safeFinancialApi";
```

**Acceptance criteria:**
- Admin can approve a pending withdrawal — transaction status becomes `approved`, no further balance change (balance already deducted at request time by `request_withdrawal_atomic`)
- Admin can reject a pending withdrawal — transaction status becomes `rejected`, user wallet balance is restored
- Double-clicking approve fails gracefully with error toast

---

## Step 2 — Fix `CreateTask.tsx` import and wallet guard (P0 — Role Correctness)

**File:** `src/app/pages/agent/CreateTask.tsx`

**Change A — Switch to safeTaskApi:**
```diff
- import { createTaskRemote } from "@/lib/api/mutationApi";
+ import { createTaskRemote } from "@/lib/api/safeTaskApi";
```

**Change B — Scope wallet check to agents only (line ~167):**
```diff
- if (user.walletUSD < totalBudget) {
+ if (user.role === "agent" && user.walletUSD < totalBudget) {
    toast.error("Insufficient wallet balance — top up first.");
    return;
  }
```

**Acceptance criteria:**
- Agent with insufficient balance: blocked by UI toast, no API call made
- Admin with zero wallet: can create task without being blocked
- Super admin (role=admin in DB) with zero wallet: can create task without being blocked
- Regular user (`role=user`): if they somehow reach CreateTask form, `safeTaskApi` rejects with "Only agents or admins can create tasks"
- Supabase errors are shown via toast (already handled by catch block)

---

## Step 3 — Fix `submitTaskSubmissionRemote` role guard in `mutationApi.ts` (P1)

**File:** `src/lib/api/mutationApi.ts` lines 143–145

**Change:**
```diff
- if (profile?.role !== "agent" && profile?.role !== "admin") {
-   throw new Error("Agent access required to create tasks.");
- }
+ // Role is not restricted for task proof submission — any active user can submit
```

Also remove the misleading role fetch (`role`) from the SELECT since it's no longer needed:
```diff
- .select("role, status, tasks_disabled")
+ .select("status, tasks_disabled")
```

**Acceptance criteria:**
- `submitTaskSubmissionRemote({ task_id, proof_url, note, reward_usd })` succeeds for a user with `role = 'user'`
- Still blocked for suspended or tasks_disabled users

---

## Step 4 — Add duplicate submission constraint to database (P1)

**File:** New migration `supabase/migrations/20260430200000_prevent_duplicate_submissions.sql`

```sql
-- Prevent a user from submitting proof for the same task more than once
-- while it is still pending review.
alter table public.task_submissions
  add constraint if not exists task_submissions_unique_pending
  unique (task_id, user_id);
```

> **Note:** If you want to allow resubmission after rejection, use a partial unique index instead:
> ```sql
> create unique index if not exists task_submissions_one_pending_per_user
>   on public.task_submissions (task_id, user_id)
>   where status = 'pending';
> ```

**Acceptance criteria:**
- Attempting to insert a second pending submission for the same (task_id, user_id) raises a unique violation
- User sees toast: "You have already submitted proof for this task"

---

## Step 5 — Deprecate/clean unsafe functions in `mutationApi.ts` (P1)

**File:** `src/lib/api/mutationApi.ts`

Mark `approveWithdrawalRemote`, `rejectWithdrawalRemote`, `approveDepositRemote`, and `submitWithdrawalRemote` as deprecated with JSDoc and redirect comment:

```ts
/**
 * @deprecated Use `approveWithdrawalRemote` from `safeFinancialApi` instead.
 * This version is non-atomic and does not guard against double-approval.
 */
export async function approveWithdrawalRemote(...) { ... }
```

Optionally remove them entirely after confirming no other callers exist.

**Verify no remaining callers:**
```bash
grep -r "approveWithdrawalRemote\|rejectWithdrawalRemote\|approveDepositRemote" src/ --include="*.ts" --include="*.tsx" | grep -v "safeFinancialApi\|mutationApi.ts"
```

---

## Step 6 — Add missing database guard migrations (P2)

### 6a — `guard_task_submission_integrity`

**File:** `supabase/migrations/20260430210000_guard_task_integrity.sql`

```sql
-- Prevent task submissions for expired or paused tasks
create or replace function public.guard_task_submission_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
begin
  select status, slots_available into v_task
  from public.tasks
  where id = NEW.task_id;

  if not found then
    raise exception 'Task not found';
  end if;

  if v_task.status not in ('available', 'open') then
    raise exception 'Task is not accepting submissions';
  end if;

  if v_task.slots_available <= 0 then
    raise exception 'Task has no available slots';
  end if;

  return NEW;
end;
$$;

create trigger trg_guard_task_submission_integrity
  before insert on public.task_submissions
  for each row execute function public.guard_task_submission_integrity();
```

### 6b — `wallet_ledger_audit`

Create a view for the audit team:

```sql
create or replace view public.wallet_ledger_audit as
select
  p.id as user_id,
  p.email,
  p.role,
  p.wallet_usd,
  coalesce(sum(case when t.type = 'earning'  and t.status = 'completed' then t.amount_usd else 0 end), 0) as total_earned,
  coalesce(sum(case when t.type = 'deposit'  and t.status = 'approved'  then t.amount_usd else 0 end), 0) as total_deposited,
  coalesce(sum(case when t.type = 'withdrawal' and t.status in ('approved','pending') then t.amount_usd else 0 end), 0) as total_withdrawn,
  coalesce(sum(case when t.type = 'commission' and t.status = 'completed' then t.amount_usd else 0 end), 0) as total_commissions
from public.profiles p
left join public.transactions t on t.user_id = p.id
group by p.id, p.email, p.role, p.wallet_usd;
```

---

## Step 7 — Expand E2E test coverage (P2)

**File:** `e2e/smoke.spec.ts`

Add test stubs for the critical user flows:

```ts
test("task list loads for authenticated user", async ({ page }) => { ... });
test("task details page shows correct data", async ({ page }) => { ... });
test("admin can view pending submissions", async ({ page }) => { ... });
test("wallet balance is displayed correctly", async ({ page }) => { ... });
```

---

## Deployment Checklist (After All Fixes)

- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes
- [ ] `npm run test` passes
- [ ] `npm run build` passes
- [ ] `npm run test:e2e:playwright` passes
- [ ] Supabase migration `20260430200000_prevent_duplicate_submissions.sql` applied
- [ ] Supabase migration `20260430210000_guard_task_integrity.sql` applied (optional P2)
- [ ] Verify `AdminWithdrawals.tsx` correctly shows rejected funds returned in user transaction history
- [ ] Verify admin with $0 wallet can create task
- [ ] Verify agent with $0 wallet is blocked from creating task
- [ ] Run `git push origin main` → confirm workflow passes
- [ ] Confirm Cloudflare Pages deploy succeeds
- [ ] Smoke test live URL
