-- Fix "infinite recursion detected in policy for relation profiles".
-- The consultant SELECT policy subqueried `profiles` from within `profiles`
-- RLS evaluation. Use SECURITY DEFINER like `is_admin()`.

create or replace function public.is_consultant()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'consultant'
  );
$$;

revoke all on function public.is_consultant() from public;
grant execute on function public.is_consultant() to authenticated;

comment on function public.is_consultant() is
  'True if caller has role consultant; avoids recursive profiles RLS.';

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
