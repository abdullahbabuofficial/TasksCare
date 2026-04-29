-- Security-definer helpers for user-visible referral and leaderboard pages.

create or replace function public.referral_network(root_referrer uuid)
returns table (
  id uuid,
  user_id uuid,
  user_name text,
  referrer_id uuid,
  level int,
  joined_date date,
  earnings_from_user numeric,
  commissions_earned numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if auth.uid() <> root_referrer and not public.is_admin() then
    raise exception 'Not authorized to view this referral network';
  end if;

  return query
  with recursive tree as (
    select
      r.id,
      r.user_id,
      r.referrer_id,
      r.level,
      r.joined_at,
      1 as depth
    from public.referrals r
    where r.referrer_id = root_referrer

    union all

    select
      child.id,
      child.user_id,
      child.referrer_id,
      child.level,
      child.joined_at,
      tree.depth + 1
    from public.referrals child
    join tree on child.referrer_id = tree.user_id
    where tree.depth < 3
  ),
  earnings as (
    select
      t.user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as earnings_from_user
    from public.transactions t
    where t.type = 'earning'
      and t.status in ('approved', 'completed')
    group by t.user_id
  )
  select
    tree.id,
    tree.user_id,
    coalesce(p.full_name, 'User') as user_name,
    tree.referrer_id,
    tree.level,
    tree.joined_at::date as joined_date,
    coalesce(earnings.earnings_from_user, 0) as earnings_from_user,
    case tree.level
      when 1 then coalesce(earnings.earnings_from_user, 0) * 0.20
      when 2 then coalesce(earnings.earnings_from_user, 0) * 0.05
      when 3 then coalesce(earnings.earnings_from_user, 0) * 0.02
      else 0
    end::numeric as commissions_earned
  from tree
  left join public.profiles p on p.id = tree.user_id
  left join earnings on earnings.user_id = tree.user_id
  order by tree.level asc, tree.joined_at desc;
end;
$$;

comment on function public.referral_network(uuid) is
  'Returns a caller-authorized three-level referral tree with derived earnings/commission stats.';

create or replace function public.public_leaderboard(limit_count int default 10)
returns table (
  category text,
  rank int,
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  level int,
  joined_date timestamptz,
  total_earnings numeric,
  total_referrals bigint,
  completed_tasks bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return query
  with user_stats as (
    select
      p.id as user_id,
      p.full_name,
      p.email,
      p.avatar_url,
      p.level,
      p.created_at as joined_date,
      coalesce((
        select sum(t.amount_usd)
        from public.transactions t
        where t.user_id = p.id
          and t.type in ('earning', 'commission')
          and t.status in ('approved', 'completed')
      ), 0)::numeric as total_earnings,
      coalesce((
        select count(*)
        from public.referrals r
        where r.referrer_id = p.id
      ), 0)::bigint as total_referrals,
      coalesce((
        select count(*)
        from public.task_submissions s
        where s.user_id = p.id
          and s.status = 'approved'
      ), 0)::bigint as completed_tasks
    from public.profiles p
    where p.role = 'user'
      and p.status = 'active'
  ),
  earners as (
    select 'earners'::text as category, row_number() over (order by us.total_earnings desc, us.joined_date asc)::int as rank, us.*
    from user_stats us
    order by us.total_earnings desc, us.joined_date asc
    limit limit_count
  ),
  referrers as (
    select 'referrers'::text as category, row_number() over (order by us.total_referrals desc, us.total_earnings desc)::int as rank, us.*
    from user_stats us
    order by us.total_referrals desc, us.total_earnings desc
    limit limit_count
  ),
  completers as (
    select 'completers'::text as category, row_number() over (order by us.completed_tasks desc, us.total_earnings desc)::int as rank, us.*
    from user_stats us
    order by us.completed_tasks desc, us.total_earnings desc
    limit limit_count
  )
  select * from earners
  union all
  select * from referrers
  union all
  select * from completers;
end;
$$;

comment on function public.public_leaderboard(int) is
  'Returns caller-safe leaderboard slices for earners, referrers, and completers.';
