-- Fix public_leaderboard ambiguity reported by Supabase DB lint.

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
