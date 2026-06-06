-- Phased-rollout compatibility for the consultant profile scoping (2026-06-06).
--
-- Migration 20260606130000 dropped the broad
-- "profiles_select_consultant_for_ticket_users" policy and introduced the
-- consultant-safe `support_ticket_users` view. That drop is only safe ONCE the
-- consultant-desk frontend has been redeployed to read customer profiles from
-- the view instead of from `profiles` directly.
--
-- Because the consultant-desk build had not yet been redeployed when 130000 was
-- applied to production, the live desk (which still queries `profiles`) lost
-- visibility into customer profiles. This migration re-creates the policy so the
-- currently-deployed desk keeps working. The `support_ticket_users` view remains
-- in place and is the path the new desk build uses.
--
-- >>> FOLLOW-UP REQUIRED <<<
-- After the consultant-desk is redeployed (it now reads `support_ticket_users`),
-- add a migration that drops this policy again to fully close the over-exposure:
--
--   drop policy if exists "profiles_select_consultant_for_ticket_users"
--     on public.profiles;
--
-- Idempotent: safe to re-run.

drop policy if exists "profiles_select_consultant_for_ticket_users"
  on public.profiles;

create policy "profiles_select_consultant_for_ticket_users"
  on public.profiles for select
  using (
    public.is_consultant()
    and exists (
      select 1
      from public.support_tickets st
      where st.user_id = profiles.id
    )
  );

comment on policy "profiles_select_consultant_for_ticket_users" on public.profiles is
  'TEMPORARY compatibility policy for the pre-view consultant-desk build. Drop once the desk reads support_ticket_users in production (see 20260606140000 header).';
