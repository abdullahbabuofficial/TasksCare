# Security & Correctness Hardening — 2026-06-06

> **DEPLOYED 2026-06-06 to production** (`zrkulovinrubcegrnxwv` / Cloudflare account
> `c7fada33…`). Validated by the full live e2e suite (38/38 passing) and live
> smoke checks (all surfaces HTTP 200).
>
> What was applied, in order:
> 1. **DB migrations** — `20260606120000` + `130000` via `supabase db push`
>    (user). Phased consultant rollout then applied via the Supabase Management
>    API SQL endpoint: `140000` (temporary compat policy) while the desk was
>    redeployed, then `150000` (drop the compat policy) once the view-based desk
>    was live. Net end state: `support_ticket_users` view present, broad
>    consultant policy removed.
> 2. **Edge function** — `make-server-83992acc` redeployed via the Management API
>    (Docker-free path; `scripts/deploy-edge-supabase-api.mjs`). Now version 37,
>    `/health` → 200.
> 3. **Frontends** — public (`taskscare-frontend`), admin (`taskscare-admin`),
>    and consultant-desk (`taskscare-consultant`) all rebuilt and deployed to
>    Cloudflare Pages.
>
> **Migration-history note:** `140000` and `150000` were applied as raw SQL via
> the Management API, so they are NOT in the `supabase_migrations` history. A
> future `supabase db push` will re-apply both; they are idempotent and their net
> effect (create-then-drop the compat policy) leaves the same end state, so this
> is safe. See `STAGING_QA.md` for the validation checklist.

## Summary

This pass closes a super-admin identity-disclosure hole, moves money minimums
from browser-only checks to enforced server-side guards, removes a lost-update
race on profile settings, improves audit/observability and rate-limiting on
sensitive admin endpoints, and fixes currency-conversion precision drift. The
changes span one SQL migration, the edge function, and two client modules.

---

## Fix 1 — Restrict `platform_settings` reads (super-admin identity disclosure)

- **Finding:** The `platform_settings` table was readable by any authenticated
  user, exposing the protected keys `superAdminEmail` and `rolePermissions`.
  This leaked the super-admin's identity and the full role/permission matrix to
  ordinary users.
- **Severity:** High (identity disclosure / information leak).
- **Fix:** Replaced the authenticated SELECT policy with one that excludes the
  protected keys: `using (key not in ('superAdminEmail', 'rolePermissions'))`.
  Admins retain full read access through the existing OR-combined
  `platform_settings_admin` (`FOR ALL using is_admin()`) policy, so the admin
  Role Access / Settings pages keep working. Normal users can still read
  non-sensitive keys (referral rates, currency, fees, etc.).
- **Files:** `supabase/migrations/20260606120000_security_hardening.sql:21-25`
- **Deployment note:** Applied via `supabase db push`. Verify after deploy that
  a non-admin session cannot select the two protected keys and that admin pages
  still load settings.

## Fix 2 — Server-side enforcement of money minimums

- **Finding:** Minimum withdrawal ($5), minimum deposit ($10), and minimum task
  reward ($0.10) were enforced only in the browser. A user could bypass them by
  calling the RPCs or inserting rows directly.
- **Severity:** High (business-logic / financial control bypass).
- **Fix:** Added `BEFORE INSERT` triggers (additive, idempotent):
  - `enforce_transaction_minimums` on `public.transactions` — checks
    `min_withdrawal_usd` / `min_deposit_usd` from `platform_settings` (falling
    back to 5 / 10) for `withdrawal` / `deposit` rows.
  - `enforce_task_reward_minimum` on `public.tasks` — checks
    `min_task_reward_usd` (seeded at `0.10`, falling back to `0.10`).
  Both are `security definer`, raise check-constraint error `23514` on
  violation, and **exempt** `service_role` (migrations / server jobs) and admins
  (`is_admin()`) so manual corrections still work. Existing money-flow semantics
  are unchanged; these only add guards.
