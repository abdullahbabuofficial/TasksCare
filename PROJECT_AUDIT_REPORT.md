# TasksCare — Full Project Audit Report

**Date:** 2026-04-30  
**Branch audited:** `main` (sha: `d96be2d`)  
**Auditor:** Copilot Cloud Agent

---

## Executive Summary

TasksCare is a micro-task reward platform built with React + Vite + Supabase. The core architecture is sound: RLS policies protect the database, atomic RPCs exist for all financial operations, and the CI/CD pipeline is properly configured for Cloudflare Pages. However, several critical bugs remain in `mutationApi.ts` that are not yet wired to the safe API alternatives, and two admin pages (`AdminWithdrawals.tsx`) still use unsafe non-atomic write paths. The project is **functionally operable** but **not safe for production financial transactions** until the issues below are resolved.

**Production Readiness Score: 6/10**

---

## 1. Critical Issues

### C-1 — `CreateTask.tsx` imports from `mutationApi` instead of `safeTaskApi`

**File:** `src/app/pages/agent/CreateTask.tsx` line 19  
**Severity:** Critical  

`createTaskRemote` imported from `mutationApi` does **not** check the caller's role (any active user can attempt to create tasks) and does **not** check wallet balance. The RLS policy at the DB level enforces the role restriction (`agent` or `admin`) so arbitrary user task creation will fail at the DB, but the API layer is not defensive. More importantly, the UI wallet balance check at line 167 applies to **all roles** (including `admin`/`super_admin`), incorrectly blocking admins with zero wallet balance from creating tasks.

```
// WRONG — currently in CreateTask.tsx
import { createTaskRemote } from "@/lib/api/mutationApi";

// CORRECT — should be
import { createTaskRemote } from "@/lib/api/safeTaskApi";
// AND change line 167:
if (user.role === "agent" && user.walletUSD < totalBudget) { ... }
```

### C-2 — `submitTaskSubmissionRemote` blocks regular users from submitting proofs

**File:** `src/lib/api/mutationApi.ts` lines 143–145  
**Severity:** Critical (function is broken; low current impact because TaskDetails uses a different path)  

The function contains an incorrect role guard:
```ts
if (profile?.role !== "agent" && profile?.role !== "admin") {
  throw new Error("Agent access required to create tasks.");
}
```
This blocks `role = 'user'` from submitting task proof. The error message is also wrong ("to create tasks" vs "to submit proofs"). **Currently mitigated** because `TaskDetails.tsx` calls `submitTaskProofRemote` (not this function), but the exported function is broken and dangerous if called by any other code.

### C-3 — `AdminWithdrawals.tsx` uses non-atomic `approveWithdrawalRemote` / `rejectWithdrawalRemote`

**File:** `src/app/pages/admin/AdminWithdrawals.tsx` lines 28–33  
**Severity:** Critical (financial integrity risk)  

Both `approveWithdrawalRemote` and `rejectWithdrawalRemote` imported from `mutationApi` are plain `UPDATE` statements with no atomicity:
- `approveWithdrawalRemote` — just marks the transaction `approved`, no duplicate-approval guard  
- `rejectWithdrawalRemote` — marks `rejected` but does NOT return the reserved funds to the user wallet  

Safe atomic RPCs (`approve_withdrawal_atomic`, `reject_withdrawal_atomic`) exist in the database and are implemented in `safeFinancialApi.ts`, but `AdminWithdrawals.tsx` still imports from `mutationApi`.

---

## 2. High Priority Issues

### H-1 — `mutationApi.submitWithdrawalRemote` does NOT use `request_withdrawal_atomic`

**File:** `src/lib/api/mutationApi.ts` lines 209–246  
**Severity:** High (unsafe duplicate exists; correct version deployed in safeFinancialApi)  

The `mutationApi` version does a plain `INSERT INTO transactions` **without deducting from the user's wallet**. This means if called directly, a user could withdraw without losing any balance. `UserWithdraw.tsx` correctly uses `safeFinancialApi.submitWithdrawalRemote` (which calls `request_withdrawal_atomic`), so the safe path is in use — but the unsafe export from `mutationApi` is a loaded gun.

### H-2 — `mutationApi.approveDepositRemote` is non-atomic with read-modify-write fallback

**File:** `src/lib/api/mutationApi.ts` lines 313–350  
**Severity:** High (race-condition risk)  

