# Staging QA — 2026-06-06 Security/Correctness Hardening

Run this checklist on **staging** after applying the two new migrations, redeploying the edge function, and rebuilding both frontends (public/admin **and** consultant-desk). Do **not** validate on production first.

Deploy order (the client calls new RPCs/views by name, so DB must land first):
1. `npm run supabase:db:push` — applies `20260606120000_security_hardening.sql` + `20260606130000_consultant_profile_scope.sql`
2. `npm run edge:deploy` — ships the audit/rate-limit changes
3. `npm run cf:pages:deploy:public` / `:admin` — frontend
4. `npm run cf:pages:deploy:consultant` — consultant-desk (reads the new `support_ticket_users` view)

Seed test accounts first: `npm run seed:test-accounts` (test@user.com / test@agents.com / test@consultant.com / test@superadmin.com, pw `Test@1234`).

---

## A. Money minimums (new BEFORE INSERT triggers)

> The browser already blocks under-minimum amounts; these checks confirm the **server** now blocks a direct RPC/insert that bypasses the UI.

- [ ] **Withdrawal below min** — as a worker with balance, call `request_withdrawal_atomic(p_user, 1.00, ...)` (e.g. via Supabase SQL editor as that user, or a crafted client call). Expect error `Minimum withdrawal is 5`. Wallet **not** debited.
- [ ] **Withdrawal at/above min** — `request_withdrawal_atomic(..., 5.00, ...)` succeeds; wallet debited by exactly 5; one `pending` withdrawal transaction created.
- [ ] **Deposit below min** — submit a $4 deposit. Expect `Minimum deposit is 10`. No deposit row created.
- [ ] **Deposit at/above min** — $10 deposit submits and appears pending.
- [ ] **Task reward below min** — as an agent, create a task with reward `$0.05`. Expect `Minimum task reward is 0.10`. No task created, **no escrow debit**.
- [ ] **Task reward at/above min** — reward `$0.10` creates the task and escrows `reward × slots`.
- [ ] **Admin override** — as admin, an admin-initiated adjustment/manual flow is NOT blocked by the minimums (admins + service-role are exempt).

## B. Regression: refunds / payouts must still work (must NOT be blocked by A)

- [ ] **Submission approval** — worker submits proof, agent/admin approves → worker credited `reward_usd`, slot decrements, referral commissions paid. (Earnings/commissions are type `earning`/`commission`, not gated.)
- [ ] **Task archive refund** — archive a task with unspent slots → agent refunded `slots_available × reward` as an `adjustment`. Refund **succeeds even if below $10** (type is `adjustment`, not `deposit`).
- [ ] **Auto-expire refund** — past-due task refunds unspent budget the same way.

## C. platform_settings read restriction

- [ ] As **test@user.com** (worker), query `select value from platform_settings where key='superAdminEmail'` → **zero rows / not readable**. Same for `rolePermissions`.
- [ ] As worker, referral rates / currency / fee keys are still readable (referral and currency UI render correctly).
- [ ] As **admin**, the Role Access and Settings pages still load `superAdminEmail` and `rolePermissions` (admins keep full read via `platform_settings_admin`).

## D. Atomic profile settings RPC

- [ ] Save one payment method (e.g. bKash) then a different one (e.g. bank) in quick succession from two tabs → **both persist** (no lost key). Previously the read-merge-write could drop one.
- [ ] Clearing a payment field (sending JSON null) removes just that key, leaving others intact.
- [ ] Notification/privacy preference toggles still save.

## E. Consultant profile scoping (new `support_ticket_users` view)

- [ ] Consultant desk inbox + ticket view still show customer **name, email, avatar, KYC status, wallet balance, level** for ticket-holders (no "Unknown user").
- [ ] As **test@consultant.com**, querying `profiles` directly for a customer id returns **nothing** (broad policy removed); the desk works only via the view.
- [ ] Confirm the view does **not** expose `kyc_nid_url`, `kyc_selfie_url`, `platform_settings`, `phone`, `address`, `referred_by` (select those cols from `support_ticket_users` → column does not exist).
- [ ] Consultant can still read **their own** profile (sign-in, header name/avatar render).

## F. Edge function audit + rate limits

- [ ] **admin-reset-password** — perform an admin password reset → a row appears in `audit_log` with `action='admin_reset_password'`.
- [ ] **secret-registry view** — open the super-admin secrets page → `audit_log` row `action='super_admin_secret_registry_view'`.
- [ ] **secrets/rotate rate limit** — rotate secrets 11 times within an hour as super-admin → the 11th returns HTTP 429.

## G. Build gates (already green locally — confirm in CI)

- [ ] `npm run typecheck` · `npm run lint` · `npm run test` · `npm run consultant:typecheck`
- [ ] `npm run test:e2e:money-flow` against staging (needs `SUPABASE_SERVICE_ROLE_KEY`) — covers escrow/approve/refund end to end.
- [ ] `npx supabase@latest db lint --linked` — expect a WARN for the `support_ticket_users` security-definer view (intentional; see migration header).

---

If any **A** check lets an under-minimum amount through, or any **B/E** check blocks a legitimate refund/desk read, stop and re-check the trigger `type` filter and the view authorization before promoting to production.
