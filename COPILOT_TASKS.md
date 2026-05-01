# TasksCare — Copilot Task Checklist

Status legend: `TODO` | `IN_PROGRESS` | `DONE`  
Priority: `P0` = Critical (blocks production) | `P1` = High | `P2` = Medium/Low

---

## P0 — Financial Safety (Must fix before going live)

| # | Task | File(s) | Status |
|---|---|---|---|
| 1 | Fix `AdminWithdrawals.tsx` to import `approveWithdrawalRemote` and `rejectWithdrawalRemote` from `safeFinancialApi` instead of `mutationApi` | `src/app/pages/admin/AdminWithdrawals.tsx` | TODO |
| 2 | Fix `CreateTask.tsx` to import `createTaskRemote` from `safeTaskApi` instead of `mutationApi` | `src/app/pages/agent/CreateTask.tsx` | TODO |
| 3 | Fix wallet balance check in `CreateTask.tsx` to only block agents (`user.role === 'agent'`), not admins/super_admins | `src/app/pages/agent/CreateTask.tsx` | TODO |

---

## P1 — Correctness (Fix before soft launch)

| # | Task | File(s) | Status |
|---|---|---|---|
| 4 | Remove wrong role guard from `submitTaskSubmissionRemote` in `mutationApi.ts` (lines 143–145) — users must be allowed to submit | `src/lib/api/mutationApi.ts` | TODO |
| 5 | Add unique constraint on `(task_id, user_id)` to prevent duplicate task submissions | New migration | TODO |
| 6 | Mark `approveWithdrawalRemote`, `rejectWithdrawalRemote`, `approveDepositRemote`, `submitWithdrawalRemote` in `mutationApi.ts` as `@deprecated` | `src/lib/api/mutationApi.ts` | TODO |
| 7 | Confirm no component still calls the unsafe versions of the above functions (grep check) | All `*.tsx` files | TODO |
| 8 | Merge or close PR #19 (Todo Tracker check from continue[bot]) | GitHub | TODO |

---

## P2 — Hardening (Post-launch improvements)

| # | Task | File(s) | Status |
|---|---|---|---|
| 9 | Add `guard_task_submission_integrity` trigger to prevent submissions for paused/expired tasks | New migration | TODO |
| 10 | Add `wallet_ledger_audit` view for reconciliation | New migration | TODO |
| 11 | Add `guard_task_budget_integrity` trigger to verify agent wallet has enough balance before task insert | New migration | TODO |
| 12 | Add unit tests for `safeFinancialApi.ts` functions | `tests/` | TODO |
| 13 | Add unit tests for `safeTaskApi.ts` createTaskRemote | `tests/` | TODO |
| 14 | Expand `e2e/smoke.spec.ts` with task submission and wallet flows | `e2e/smoke.spec.ts` | TODO |
| 15 | Delete old stale branches (see list in audit report) | GitHub | TODO |
| 16 | Remove DEMO_FALLBACK_TASK from `TaskDetails.tsx` or clearly gate it to demo mode only | `src/app/pages/user/TaskDetails.tsx` | TODO |
| 17 | Add `audit_log` INSERT inside `rejectSubmissionRemote` | `src/lib/api/mutationApi.ts` | TODO |
| 18 | Add `audit_log` INSERT inside `rejectDepositRemote` | `src/lib/api/mutationApi.ts` | TODO |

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