- **Files:**
  - `supabase/migrations/20260606120000_security_hardening.sql:31-33` (seed
    `min_task_reward_usd`)
  - `supabase/migrations/20260606120000_security_hardening.sql:40-77`
    (transaction-minimums trigger + function)
  - `supabase/migrations/20260606120000_security_hardening.sql:83-112`
    (task-reward-minimum trigger + function)
- **Deployment note:** Applied via `supabase db push`. Confirm the
  `min_withdrawal_usd` / `min_deposit_usd` settings rows exist (seeded by an
  earlier migration); only `min_task_reward_usd` is seeded here.

## Fix 3 — Atomic profile-settings merge (lost-update race)

- **Finding:** Profile `platform_settings` (JSONB) was saved with a client-side
  read-merge-write. Two concurrent saves (two tabs / devices) could overwrite
  each other and silently drop keys.
- **Severity:** Medium (data-loss / correctness).
- **Fix:**
  - Added the `update_my_profile_settings(jsonb)` RPC (`security definer`,
    self-scoped via `auth.uid()`) that merges the partial patch into the stored
    JSONB on the server in a single statement
    (`coalesce(platform_settings, '{}') || p_settings) - <null-valued keys>`).
    Keys whose value is JSON `null` are deleted; all others are merged. Execute
    is revoked from `public` and granted to `authenticated`. It touches only the
    caller's own row and only the `platform_settings` column, so the existing
    `guard_profile_sensitive_updates` trigger still passes.
  - `updateProfileRemote` now writes plain profile columns directly and routes
    `platform_settings` through the new RPC instead of read-merge-write.
- **Files:**
  - `supabase/migrations/20260606120000_security_hardening.sql:121-157` (RPC +
    grant)
  - `src/lib/api/mutationApi.ts:488-509` (`updateProfileRemote`)
- **Deployment note:** Migration must be applied **before** the new frontend
  build ships, since the client now calls the RPC by name.

## Fix 4 — Audit logging + rate limiting on sensitive admin endpoints

- **Finding:** `/auth/admin-reset-password` recorded resets only to the console
  (no durable audit trail), and `/admin/secrets/rotate` had no per-admin rate
  limit, allowing unbounded rotation calls.
- **Severity:** Medium (auditability / abuse prevention).
- **Fix:**
  - `/auth/admin-reset-password` now inserts an `audit_log` row
    (`action: 'admin_reset_password'`, actor, target user, target email) in
    addition to console logging, with an existing per-admin rate limit of
    10/hour.
  - `/admin/secrets/rotate` now enforces a per-admin rate limit of 10/hour
    (`rate-limit:secret-rotate:<adminUserId>`, 1-hour window) returning HTTP 429
    when exceeded, alongside the existing `super_admin_secret_rotate` audit-log
    entry.
- **Files:**
  - `supabase/functions/make-server-83992acc/index.ts:858-871,913-928`
    (admin-reset-password rate limit + audit log)
  - `supabase/functions/make-server-83992acc/index.ts:1309-1322,1358-1361`
    (secrets/rotate rate limit)
- **Deployment note:** Requires redeploy of the `make-server-83992acc` edge
  function. Depends on the `audit_log` table existing (already present).

## Fix 5 — Image upload no longer silently persists a `data:` URL

- **Finding:** `uploadImageToStorage` fell back to returning the raw base64
  `data:` URL when the Storage upload failed, causing an unusable data URL to be
  persisted in the database instead of surfacing the error.
- **Severity:** Low/Medium (correctness / data integrity).
- **Fix:** On upload failure it now throws `Image upload failed: <message>`;
  callers surface the error to the user (toast) instead of saving a broken URL.
- **Files:** `src/lib/api/mutationApi.ts:1149-1160`
- **Deployment note:** Frontend rebuild only.

## Fix 6 — Currency conversion precision drift

