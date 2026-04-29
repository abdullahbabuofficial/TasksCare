-- User/agent capability model and per-account restrictions.
-- Agents remain role='agent' for routing, but are treated as upgraded users.

alter table public.profiles
  add column if not exists withdrawals_disabled boolean not null default false,
  add column if not exists tasks_disabled boolean not null default false,
  add column if not exists access_restriction_note text,
  add column if not exists access_restricted_at timestamptz,
  add column if not exists access_restricted_by uuid references public.profiles(id);

insert into public.platform_settings (key, value)
values ('superAdminEmail', 'Test@admin.com')
on conflict (key) do nothing;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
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

comment on function public.is_super_admin() is
  'Returns true for the configured owner admin account. Used for highest-risk admin controls.';

create or replace function public.admin_update_user_access(
  p_user_id uuid,
  p_status text default null,
  p_withdrawals_disabled boolean default null,
  p_tasks_disabled boolean default null,
  p_note text default null,
  p_admin_id uuid default auth.uid()
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles%rowtype;
  v_actor_is_super boolean;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select coalesce(public.is_super_admin(), false) into v_actor_is_super;

  select * into v_target
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'User % not found', p_user_id;
  end if;

  if v_target.role = 'admin' and not v_actor_is_super then
    raise exception 'Super Admin access required';
  end if;

  if lower(v_target.email) = lower(coalesce((select value from public.platform_settings where key = 'superAdminEmail'), 'Test@admin.com')) then
    raise exception 'Super Admin cannot be restricted';
  end if;

  if p_status is not null and p_status not in ('active', 'suspended') then
    raise exception 'Invalid status: %', p_status;
  end if;

  update public.profiles
  set status = coalesce(p_status, status),
      withdrawals_disabled = coalesce(p_withdrawals_disabled, withdrawals_disabled),
      tasks_disabled = coalesce(p_tasks_disabled, tasks_disabled),
      access_restriction_note = p_note,
      access_restricted_at = case
        when p_status is not null or p_withdrawals_disabled is not null or p_tasks_disabled is not null then now()
        else access_restricted_at
      end,
      access_restricted_by = case
        when p_status is not null or p_withdrawals_disabled is not null or p_tasks_disabled is not null then p_admin_id
        else access_restricted_by
      end,
      updated_at = now()
  where id = p_user_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_admin_id,
    'user_access_update',
    'profiles',
    p_user_id,
    jsonb_build_object(
      'status', p_status,
      'withdrawals_disabled', p_withdrawals_disabled,
      'tasks_disabled', p_tasks_disabled,
      'note', p_note
    )
  );
end;
$$;

comment on function public.admin_update_user_access(uuid, text, boolean, boolean, text, uuid) is
  'Admin-only per-account access controls. Super Admin profiles are protected.';

create or replace function public.admin_set_user_role(target_user_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_email text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if not public.is_super_admin() then
    raise exception 'Super Admin access required';
  end if;

  if new_role not in ('user', 'agent', 'admin') then
    raise exception 'Invalid role: %', new_role;
  end if;

  select email into v_target_email
  from public.profiles
  where id = target_user_id;

  if not found then
    raise exception 'User % not found', target_user_id;
  end if;

  if lower(v_target_email) = lower(coalesce((select value from public.platform_settings where key = 'superAdminEmail'), 'Test@admin.com'))
     and new_role <> 'admin' then
    raise exception 'Super Admin cannot be demoted';
  end if;

  update public.profiles
  set role = new_role,
      updated_at = now()
  where id = target_user_id;
end;
$$;

comment on function public.admin_set_user_role(uuid, text) is
  'Super-Admin-only role change helper. Agents are upgraded users with extra capabilities.';

drop policy if exists "transactions_insert_withdrawal_allowed" on public.transactions;
create policy "transactions_insert_withdrawal_allowed"
  on public.transactions for insert
  with check (
    auth.uid() = user_id
    and (
      type <> 'withdrawal'
      or exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.status = 'active'
          and p.withdrawals_disabled = false
      )
    )
  );

drop policy if exists "submissions_insert_self" on public.task_submissions;
create policy "submissions_insert_self"
  on public.task_submissions for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.status = 'active'
        and p.tasks_disabled = false
    )
  );

drop policy if exists "tasks_insert_owner_agent_active" on public.tasks;
drop policy if exists "tasks_insert_owner" on public.tasks;
create policy "tasks_insert_owner_agent_active"
  on public.tasks for insert
  with check (
    auth.uid() = created_by
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('agent', 'admin')
        and p.status = 'active'
        and p.tasks_disabled = false
    )
  );
