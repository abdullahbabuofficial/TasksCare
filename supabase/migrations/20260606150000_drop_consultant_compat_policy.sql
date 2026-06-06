-- Close the consultant profile over-exposure — final step of the phased rollout
-- (2026-06-06).
--
-- 20260606130000 introduced the consultant-safe `support_ticket_users` view.
-- 20260606140000 temporarily re-created the broad
-- "profiles_select_consultant_for_ticket_users" policy so the pre-view
-- consultant-desk build kept working until it could be redeployed.
--
-- The consultant-desk has now been redeployed to read customer profiles from
-- `support_ticket_users`, so the broad policy is no longer needed. Dropping it
-- removes consultant read access to full profile rows (KYC document URLs,
-- payment details, phone/address, referral linkage); consultants now see only
-- the safe columns the view projects.
--
-- Idempotent: safe to re-run.

drop policy if exists "profiles_select_consultant_for_ticket_users"
  on public.profiles;
