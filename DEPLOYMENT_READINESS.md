# TasksCare — Deployment Readiness

**Date:** 2026-04-30  
**Branch:** `main`

---

## 1. GitHub Actions Status

### Active Workflows

| Workflow | Trigger | Status (latest run on main) |
|---|---|---|
| `Build and Deploy to Cloudflare Pages` | push/PR/dispatch | ✅ In progress (run 25179434438) — triggered by latest main push |
| `Production Quality Gate` | push/PR | ✅ In progress (run 25179434460) |
| `CI` | push | ✅ `success` (run 25179434407) |

### Recent History

| Run | Workflow | Branch | Result |
|---|---|---|---|
| 25179434407 | CI | main | ✅ success |
| 25177204241 | CI | main | ❌ failure (previous commit) |
| 25177204235 | Production Quality Gate | main | ❌ failure (previous commit — pre-PR #23) |
| 25177204233 | Build and Deploy | main | ❌ failure (pre-PR #23) |
| 25163296865 | CI | copilot/deploy-main-public-admin-edge | ✅ success |
| 25163296850 | Build and Deploy | copilot/deploy-main-public-admin-edge | ✅ success |

**Summary:** PR #23 was merged at 17:22 UTC on 2026-04-30. The latest CI run on `main` passed. The deploy workflow is currently in progress.

---

## 2. Cloudflare Pages Status

### Project Configuration

| Setting | Value |
|---|---|
| Public project name | `taskscare-frontend` (or `$CLOUDFLARE_PAGES_PROJECT_PUBLIC`) |
| Admin project name | `taskscare-admin` (or `$CLOUDFLARE_PAGES_PROJECT_ADMIN`) |
| Build command (public) | `npm run build:public` |
| Build command (admin) | `npm run build:admin` |
| Output dir (public) | `Build Frontend/Public` |
| Output dir (admin) | `Build Frontend/Admin` |
| Node version | `20` |

### Deploy Triggers

| Trigger | Deploy public | Deploy admin | Deploy edge |
|---|---|---|---|
| Push to `main` | ✅ | ✅ | ✅ |
| PR to `main` | ✅ (branch: `pr-N`) | ✅ (branch: `pr-N`) | ❌ (edge skip on PR) |
| `workflow_dispatch` | configurable | configurable | configurable |

### Deploy Gate

All deploys require the **Quality Gate** job to pass first:
- `npm run lint` ✅
- `npm run typecheck` ✅
- `npm run test` ✅
- `npm run build` ✅
- `npm run test:e2e` ✅

---

## 3. Supabase Status

### Migrations Applied (in order)

| File | Description | Status |
|---|---|---|
| `20260427120000_init_earntask_core.sql` | Core tables + RLS | Applied |
| `20260427120100_auth_user_profile.sql` | Auth triggers | Applied |
| `20260427130000_admin_rls_policies.sql` | Admin policies + audit_log | Applied |
| `20260427143000_dashboard_rpc_helpers.sql` | Dashboard RPCs | Applied |
| `20260427160000_admin_analytics_rpc.sql` | Analytics RPCs | Applied |
| `20260428000000_production_completion.sql` | Profile columns + platform_settings | Applied |
| `20260428010000_agent_upgrade_requests.sql` | Agent upgrade flow | Applied |
| `20260429120000_storage_avatars.sql` | Storage bucket | Applied |
| `20260429131000_storage_avatars_proof_size.sql` | Proof size limits | Applied |
| `20260429140000_ensure_avatars_bucket_idempotent.sql` | Idempotent bucket | Applied |
| `20260429153000_fix_public_leaderboard_ambiguity.sql` | Leaderboard fix | Applied |
| `20260429170000_guard_admin_set_user_role.sql` | Role change guard | Applied |
| `20260429171000_notifications_admin_select.sql` | Notifications policy | Applied |
| `20260429173000_user_agent_capabilities.sql` | Agent access controls | Applied |
| `20260429185000_guard_profile_sensitive_updates.sql` | Profile guard | Applied |
| `20260429190000_guard_sensitive_platform_settings.sql` | Settings guard | Applied |
| `20260429193000_p0_financial_integrity.sql` | Atomic financial RPCs + wallet constraint | Applied |
| `20260429200000_blog_posts.sql` | Blog posts table | Applied |
| `20260430100000_fix_referral_dynamic_rates.sql` | Dynamic referral rates | Applied |
| `20260430110000_approve_submission_rpc.sql` | Full approve_submission with referrals | Applied |
| `20260430130000_grant_referral_network_execute.sql` | RPC grants | Applied |

### Key RPCs Present

| RPC | Purpose | Status |
|---|---|---|
| `approve_submission` | Atomic submission approval + referral commission | ✅ |
| `request_withdrawal_atomic` | Deduct balance + create pending tx | ✅ |
| `approve_deposit_atomic` | Credit wallet + mark deposit approved | ✅ |
| `approve_withdrawal_atomic` | Mark withdrawal approved (balance already deducted) | ✅ |
| `reject_withdrawal_atomic` | Mark rejected + return balance to user | ✅ |
| `is_admin()` | Helper for RLS policies | ✅ |
| `is_super_admin()` | Super admin detection via email | ✅ |
| `admin_update_user_access` | Per-account restriction with audit log | ✅ |
| `admin_set_user_role` | Role change (super_admin only) | ✅ |

### Missing

| Guard | Status |
|---|---|
| `guard_task_budget_integrity` | ❌ NOT in any migration |
| `guard_task_submission_integrity` | ❌ NOT in any migration |
| `wallet_ledger_audit` view | ❌ NOT in any migration |

### Pending Migrations to Apply

```
supabase/migrations/20260430200000_prevent_duplicate_submissions.sql  (to be created)
supabase/migrations/20260430210000_guard_task_integrity.sql           (optional P2)
```

---

## 4. Secrets Checklist

### Required for Build + Deploy

| Secret | Required | Source |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ Required | GitHub Secrets |
| `VITE_SUPABASE_ANON_KEY` | ✅ Required | GitHub Secrets |
| `CLOUDFLARE_API_TOKEN` (or `CF`) | ✅ Required for Pages deploy | GitHub Secrets |

### Optional but Recommended

| Secret / Variable | Purpose | Source |
|---|---|---|
| `VITE_PUBLIC_SITE_URL` | Canonical URL for blogs/sharing | GitHub Secrets (defaults to `https://taskscare.com`) |
| `CLOUDFLARE_ACCOUNT_ID` | Wrangler deploy | GitHub Secrets or Variables |
| `CLOUDFLARE_PAGES_PROJECT_PUBLIC` | Cloudflare project name | GitHub Variables (defaults to `taskscare-frontend`) |
| `CLOUDFLARE_PAGES_PROJECT_ADMIN` | Cloudflare project name | GitHub Variables (defaults to `taskscare-admin`) |
| `SUPABASE_ACCESS_TOKEN` | Edge Function deploy | GitHub Secrets (edge deploy skipped if missing) |
| `SUPABASE_PROJECT_REF` | Edge Function deploy | GitHub Variables (defaults to `zrkulovinrubcegrnxwv`) |

### Security Notes

- ❌ Never commit `.env`, API tokens, service-role keys to the repository
- ❌ Do not expose `SUPABASE_SERVICE_ROLE_KEY` in browser code
- ✅ `VITE_SUPABASE_ANON_KEY` is safe for browser (enforced by Supabase RLS)

---

## 5. Final Go-Live Checklist

### Pre-Deploy Code Fixes

- [ ] **P0**: Fix `AdminWithdrawals.tsx` — import from `safeFinancialApi` (see FINAL_FIX_PLAN step 1)
- [ ] **P0**: Fix `CreateTask.tsx` — import from `safeTaskApi` + scope wallet check to agents (see FINAL_FIX_PLAN step 2)
- [ ] **P1**: Fix `submitTaskSubmissionRemote` role guard in `mutationApi.ts` (see FINAL_FIX_PLAN step 3)
- [ ] **P1**: Add duplicate submission constraint migration (see FINAL_FIX_PLAN step 4)

### CI/CD Verification

- [ ] All Quality Gate checks pass on `main`
- [ ] `npm run typecheck` exits 0
- [ ] `npm run lint` exits 0
- [ ] `npm run build` exits 0
- [ ] `npm run test:e2e:playwright` exits 0
- [ ] Cloudflare Pages deploy completes without error
- [ ] Public site reachable at production domain
- [ ] Admin site reachable at admin subdomain

### Database

- [ ] All migrations applied to production Supabase project `zrkulovinrubcegrnxwv`
- [ ] `request_withdrawal_atomic` callable by authenticated users
- [ ] `approve_submission` callable only by authenticated admins
- [ ] `profiles_wallet_usd_non_negative` constraint is active (wallet cannot go negative)
- [ ] RLS enabled on all tables: profiles, tasks, task_submissions, transactions, notifications, announcements, audit_log

### Post-Deploy Smoke Tests

- [ ] Register a new user account
- [ ] Log in and view task list
- [ ] Start a task and submit proof screenshot
- [ ] Admin: log in, view pending submissions, approve one submission
- [ ] Verify user wallet balance increases by task reward
- [ ] Agent: deposit → verify admin can approve deposit atomically
- [ ] Agent: request withdrawal → verify admin can approve/reject with correct balance handling
- [ ] Admin: create a task (verify wallet check does NOT block admin)
- [ ] Agent: create a task with insufficient wallet (verify wallet check DOES block agent)

---

## 6. Is Main Branch Safe to Deploy?

**Conditional YES** — as of 2026-04-30 after PR #23 merge, `main` is deployable for most user-facing features. However, `AdminWithdrawals.tsx` still uses non-atomic withdrawal approval/rejection, which is a financial integrity risk. 

**Recommendation:** Apply fixes C-1, C-2, C-3 from `FINAL_FIX_PLAN.md` before pushing to the live production environment serving real transactions.

| Feature Area | Deploy Safe? | Blocker |
|---|---|---|
| User task browsing and submission | ✅ Yes | None |
| User wallet view | ✅ Yes | None |
| User withdrawal request | ✅ Yes | Atomic via safeFinancialApi |
| Agent task creation | ⚠️ Partial | Admin/super_admin blocked by wallet check |
| Admin deposit approval | ✅ Yes | Atomic via safeFinancialApi |
| Admin withdrawal approval/rejection | ❌ No | Non-atomic; rejection does not return funds |
| Admin submission approval | ✅ Yes | Atomic via approve_submission RPC |
| Public blog | ✅ Yes | None |
