-- Referral system repair:
-- - Backfill materialized referral-chain rows from profiles.referred_by.
-- - Prevent duplicate payout relationships.
-- - Keep future registration attribution in sync through a trusted RPC.
-- - Make referral settings changes validated and audit logged.
-- - Return actual paid commissions, not current-rate estimates, from referral views.

create or replace function public.sync_referral_chain_for_user(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text := coalesce(auth.role(), '');
  v_rows integer := 0;
begin
  if p_user_id is null then
    raise exception 'User id is required';
  end if;

  if v_actor_role <> 'service_role' and not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  delete from public.referrals
  where user_id = p_user_id;

  with profile_chain as (
    select
      p.id as user_id,
      p.created_at as joined_at,
      p.referred_by as l1_id,
      l1.referred_by as l2_id,
      l2.referred_by as l3_id
    from public.profiles p
    left join public.profiles l1 on l1.id = p.referred_by
    left join public.profiles l2 on l2.id = l1.referred_by
    where p.id = p_user_id
  ),
  raw_edges as (
    select user_id, l1_id as referrer_id, 1 as level, joined_at from profile_chain where l1_id is not null
    union all
    select user_id, l2_id as referrer_id, 2 as level, joined_at from profile_chain where l2_id is not null
    union all
    select user_id, l3_id as referrer_id, 3 as level, joined_at from profile_chain where l3_id is not null
  ),
  valid_edges as (
    select distinct on (referrer_id)
      user_id,
      referrer_id,
      level,
      coalesce(joined_at, now()) as joined_at
    from raw_edges
    where referrer_id is not null
      and user_id <> referrer_id
    order by referrer_id, level
  )
  insert into public.referrals (user_id, referrer_id, level, joined_at)
  select user_id, referrer_id, level, joined_at
  from valid_edges
  order by level
  on conflict do nothing;

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

comment on function public.sync_referral_chain_for_user(uuid) is
  'Rebuilds materialized L1-L3 referral rows for one user from profiles.referred_by without creating wallet credits.';

revoke all on function public.sync_referral_chain_for_user(uuid) from public;
grant execute on function public.sync_referral_chain_for_user(uuid) to authenticated;
grant execute on function public.sync_referral_chain_for_user(uuid) to service_role;

with profile_edges as (
  select
    p.id as user_id,
    p.created_at as joined_at,
    p.referred_by as l1_id,
    l1.referred_by as l2_id,
    l2.referred_by as l3_id
  from public.profiles p
  left join public.profiles l1 on l1.id = p.referred_by
  left join public.profiles l2 on l2.id = l1.referred_by
  where p.referred_by is not null
),
raw_edges as (
  select user_id, l1_id as referrer_id, 1 as level, joined_at from profile_edges where l1_id is not null
  union all
  select user_id, l2_id as referrer_id, 2 as level, joined_at from profile_edges where l2_id is not null
  union all
  select user_id, l3_id as referrer_id, 3 as level, joined_at from profile_edges where l3_id is not null
),
valid_edges as (
  select distinct on (user_id, referrer_id)
    user_id,
    referrer_id,
    level,
    coalesce(joined_at, now()) as joined_at
  from raw_edges
  where referrer_id is not null
    and user_id <> referrer_id
  order by user_id, referrer_id, level
)
insert into public.referrals (user_id, referrer_id, level, joined_at)
select user_id, referrer_id, level, joined_at
from valid_edges e
where not exists (
  select 1
  from public.referrals r
  where r.user_id = e.user_id
    and r.referrer_id = e.referrer_id
    and r.level = e.level
)
order by user_id, level
on conflict do nothing;

create unique index if not exists referrals_unique_user_level
  on public.referrals (user_id, level);

create unique index if not exists referrals_unique_user_referrer
  on public.referrals (user_id, referrer_id);

create index if not exists idx_referrals_user_level
  on public.referrals (user_id, level);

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
  with earnings as (
    select
      t.user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as earnings_from_user
    from public.transactions t
    where t.type = 'earning'
      and t.status in ('approved', 'completed')
    group by t.user_id
  ),
  paid_commissions as (
    select
      t.user_id as referrer_id,
      (t.meta->>'from_user_id')::uuid as referred_user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as commissions_paid
    from public.transactions t
    where t.type = 'commission'
      and t.status in ('approved', 'completed')
      and t.meta ? 'from_user_id'
      and (t.meta->>'from_user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    group by t.user_id, (t.meta->>'from_user_id')::uuid
  )
  select
    r.id,
    r.user_id,
    coalesce(p.full_name, 'User') as user_name,
    r.referrer_id,
    r.level,
    r.joined_at::date as joined_date,
    coalesce(e.earnings_from_user, 0) as earnings_from_user,
    coalesce(pc.commissions_paid, 0) as commissions_earned
  from public.referrals r
  left join public.profiles p on p.id = r.user_id
  left join earnings e on e.user_id = r.user_id
  left join paid_commissions pc
    on pc.referrer_id = r.referrer_id
   and pc.referred_user_id = r.user_id
  where r.referrer_id = root_referrer
  order by r.level asc, r.joined_at desc;
end;
$$;

comment on function public.referral_network(uuid) is
  'Returns the caller-authorized materialized referral rows for a root referrer with actual paid commission totals.';

revoke all on function public.referral_network(uuid) from public;
grant execute on function public.referral_network(uuid) to authenticated;

create or replace function public.guard_referral_platform_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := coalesce(new.key, old.key);
  v_marker text := current_setting('taskscare.referral_settings_rpc', true);
  v_jwt_role text := coalesce(auth.role(), '');
  v_session_role text := session_user;
begin
  if v_key is null or v_key !~ '^referral_' then
    return coalesce(new, old);
  end if;

  if v_marker = 'on'
     or v_jwt_role = 'service_role'
     or v_session_role in ('postgres', 'supabase_admin') then
    return coalesce(new, old);
  end if;

  raise exception 'Use the referral settings admin workflow';
end;
$$;

drop trigger if exists guard_referral_platform_settings_insert on public.platform_settings;
create trigger guard_referral_platform_settings_insert
  before insert on public.platform_settings
  for each row
  execute function public.guard_referral_platform_settings();

drop trigger if exists guard_referral_platform_settings_update on public.platform_settings;
create trigger guard_referral_platform_settings_update
  before update on public.platform_settings
  for each row
  execute function public.guard_referral_platform_settings();

drop trigger if exists guard_referral_platform_settings_delete on public.platform_settings;
create trigger guard_referral_platform_settings_delete
  before delete on public.platform_settings
  for each row
  execute function public.guard_referral_platform_settings();

comment on function public.guard_referral_platform_settings() is
  'Blocks browser clients from changing referral platform settings without the audited admin RPC.';

create or replace function public.admin_update_referral_settings(
  p_level1_pct numeric,
  p_level2_pct numeric,
  p_level3_pct numeric,
  p_referral_enabled boolean default true,
  p_level2_enabled boolean default true,
  p_level3_enabled boolean default true,
  p_fraud_detection boolean default true
)
returns table (
  level1_pct numeric,
  level2_pct numeric,
  level3_pct numeric,
  referral_enabled boolean,
  level2_enabled boolean,
  level3_enabled boolean,
  fraud_detection boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_level1_pct is null or p_level2_pct is null or p_level3_pct is null then
    raise exception 'Referral percentages are required';
  end if;

  if p_level1_pct < 0 or p_level1_pct > 100
     or p_level2_pct < 0 or p_level2_pct > 100
     or p_level3_pct < 0 or p_level3_pct > 100 then
    raise exception 'Referral percentages must be between 0 and 100';
  end if;

  perform set_config('taskscare.referral_settings_rpc', 'on', true);

  insert into public.platform_settings (key, value)
  values
    ('referral_level1_pct', trim(to_char(p_level1_pct, 'FM999999990.####'))),
    ('referral_level2_pct', trim(to_char(p_level2_pct, 'FM999999990.####'))),
    ('referral_level3_pct', trim(to_char(p_level3_pct, 'FM999999990.####'))),
    ('referral_enabled', p_referral_enabled::text),
    ('referral_level2_enabled', p_level2_enabled::text),
    ('referral_level3_enabled', p_level3_enabled::text),
    ('referral_fraud_detection', p_fraud_detection::text)
  on conflict (key) do update
    set value = excluded.value,
        updated_at = now();

  insert into public.audit_log (actor_id, action, target_table, details)
  values (
    v_actor,
    'admin_update_referral_settings',
    'platform_settings',
    jsonb_build_object(
      'level1_pct', p_level1_pct,
      'level2_pct', p_level2_pct,
      'level3_pct', p_level3_pct,
      'referral_enabled', p_referral_enabled,
      'level2_enabled', p_level2_enabled,
      'level3_enabled', p_level3_enabled,
      'fraud_detection', p_fraud_detection
    )
  );

  return query
  select
    p_level1_pct,
    p_level2_pct,
    p_level3_pct,
    p_referral_enabled,
    p_level2_enabled,
    p_level3_enabled,
    p_fraud_detection;
end;
$$;

revoke all on function public.admin_update_referral_settings(numeric, numeric, numeric, boolean, boolean, boolean, boolean) from public;
grant execute on function public.admin_update_referral_settings(numeric, numeric, numeric, boolean, boolean, boolean, boolean) to authenticated;

create or replace function public.admin_referral_overview()
returns table (
  total_referrals bigint,
  active_referrers bigint,
  total_commission_usd numeric,
  level1_count bigint,
  level2_count bigint,
  level3_count bigint,
  profiles_with_referred_by bigint,
  missing_materialized_rows bigint,
  duplicate_relationship_groups bigint,
  orphan_referral_rows bigint,
  top_referrers jsonb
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
  with profile_edges as (
    select
      p.id as user_id,
      p.referred_by as l1_id,
      l1.referred_by as l2_id,
      l2.referred_by as l3_id
    from public.profiles p
    left join public.profiles l1 on l1.id = p.referred_by
    left join public.profiles l2 on l2.id = l1.referred_by
    where p.referred_by is not null
  ),
  expected_edges as (
    select user_id, l1_id as referrer_id, 1 as level from profile_edges where l1_id is not null
    union all
    select user_id, l2_id as referrer_id, 2 as level from profile_edges where l2_id is not null
    union all
    select user_id, l3_id as referrer_id, 3 as level from profile_edges where l3_id is not null
  ),
  missing_edges as (
    select e.*
    from expected_edges e
    where e.user_id <> e.referrer_id
      and not exists (
        select 1
        from public.referrals r
        where r.user_id = e.user_id
          and r.referrer_id = e.referrer_id
          and r.level = e.level
      )
  ),
  duplicate_groups as (
    select user_id, referrer_id, level
    from public.referrals
    group by user_id, referrer_id, level
    having count(*) > 1
  ),
  orphan_rows as (
    select r.id
    from public.referrals r
    left join public.profiles u on u.id = r.user_id
    left join public.profiles ref on ref.id = r.referrer_id
    where u.id is null or ref.id is null
  ),
  commission_totals as (
    select
      user_id as referrer_id,
      coalesce(sum(amount_usd), 0)::numeric as commission_usd
    from public.transactions
    where type = 'commission'
      and status in ('approved', 'completed')
    group by user_id
  ),
  top_rows as (
    select
      r.referrer_id,
      coalesce(p.full_name, 'User') as name,
      coalesce(p.email, '') as email,
      count(distinct r.user_id)::bigint as referrals,
      coalesce(ct.commission_usd, 0)::numeric as commission_usd
    from public.referrals r
    left join public.profiles p on p.id = r.referrer_id
    left join commission_totals ct on ct.referrer_id = r.referrer_id
    where r.level = 1
    group by r.referrer_id, p.full_name, p.email, ct.commission_usd
    order by referrals desc, commission_usd desc, name asc
    limit 10
  )
  select
    (select count(*) from public.referrals)::bigint,
    (select count(distinct referrer_id) from public.referrals)::bigint,
    coalesce((select sum(amount_usd) from public.transactions where type = 'commission' and status in ('approved', 'completed')), 0)::numeric,
    (select count(*) from public.referrals where level = 1)::bigint,
    (select count(*) from public.referrals where level = 2)::bigint,
    (select count(*) from public.referrals where level = 3)::bigint,
    (select count(*) from public.profiles where referred_by is not null)::bigint,
    (select count(*) from missing_edges)::bigint,
    (select count(*) from duplicate_groups)::bigint,
    (select count(*) from orphan_rows)::bigint,
    coalesce(
      (select jsonb_agg(
        jsonb_build_object(
          'referrer_id', referrer_id,
          'name', name,
          'email', email,
          'referrals', referrals,
          'commission_usd', commission_usd
        )
        order by referrals desc, commission_usd desc, name asc
      ) from top_rows),
      '[]'::jsonb
    );
end;
$$;

revoke all on function public.admin_referral_overview() from public;
grant execute on function public.admin_referral_overview() to authenticated;

create or replace function public.admin_referral_directory(
  p_search text default null,
  p_limit integer default 100
)
returns table (
  referral_id uuid,
  user_id uuid,
  user_name text,
  user_email text,
  referrer_id uuid,
  referrer_name text,
  referrer_email text,
  level int,
  joined_date date,
  earnings_from_user numeric,
  commissions_paid numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 250);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  with earnings as (
    select
      t.user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as earnings_from_user
    from public.transactions t
    where t.type = 'earning'
      and t.status in ('approved', 'completed')
    group by t.user_id
  ),
  paid_commissions as (
    select
      t.user_id as referrer_id,
      (t.meta->>'from_user_id')::uuid as referred_user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as commissions_paid
    from public.transactions t
    where t.type = 'commission'
      and t.status in ('approved', 'completed')
      and t.meta ? 'from_user_id'
      and (t.meta->>'from_user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{12}$'
    group by t.user_id, (t.meta->>'from_user_id')::uuid
  )
  select
    r.id,
    r.user_id,
    coalesce(u.full_name, 'User') as user_name,
    coalesce(u.email, '') as user_email,
    r.referrer_id,
    coalesce(ref.full_name, 'User') as referrer_name,
    coalesce(ref.email, '') as referrer_email,
    r.level,
    r.joined_at::date as joined_date,
    coalesce(e.earnings_from_user, 0) as earnings_from_user,
    coalesce(pc.commissions_paid, 0) as commissions_paid
  from public.referrals r
  left join public.profiles u on u.id = r.user_id
  left join public.profiles ref on ref.id = r.referrer_id
  left join earnings e on e.user_id = r.user_id
  left join paid_commissions pc
    on pc.referrer_id = r.referrer_id
   and pc.referred_user_id = r.user_id
  where v_search is null
     or coalesce(u.full_name, '') ilike '%' || v_search || '%'
     or coalesce(u.email, '') ilike '%' || v_search || '%'
     or coalesce(ref.full_name, '') ilike '%' || v_search || '%'
     or coalesce(ref.email, '') ilike '%' || v_search || '%'
  order by r.joined_at desc, r.level asc
  limit v_limit;
end;
$$;

revoke all on function public.admin_referral_directory(text, integer) from public;
grant execute on function public.admin_referral_directory(text, integer) to authenticated;

update public.blog_posts
set content = replace(content, 'taskscare.app/ref/ABC123', 'taskscare.com/ref/ABC123'),
    updated_at = now()
where content like '%taskscare.app/ref/ABC123%';
