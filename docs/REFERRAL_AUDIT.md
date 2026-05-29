# Referral System Audit

**Updated:** 2026-05-29
**Status:** Repaired and guarded for future attribution.

## Current Flow

1. A user opens `/ref/<code>`.
2. The SPA normalizes the code, stores `pending_referral_code`, and redirects to `/sign-up?ref=<code>`.
3. Registration sends `referredBy` to the confirmed-registration Edge endpoint.
4. The Edge endpoint resolves referral code or legacy profile UUID, sets `profiles.referred_by`, and calls `sync_referral_chain_for_user`.
5. `referrals` stores the materialized L1-L3 payout chain.
6. Submission approval RPCs credit task earnings and referral commissions.
7. User Referral reads `referral_network`.
8. Admin Referrals reads backend overview/directory RPCs and saves settings through the audited admin RPC.

## Repairs Completed

- Backfilled missing `referrals` rows from `profiles.referred_by` without retroactive wallet credits.
- Added uniqueness guards for `(user_id, level)` and `(user_id, referrer_id)`.
- Added `sync_referral_chain_for_user(p_user_id uuid)` for trusted registration and repair flows.
- Updated `referral_network` so `commissions_earned` is actual paid commission history, not a current-rate estimate.
- Added `admin_update_referral_settings` with 0-100 percentage validation and audit logging.
- Added `admin_referral_overview` and `admin_referral_directory` for admin analytics/search.
- Removed duplicate referral-rate controls from Admin Settings; Admin Referrals is the settings source of truth.
- Updated stale referral link examples to `taskscare.com/ref/...`.

## Production Verification

After the repair migration:

- Profiles with referral codes missing: `0`
- Profiles with `referred_by`: `39`
- Materialized referral rows: `64`
- Missing L1 materialized rows: `0`
- Duplicate relationship groups: `0`
- Orphan referral rows: `0`
- Self-referral rows: `0`
- Bad-level rows: `0`

## Regression Coverage

- `tests/e2e/referral-flow.e2e.test.ts` verifies sync RPC materialization, referral network levels, L1-L3 payouts, L2/L3 toggle behavior, audited settings updates, invalid percentage rejection, and agent wallet escrow behavior.
- Standard validation remains `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and live `npm run test:e2e:money-flow` with production secrets.
