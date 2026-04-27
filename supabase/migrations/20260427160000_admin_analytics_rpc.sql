-- Admin analytics RPC helpers and audit log fetch
-- Extends: 20260427130000_admin_rls_policies.sql

-- ─── Daily platform stats (last N days) ──────────────────────────────────────

create or replace function public.admin_daily_stats(days_back int default 7)
returns table (
  stat_date date,
  new_users   bigint,
  new_agents  bigint,
  new_tasks   bigint,
  submissions bigint,
  revenue_usd numeric,
  withdrawals_usd numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  with dates as (
    select generate_series(
      (current_date - (days_back - 1) * interval '1 day')::date,
      current_date,
      interval '1 day'
    )::date as d
  )
  select
    dates.d as stat_date,
    coalesce((
      select count(*) from public.profiles p
      where p.role = 'user' and p.created_at::date = dates.d
    ), 0)::bigint as new_users,
    coalesce((
      select count(*) from public.profiles p
      where p.role = 'agent' and p.created_at::date = dates.d
    ), 0)::bigint as new_agents,
    coalesce((
      select count(*) from public.tasks t
      where t.created_at::date = dates.d
    ), 0)::bigint as new_tasks,
    coalesce((
      select count(*) from public.task_submissions s
      where s.submitted_at::date = dates.d
    ), 0)::bigint as submissions,
    coalesce((
      select sum(t.amount_usd)
      from public.transactions t
      where t.type = 'earning' and t.status in ('approved', 'completed')
        and t.created_at::date = dates.d
    ), 0)::numeric as revenue_usd,
    coalesce((
      select sum(t.amount_usd)
      from public.transactions t
      where t.type = 'withdrawal' and t.status in ('approved', 'completed')
        and t.created_at::date = dates.d
    ), 0)::numeric as withdrawals_usd
  from dates
  order by dates.d asc;
end;
$$;

comment on function public.admin_daily_stats(int) is
  'Returns per-day platform statistics (users, tasks, revenue) for the last N days. Admin only.';

-- ─── Audit log fetch (admin-facing system logs) ───────────────────────────────

create or replace function public.admin_audit_logs(limit_count int default 50)
returns table (
  id          uuid,
  actor_id    uuid,
  actor_name  text,
  actor_role  text,
  action      text,
  target_table text,
  target_id   uuid,
  details     jsonb,
  created_at  timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    al.id,
    al.actor_id,
    coalesce(p.full_name, 'System') as actor_name,
    coalesce(p.role, 'system')       as actor_role,
    al.action,
    al.target_table,
    al.target_id,
    al.details,
    al.created_at
  from public.audit_log al
  left join public.profiles p on p.id = al.actor_id
  order by al.created_at desc
  limit limit_count;
end;
$$;

comment on function public.admin_audit_logs(int) is
  'Returns the most recent N audit log entries joined with actor profiles. Admin only.';

-- ─── User streak helper ───────────────────────────────────────────────────────

create or replace function public.user_current_streak(target_user uuid default auth.uid())
returns int
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  streak int := 0;
  check_date date := current_date;
  has_activity bool;
begin
  if auth.uid() is null then
    return 0;
  end if;
  -- Only allowed to check own streak unless admin
  if auth.uid() <> target_user and not public.is_admin() then
    raise exception 'Not authorized';
  end if;

  loop
    select exists(
      select 1 from public.transactions t
      where t.user_id = target_user
        and t.type = 'earning'
        and t.status in ('approved', 'completed')
        and t.created_at::date = check_date
    ) into has_activity;

    exit when not has_activity;
    streak := streak + 1;
    check_date := check_date - interval '1 day';
  end loop;

  return streak;
end;
$$;

comment on function public.user_current_streak(uuid) is
  'Returns the number of consecutive days ending today on which the user had an approved earning. Defaults to the calling user.';
