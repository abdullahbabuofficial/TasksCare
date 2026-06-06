-- Scope consultant access to customer profiles down to a safe column set
-- (2026-06-06 security hardening).
--
-- Finding: the policy "profiles_select_consultant_for_ticket_users" granted
-- row-level SELECT on the ENTIRE profiles row for any user who had a support
-- ticket. Postgres RLS is row-level (not column-level), so this exposed
-- kyc_nid_url, kyc_selfie_url, payment account details (platform_settings JSONB),
-- phone, address, and referral linkage to every consultant — none of which the
-- support desk uses or renders.
--
-- Fix: replace the broad table policy with a definer view that projects ONLY the
-- columns the desk renders (id, email, full_name, role, avatar_url, status,
-- kyc_status, wallet_usd, wallet_bdt, currency, level, created_at). The
-- authorization (caller is a consultant AND the target user has a ticket) is
-- embedded in the view's WHERE clause, so non-consultants receive zero rows.
--
-- security_invoker = false is intentional: the view runs as its owner and
-- bypasses profiles RLS to project the safe columns, while the embedded
-- is_consultant() + ticket check enforces who may read which rows. (This is the
-- standard "security definer view" pattern; the Supabase advisor flags it as a
-- WARN, which is expected here.)
--
-- Idempotent: safe to re-run. NOTE: the consultant-desk frontend reads customer
-- profiles from this view (support_ticket_users) instead of profiles, so the
-- consultant-desk build must be redeployed together with this migration.

drop policy if exists "profiles_select_consultant_for_ticket_users"
  on public.profiles;

create or replace view public.support_ticket_users
with (security_invoker = false) as
  select
    p.id,
    p.email,
    p.full_name,
    p.role,
    p.avatar_url,
    p.status,
    p.kyc_status,
    p.wallet_usd,
    p.wallet_bdt,
    p.currency,
    p.level,
    p.created_at
  from public.profiles p
  where public.is_consultant()
    and exists (
      select 1
      from public.support_tickets st
      where st.user_id = p.id
    );

revoke all on public.support_ticket_users from public, anon;
grant select on public.support_ticket_users to authenticated;

comment on view public.support_ticket_users is
  'Consultant-safe projection of profiles for users who have a support ticket. '
  'Authorization (consultant + ticket) is embedded in WHERE; exposes only '
  'desk-rendered columns and never KYC document URLs or payment details.';
