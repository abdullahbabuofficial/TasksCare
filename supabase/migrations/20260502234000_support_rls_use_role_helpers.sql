-- Support ticket/message policies used `(select role from profiles where id = auth.uid())`.
-- That re-enters `profiles` RLS while evaluating `profiles_select_consultant_*`
-- (which checks support_tickets), causing infinite recursion.
-- Use `is_consultant()` / `is_admin()` (ROW SECURITY OFF in helper body) instead.

drop policy if exists "Consultants can view assigned and unassigned tickets."
  on public.support_tickets;
create policy "Consultants can view assigned and unassigned tickets."
  on public.support_tickets for select
  using (
    auth.role() = 'authenticated'
    and public.is_consultant()
    and (assignee_id = auth.uid() or assignee_id is null)
  );

drop policy if exists "Consultants can update assigned and unassigned tickets."
  on public.support_tickets;
create policy "Consultants can update assigned and unassigned tickets."
  on public.support_tickets for update
  using (
    auth.role() = 'authenticated'
    and public.is_consultant()
    and (assignee_id = auth.uid() or assignee_id is null)
  )
  with check (
    auth.role() = 'authenticated'
    and public.is_consultant()
  );

drop policy if exists "Consultants can insert messages on visible tickets."
  on public.support_messages;
create policy "Consultants can insert messages on visible tickets."
  on public.support_messages for insert
  with check (
    auth.role() = 'authenticated'
    and public.is_consultant()
    and (
      ticket_id in (
        select id
        from public.support_tickets
        where assignee_id = auth.uid() or assignee_id is null
      )
    )
    and author_id = auth.uid()
    and author_role = 'consultant'
  );

drop policy if exists "Consultants can view all messages on visible tickets."
  on public.support_messages;
create policy "Consultants can view all messages on visible tickets."
  on public.support_messages for select
  using (
    auth.role() = 'authenticated'
    and public.is_consultant()
    and (
      ticket_id in (
        select id
        from public.support_tickets
        where assignee_id = auth.uid() or assignee_id is null
      )
    )
  );

drop policy if exists "Admins can manage support tickets."
  on public.support_tickets;
create policy "Admins can manage support tickets."
  on public.support_tickets for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can manage support messages."
  on public.support_messages;
create policy "Admins can manage support messages."
  on public.support_messages for all
  using (public.is_admin())
  with check (public.is_admin());

-- Same recursion class as is_admin / is_consultant when called under RLS.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.platform_settings s on s.key = 'superAdminEmail'
    where p.id = auth.uid()
      and p.role = 'admin'
      and lower(p.email) = lower(coalesce(s.value, 'Test@admin.com'))
  );
$$;
