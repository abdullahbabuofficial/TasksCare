-- Admin overview stats and daily volume RPCs
-- Implements E1: real admin KPI aggregates and daily volume/growth charts.
--
-- New RPCs:
--   admin_overview_stats()           → single-row snapshot (admin only)
--   admin_daily_volume(days_back int) → per-day volume series (admin only)

-- ─── admin_overview_stats ─────────────────────────────────────────────────────

create or replace function public.admin_overview_stats()
returns table (
  total_users            bigint,
  total_agents           bigint,
  active_users_30d       bigint,
  kyc_pending            bigint,
  pending_deposits       bigint,
  pending_deposits_usd   numeric,
  pending_withdrawals    bigint,
  pending_withdrawals_usd numeric,
  system_balance_usd     numeric
)
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    (select count(*) from public.profiles where role = 'user')::bigint                   as total_users,
    (select count(*) from public.profiles where role = 'agent')::bigint                  as total_agents,
    (select count(distinct user_id)
       from public.transactions
       where type = 'earning'
         and status in ('approved', 'completed')
         and created_at >= now() - interval '30 days')::bigint                           as active_users_30d,
    (select count(*) from public.profiles where kyc_status = 'pending')::bigint          as kyc_pending,
    (select count(*) from public.transactions
       where type = 'deposit' and status = 'pending')::bigint                            as pending_deposits,
    coalesce((select sum(amount_usd) from public.transactions
       where type = 'deposit' and status = 'pending'), 0)::numeric                       as pending_deposits_usd,
    (select count(*) from public.transactions
       where type = 'withdrawal' and status = 'pending')::bigint                         as pending_withdrawals,
    coalesce((select sum(amount_usd) from public.transactions
       where type = 'withdrawal' and status = 'pending'), 0)::numeric                    as pending_withdrawals_usd,
    coalesce((select sum(wallet_usd) from public.profiles), 0)::numeric                  as system_balance_usd;
end;
$$;

comment on function public.admin_overview_stats() is
  'Returns a single-row snapshot of real platform KPIs. Admin only.';

-- ─── admin_daily_volume ───────────────────────────────────────────────────────

create or replace function public.admin_daily_volume(days_back int default 30)
returns table (
  stat_date          date,
  new_users          bigint,
  new_agents         bigint,
  deposit_volume_usd numeric,
  withdrawal_volume_usd numeric,
  earning_volume_usd numeric,
  task_submissions   bigint
)
language plpgsql
stable
security definer
set search_path = public
set row_security = off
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
    d.d                                                                                         as stat_date,
    coalesce((
      select count(*) from public.profiles p
      where p.role = 'user' and p.created_at::date = d.d
    ), 0)::bigint                                                                               as new_users,
    coalesce((
      select count(*) from public.profiles p
      where p.role = 'agent' and p.created_at::date = d.d
    ), 0)::bigint                                                                               as new_agents,
    coalesce((
      select sum(amount_usd) from public.transactions t
      where t.type = 'deposit'
        and t.status in ('approved', 'completed')
        and t.created_at::date = d.d
    ), 0)::numeric                                                                              as deposit_volume_usd,
    coalesce((
      select sum(amount_usd) from public.transactions t
      where t.type = 'withdrawal'
        and t.status in ('approved', 'completed')
        and t.created_at::date = d.d
    ), 0)::numeric                                                                              as withdrawal_volume_usd,
    coalesce((
      select sum(amount_usd) from public.transactions t
      where t.type = 'earning'
        and t.status in ('approved', 'completed')
        and t.created_at::date = d.d
    ), 0)::numeric                                                                              as earning_volume_usd,
    coalesce((
      select count(*) from public.task_submissions s
      where s.submitted_at::date = d.d
    ), 0)::bigint                                                                               as task_submissions
  from dates d
  order by d.d asc;
end;
$$;

comment on function public.admin_daily_volume(int) is
  'Returns per-day volume and growth data for the last N days. Admin only.';