The `mutationApi` version of `approveDepositRemote`:
1. Does two separate DB calls (UPDATE transaction, then increment wallet) — non-atomic
2. Falls back to a read-modify-write of `wallet_usd` if the RPC fails — classic TOCTOU race condition

`AdminDeposits.tsx` now correctly imports `approveDepositRemote` from `safeFinancialApi` (which uses `approve_deposit_atomic`), so the safe path is in use. The unsafe version should be removed or clearly deprecated.

### H-3 — Missing guard functions in database migrations

**Severity:** High  

The following database guard functions referenced in project requirements are **not present** in any migration file:

| Function | Status |
|---|---|
| `guard_task_budget_integrity` | ❌ NOT FOUND |
| `guard_task_submission_integrity` | ❌ NOT FOUND |
| `wallet_ledger_audit` | ❌ NOT FOUND |

Present and correct:
| Function | Status |
|---|---|
| `approve_submission` | ✅ Present (latest: `20260430110000_approve_submission_rpc.sql`) |
| `approve_deposit_atomic` | ✅ Present (`20260429193000_p0_financial_integrity.sql`) |
| `request_withdrawal_atomic` | ✅ Present |
| `approve_withdrawal_atomic` | ✅ Present |
| `reject_withdrawal_atomic` | ✅ Present |

### H-4 — No unique constraint preventing duplicate task submissions

**Severity:** High  

The `task_submissions` table has no unique constraint on `(task_id, user_id)`. A user can submit proof for the same task multiple times (all in `pending` status). The RLS policy only restricts insert by ownership; it does not prevent duplicates. An approved duplicate would double-credit the user.

---

## 3. Medium Priority Issues

### M-1 — `mutationApi.createTaskRemote` has no role or wallet validation

**File:** `src/lib/api/mutationApi.ts` lines 55–78  
The function only checks `status` and `tasks_disabled`, not the caller's role. Any active user can call it (DB RLS will reject it, but error handling at the application layer is less helpful). This is the version `CreateTask.tsx` currently calls (see C-1).

### M-2 — `TaskDetails.tsx` DEMO_FALLBACK_TASK still present

**File:** `src/app/pages/user/TaskDetails.tsx` lines 32–54  
A hardcoded demo task is displayed when no `selectedTaskId` is set for demo users. For real users, `task` correctly resolves to `null`. The fallback logic is conditionally safe but the presence of hardcoded demo data is a code quality issue.

### M-3 — `profiles` role column does not include `super_admin`

**File:** `supabase/migrations/20260427120000_init_earntask_core.sql` line 11  
The DB constraint is `check (role in ('user', 'agent', 'admin'))`. There is no `super_admin` role in the DB; super_admin status is derived from `email` matching `platform_settings.superAdminEmail`. The `safeTaskApi.ts` line 33 checks for `"super_admin"` role string, which will never match — but this is harmless because `admin` includes super_admin. Documentation should clarify this.

### M-4 — `rejectSubmissionRemote` in `mutationApi` is a plain UPDATE (not via RPC)

**File:** `src/lib/api/mutationApi.ts` lines 172–186  
Rejection is done via direct `.update()` on `task_submissions`. This is lower risk than wallet operations but should be a proper RPC to log to audit_log.

### M-5 — `approve_submission` in `p0_financial_integrity.sql` is superseded but not cleaned

Two versions of `approve_submission` exist in migrations (the first in `20260429193000`, the second full version in `20260430110000`). The second correctly uses `CREATE OR REPLACE FUNCTION`, so the final deployed function is the correct referral-aware version. No action needed, but worth noting.

---

## 4. Low Priority Issues

### L-1 — PR #19 still open (Todo Tracker check from continue[bot])

PR #19 adds `.continue/checks/todo-tracker.md`. It's low risk, adds a non-critical check file, and can be merged or closed without consequence.

### L-2 — `mutationApi.rejectDepositRemote` is a plain UPDATE

**File:** `src/lib/api/mutationApi.ts` lines 352–363  
Deposit rejection is a plain UPDATE (correct for deposits since no wallet was credited). No financial risk, but should write to `audit_log`.

### L-3 — Old branches should be cleaned up