- **Finding:** BDT→USD conversion did raw float division (`amount / rate`),
  producing values like `0.008333333…` with no rounding strategy, causing
  precision drift and mismatched audit amounts. The converted value is sent to
  the server as `amount_usd` for withdrawals
  (`src/app/pages/user/UserWithdraw.tsx:87`) and deposits
  (`src/app/pages/agent/AgentDeposit.tsx:69`), so drift affects stored money.
- **Severity:** Low/Medium (financial correctness).
- **Fix:** Cross-currency results are now rounded to 2 decimal places (cents)
  with a robust helper — `Math.round((value + Number.EPSILON) * 100) / 100` —
  that avoids float artifacts. Identity conversions (USD→USD, BDT→BDT) stay
  exact (no rounding) and function signatures and stored representation are
  unchanged. The display/format helpers are unaffected. Test coverage was
  extended in `src/lib/money.test.ts` (fractional BDT↔USD, identity, and a
  "≤ 2 decimal places" assertion); `npx vitest run src/lib/money.test.ts`
  passes (8 tests).
- **Files:**
  - `src/lib/money.ts:5-29` (`roundMoney` helper + `convertCurrency`)
  - `src/lib/money.test.ts` (extended cases)
- **Deployment note:** Frontend rebuild only.

---

## 7. Consultant profile over-exposure (KYC docs / payment details)

- **Finding:** The `profiles_select_consultant_for_ticket_users` policy granted
  row-level SELECT on the **entire** profiles row for any user with a support
  ticket. RLS is row-level, so consultants could read `kyc_nid_url`,
  `kyc_selfie_url`, payment account details (`platform_settings`), `phone`,
  `address`, and referral linkage — none of which the desk uses.
- **Severity:** Medium (sensitive PII / financial data exposure to consultants).
- **Fix:** Replace the broad policy with a definer view `support_ticket_users`
  that projects only the desk-rendered columns (id, email, full_name, role,
  avatar_url, status, kyc_status, wallet_usd, wallet_bdt, currency, level,
  created_at), with consultant + ticket authorization embedded in its `WHERE`.
  Consultant-desk customer reads now use the view; the consultant's own profile
  still reads from `profiles`.
- **Files:**
  - `supabase/migrations/20260606130000_consultant_profile_scope.sql`
  - `consultant-desk/frontend/src/api/profiles.ts` (`getProfile`,
    `getProfilesByIds` → `support_ticket_users`; `getMyProfile` unchanged)
- **Deployment note:** Migration + consultant-desk rebuild. `db lint` will WARN
  on the security-definer view (intentional; auth is embedded in the view).

## 8. Audit super-admin secret-registry reads

- **Finding:** All mutating admin endpoints were audited, but the super-admin
  **read** of `/admin/secret-registry` (reveals which third-party credentials are
  configured) was not logged.
- **Severity:** Low (observability gap on a sensitive read).
- **Fix:** Insert an `audit_log` row (`super_admin_secret_registry_view`) on that
  endpoint, mirroring the rotate audit. Wrapped so an audit failure doesn't break
  the read.
- **Files:** `supabase/functions/make-server-83992acc/index.ts` (secret-registry handler)
- **Deployment note:** Edge redeploy.

## 9. Single source of truth for currency conversion + upload retry

- **Finding / cleanup:** A second, un-rounded `convertCurrency` lived in
  `CurrencyToggle.tsx` (dead code — all callers import from `@/lib/money`).
  Separately, `uploadImageToStorage` now throws on failure (fix 5 in the earlier
  batch), but a single transient network blip would fail the whole upload.
- **Fix:** Removed the duplicate converter; `uploadImageToStorage` now retries
  once (400 ms back-off) before throwing.
- **Files:**
  - `src/app/components/CurrencyToggle.tsx` (removed dead `convertCurrency`)
  - `src/lib/api/mutationApi.ts` (`uploadImageToStorage` retry loop)
- **Deployment note:** Frontend rebuild only.
