# TasksCare — Copilot Task Checklist

Status legend: `TODO` | `IN_PROGRESS` | `DONE`  
Priority: `P0` = Critical (blocks production) | `P1` = High | `P2` = Medium/Low

> **Reconciled 2026-06-12:** All P0 and P1 items are complete (verified in code),
> and the bulk of P2 hardening has shipped. Remaining open work is listed in the
> "Still Open" section at the bottom. Item numbers are preserved for traceability.

---

## P0 — Financial Safety (Must fix before going live)

| # | Task | File(s) | Status |
|---|---|---|---|
| 1 | Fix `AdminWithdrawals.tsx` to use atomic `approve/rejectWithdrawalRemote` from `safeFinancialApi` | `src/app/pages/admin/AdminWithdrawals.tsx` | DONE |
| 2 | Fix `CreateTask.tsx` to import `createTaskRemote` from `safeTaskApi` instead of `mutationApi` | `src/app/pages/agent/CreateTask.tsx` | DONE |
| 3 | Fix wallet balance check in `CreateTask.tsx` to only block agents (`user.role === 'agent'`), not admins/super_admins | `src/app/pages/agent/CreateTask.tsx` | DONE |

---

## P1 — Correctness (Fix before soft launch)

| # | Task | File(s) | Status |
|---|---|---|---|
| 4 | Remove wrong role guard from `submitTaskSubmissionRemote` — users must be allowed to submit | `src/lib/api/mutationApi.ts` | DONE |
| 5 | Add unique constraint on `(task_id, user_id)` to prevent duplicate task submissions | `supabase/migrations/20260430200000_prevent_duplicate_submissions.sql` | DONE |
| 6 | Remove/deprecate the unsafe non-atomic `mutationApi` financial helpers | `src/lib/api/mutationApi.ts` | DONE (removed — see comment at top of Withdrawals section) |
| 7 | Confirm no component still calls the unsafe versions of the above functions (grep check) | All `*.tsx` files | DONE |
| 8 | Merge or close PR #19 (Todo Tracker check from continue[bot]) | GitHub | TODO |

---

## P2 — Hardening (Post-launch improvements)

| # | Task | File(s) | Status |
|---|---|---|---|
| 9 | Submission integrity guards for paused/expired/full tasks | `supabase/migrations/20260502120000_*`, `..._task_review_queue.sql` | DONE (enforced in atomic RPCs/triggers) |
| 10 | Add `wallet_ledger_audit` view for reconciliation | New migration | TODO |
| 11 | Agent wallet/budget guard before task creation | `supabase/migrations/20260502140000_taskscare_budget_escrow.sql` | DONE (`create_task_atomic` escrow) |
| 12 | Add unit tests for `safeFinancialApi.ts` functions | `src/lib/api/safeFinancialApi.test.ts` | DONE (PR #57) |
| 13 | Add unit tests for `safeTaskApi.ts` createTaskRemote | `src/lib/api/safeTaskApi.test.ts` | DONE (PR #57) |
| 14 | Expand `e2e/smoke.spec.ts` with task submission and wallet flows | `e2e/smoke.spec.ts` | TODO |
| 15 | Delete old stale branches (see list in audit report) | GitHub | TODO |
| 16 | Gate `DEMO_FALLBACK_TASK` in `TaskDetails.tsx` to demo mode only | `src/app/pages/user/TaskDetails.tsx` | DONE (PR #57) |
| 17 | Add `audit_log` INSERT inside `rejectSubmissionRemote` | `src/lib/api/mutationApi.ts` | DONE |
| 18 | Add `audit_log` INSERT inside `rejectDepositRemote` | `src/lib/api/mutationApi.ts` | DONE |

---

## Still Open

| # | Task | Notes |
|---|---|---|
| 8 | Decide on PR #19 (Todo Tracker continue[bot] check) | Stale since April; existing `.continue` check already fails to init |
| 10 | `wallet_ledger_audit` reconciliation view | Nice-to-have for finance reconciliation dashboards |
| 14 | Expand Playwright `e2e/smoke.spec.ts` | Vitest e2e flows exist under `tests/e2e/`; Playwright smoke is still thin |
| 15 | Prune stale remote branches | Housekeeping |

---

## Already Done (DONE)

| # | Task | Notes |
|---|---|---|
| ✅ | `UserWithdraw.tsx` uses `safeFinancialApi.submitWithdrawalRemote` | Fixed in PR #23 |
| ✅ | `AdminDeposits.tsx` uses `safeFinancialApi.approveDepositRemote` | Fixed in PR #23 |
| ✅ | `approve_submission` RPC is atomic and referral-aware | Migration 20260430110000 |
| ✅ | `request_withdrawal_atomic`, `approve_deposit_atomic`, `approve_withdrawal_atomic`, `reject_withdrawal_atomic` RPCs deployed | Migration 20260429193000 |
| ✅ | `profiles_wallet_usd_non_negative` DB constraint | Migration 20260429193000 |
| ✅ | `is_admin()` and `is_super_admin()` DB helper functions | Migration 20260429173000 |
| ✅ | `TaskDetails.tsx` uses `submitTaskProofRemote` (correct user path) | Current main |
| ✅ | `admin_update_user_access` RPC is safe and audited | Migration 20260429173000 |
| ✅ | CI workflow with Quality Gate, lint, typecheck, build, E2E | `.github/workflows/cloudflare-pages.yml` |
| ✅ | `workflow_dispatch` support in deploy workflow | `.github/workflows/cloudflare-pages.yml` |
| ✅ | Public blog page accessible without login | PR #17, #18 |
| ✅ | `safeTaskApi.ts` correctly checks role and agent wallet balance | `src/lib/api/safeTaskApi.ts` |
| ✅ | `safeFinancialApi.ts` all 4 atomic RPCs wired | `src/lib/api/safeFinancialApi.ts` |

---

## Execution Order

```
P0-1 → P0-2 → P0-3   (fix in single PR — admin withdrawals + create task)
P1-4 → P1-5           (fix submitTaskSubmissionRemote + add DB constraint)
P1-6 → P1-7           (deprecate dead code)
P1-8                   (merge/close PR #19)
P2-9 through P2-18    (hardening — can be spread across multiple PRs)
```
