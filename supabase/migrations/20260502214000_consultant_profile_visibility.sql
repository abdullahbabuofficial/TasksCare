-- Allow consultants to read profile rows for users who have at least
-- one support ticket. Without this policy the existing
-- `profiles_select_own` keeps consultants blind to every customer's
-- profile, so the desk can only render "Unknown user".
--
-- The policy is intentionally narrow: it only exposes a profile row
-- when that user has actually engaged with support, not the entire
-- user base. Admins keep the broader `profiles_select_admin` policy.
--
-- Idempotent: safe to re-run.

drop policy if exists "profiles_select_consultant_for_ticket_users"
  on public.profiles;

create policy "profiles_select_consultant_for_ticket_users"
  on public.profiles for select
  using (
    exists (
      select 1
      from public.profiles cp
      where cp.id = auth.uid()
        and cp.role = 'consultant'
    )
    and exists (
      select 1
      from public.support_tickets st
      where st.user_id = profiles.id
    )
  );