Branches that can be safely deleted after verifying no unique commits:
- `codex/audit-user-frontend-files`
- `codex/identify-ui-issues-mismatches`
- `claude/create-workflow-for-agents-to-move-server`
- `claude/make-blog-public-accessible`
- `copilot/audit-frontend-projects`
- `copilot/audit-project-for-completion`
- `copilot/check-references-in-commit`
- `copilot/create-blogs-page-plan`
- `copilot/create-complete-workflow-for-ai-agents`
- `copilot/deploy-main-public-admin-edge`
- `copilot/fix-ui-design-issue`

Branches to **keep**:
- `main`
- `backup-main-repair`
- `copilot/complete-project-for-deployments`

### L-4 — E2E smoke test is minimal

**File:** `e2e/smoke.spec.ts`  
The test only checks that the root element exists. No task submission, wallet, or admin flow coverage.

### L-5 — `tests/` directory is empty

No unit tests for API functions (`mutationApi`, `safeFinancialApi`, `safeTaskApi`).

---

## 5. Files Affected by Critical Issues

| File | Issue | Fix Required |
|---|---|---|
| `src/app/pages/agent/CreateTask.tsx` | Uses mutationApi instead of safeTaskApi; wallet check applies to all roles | C-1 |
| `src/lib/api/mutationApi.ts` | `submitTaskSubmissionRemote` role guard wrong | C-2 |
| `src/lib/api/mutationApi.ts` | `submitWithdrawalRemote` not atomic | H-1 |
| `src/lib/api/mutationApi.ts` | `approveDepositRemote` not atomic | H-2 |
| `src/lib/api/mutationApi.ts` | `approveWithdrawalRemote`/`rejectWithdrawalRemote` not atomic | C-3 |
| `src/app/pages/admin/AdminWithdrawals.tsx` | Imports unsafe withdrawal functions | C-3 |
| `supabase/migrations/` | Missing guard functions | H-3 |
| `task_submissions` table | No duplicate submission constraint | H-4 |

---

## 6. What Is Already Fixed / Working

| Area | Status |
|---|---|
| `safeFinancialApi.ts` — all 4 atomic RPCs wired correctly | ✅ |
| `safeTaskApi.ts` — role check and agent-only wallet check | ✅ |
| `UserWithdraw.tsx` — uses safeFinancialApi (PR #23 merged) | ✅ |
| `AdminDeposits.tsx` — approveDepositRemote uses safeFinancialApi (PR #23 merged) | ✅ |
| `TaskDetails.tsx` — calls `submitTaskProofRemote`, correct path for users | ✅ |
| `approve_submission` RPC — atomic, referral-aware, admin-only | ✅ |
| `request_withdrawal_atomic` RPC | ✅ |
| `approve_deposit_atomic` RPC | ✅ |
| `approve_withdrawal_atomic` RPC | ✅ |
| `reject_withdrawal_atomic` RPC | ✅ |
| `profiles_wallet_usd_non_negative` DB constraint | ✅ |
| CI/CD workflow with Quality Gate | ✅ |
| `workflow_dispatch` support | ✅ |
| Public blog accessible without login | ✅ |
| Audit log table and admin RLS | ✅ |
| `is_admin()` and `is_super_admin()` helper functions | ✅ |

---

## 7. Risk Assessment

| Risk | Likelihood | Impact | Severity |
|---|---|---|---|
| Admin double-approves withdrawal (no atomic guard) | Medium | High (financial) | **Critical** |
| Rejected withdrawal doesn't return funds to user | Medium | High (financial) | **Critical** |
| Admin blocked from creating tasks due to wallet check | High | Medium (UX) | **High** |
| Duplicate task submission credits user twice | Low | High (financial) | **High** |
| User calls submitTaskSubmissionRemote accidentally | Low | Low (guarded by safeTaskApi path) | Medium |

---

## 8. Production Readiness Score: 6/10

| Category | Score |
|---|---|
| DB schema and migrations | 8/10 |
| Financial atomicity (safe paths) | 9/10 |
| Financial atomicity (admin write paths) | 4/10 — AdminWithdrawals still unsafe |
| Task creation logic | 5/10 — wrong import in CreateTask.tsx |
| Task submission flow | 8/10 — correct path in use |
| RLS policies | 7/10 — missing super_admin in tasks insert policy (covered by admin role) |
| Test coverage | 3/10 — minimal E2E, no API unit tests |
| CI/CD pipeline | 9/10 |
| Code cleanliness (dead/unsafe exports in mutationApi) | 4/10 |
