-- Let admins use the consultant desk with full visibility (2026-06-07).
--
-- The support_ticket_users view (20260606130000) gated rows on is_consultant().
-- Admins are allowed into the consultant desk (auth gate + support RLS + the
-- assign/status/analytics RPCs all already accept role 'admin'), but the view
-- excluded them, so an admin operating the desk saw "Unknown user" for every
-- customer. Widen the view's authorization to consultants OR admins. Admins can
-- already read all profiles directly, so exposing the same safe projection to
-- them introduces no new data exposure.
--
-- Idempotent: safe to re-run.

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
  where (public.is_consultant() or public.is_admin())
    and exists (
      select 1
      from public.support_tickets st
      where st.user_id = p.id
    );

revoke all on public.support_ticket_users from public, anon;
grant select on public.support_ticket_users to authenticated;

comment on view public.support_ticket_users is
  'Consultant/admin-safe projection of profiles for users who have a support ticket. '
  'Authorization (consultant or admin + ticket) is embedded in WHERE; exposes only '
  'desk-rendered columns and never KYC document URLs or payment details.';
