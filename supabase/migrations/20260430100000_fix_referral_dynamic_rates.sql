-- Fix referral_network RPC to read commission rates from platform_settings dynamically
-- Add admin SELECT policy on referrals table
-- Add self-referral prevention constraint

-- ── 1. Self-referral prevention ──────────────────────────────────────────────
-- (PG-compatible: ADD CONSTRAINT IF NOT EXISTS is not available on all versions.)
do $$
begin
  if not exists (
    select 1 from pg_constraint c
    join pg_class t on c.conrelid = t.oid
    join pg_namespace n on t.relnamespace = n.oid
    where n.nspname = 'public'
      and t.relname = 'referrals'
      and c.conname = 'referrals_no_self_referral'
  ) then
    alter table public.referrals
      add constraint referrals_no_self_referral check (user_id <> referrer_id);
  end if;
end $$;

-- ── 2. Admin can read the full referrals table ────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'referrals'
      and policyname = 'referrals_select_admin'
  ) then
    execute $q$
      create policy "referrals_select_admin"
        on public.referrals for select
        using (public.is_admin())
    $q$;
  end if;
end $$;

-- ── 3. referral_network RPC: read rates from platform_settings ────────────────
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
declare
  v_l1 numeric;
  v_l2 numeric;
  v_l3 numeric;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if auth.uid() <> root_referrer and not public.is_admin() then
    raise exception 'Not authorized to view this referral network';
  end if;

  -- Read dynamic rates with sane defaults
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) / 100 into v_l1;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5)  / 100 into v_l2;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2)  / 100 into v_l3;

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
    (coalesce(earnings.earnings_from_user, 0) *
      case tree.level
        when 1 then v_l1
        when 2 then v_l2
        when 3 then v_l3
        else 0
      end
    )::numeric as commissions_earned
  from tree
  left join public.profiles p on p.id = tree.user_id
  left join earnings on earnings.user_id = tree.user_id
  order by tree.level asc, tree.joined_at desc;
end;
$$;

comment on function public.referral_network(uuid) is
  'Returns a caller-authorized three-level referral tree with commission rates read from platform_settings.';
