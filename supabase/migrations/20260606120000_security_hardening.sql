-- Security & correctness hardening pass (2026-06-06)
--
-- Addresses audit findings:
--   1. platform_settings was world-readable by any authenticated user, leaking
--      superAdminEmail / rolePermissions to normal users.
--   2. Money minimums (withdrawal / deposit / task reward) were enforced only in
--      the browser; calling the RPCs / inserting directly bypassed them.
--   3. Profile platform_settings was saved via a non-atomic client read-merge-write,
--      which can lose keys on concurrent saves (two tabs / devices).
--
-- All changes are additive and idempotent. They do NOT alter existing money-flow
-- semantics; they only add server-side guards and one new self-scoped RPC.

-- ---------------------------------------------------------------------------
-- 1. Restrict platform_settings reads for ordinary authenticated users.
--    Admins keep full read access through the existing "platform_settings_admin"
--    (FOR ALL using is_admin()) policy, which is OR-combined with this one, so
--    the admin Role Access / Settings pages keep working. Normal users can still
--    read referral rates, currency, fees, etc., but no longer the protected keys.
-- ---------------------------------------------------------------------------
drop policy if exists "platform_settings_select_auth" on public.platform_settings;
create policy "platform_settings_select_auth"
  on public.platform_settings for select
  to authenticated
  using (key not in ('superAdminEmail', 'rolePermissions'));

-- ---------------------------------------------------------------------------
-- 2a. Seed a task reward minimum (withdrawal/deposit minimums already seeded in
--     20260428000000_production_completion.sql). Safe no-op if already present.
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value)
values ('min_task_reward_usd', '0.10')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 2b. Enforce withdrawal / deposit minimums server-side on transaction insert.
--     Only user-initiated deposit/withdrawal rows are checked. Service-role
--     (migrations, server jobs) and admins may override for manual corrections.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_transaction_minimums()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min numeric;
begin
  -- Trusted server paths and admin corrections bypass the minimum.
  if coalesce(auth.role(), '') = 'service_role' or coalesce(public.is_admin(), false) then
    return new;
  end if;

  if new.type = 'withdrawal' then
    v_min := coalesce((select value::numeric from public.platform_settings where key = 'min_withdrawal_usd'), 5);
    if coalesce(new.amount_usd, 0) < v_min then
      raise exception 'Minimum withdrawal is %', v_min using errcode = '23514';
    end if;
  elsif new.type = 'deposit' then
    v_min := coalesce((select value::numeric from public.platform_settings where key = 'min_deposit_usd'), 10);
    if coalesce(new.amount_usd, 0) < v_min then
      raise exception 'Minimum deposit is %', v_min using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_transaction_minimums on public.transactions;
create trigger enforce_transaction_minimums
  before insert on public.transactions
  for each row
  execute function public.enforce_transaction_minimums();

comment on function public.enforce_transaction_minimums() is
  'Enforces platform_settings withdrawal/deposit minimums on user-initiated transaction inserts. Service-role and admins are exempt.';

-- ---------------------------------------------------------------------------
-- 2c. Enforce task reward minimum server-side on task insert.
--     Service-role and admins are exempt; agents are subject to the minimum.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_task_reward_minimum()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min numeric;
begin
  if coalesce(auth.role(), '') = 'service_role' or coalesce(public.is_admin(), false) then
    return new;
  end if;

  v_min := coalesce((select value::numeric from public.platform_settings where key = 'min_task_reward_usd'), 0.10);
  if coalesce(new.reward_usd, 0) < v_min then
    raise exception 'Minimum task reward is %', v_min using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_task_reward_minimum on public.tasks;
create trigger enforce_task_reward_minimum
  before insert on public.tasks
  for each row
  execute function public.enforce_task_reward_minimum();

comment on function public.enforce_task_reward_minimum() is
  'Enforces platform_settings.min_task_reward_usd on task inserts. Service-role and admins are exempt.';

-- ---------------------------------------------------------------------------
-- 3. Atomic, self-scoped profile settings merge RPC.
--    Replaces the browser read-merge-write of profiles.platform_settings.
--    Keys whose value is JSON null are removed; all other keys are merged.
--    Only the caller's own row is touched and only the platform_settings column,
--    so the existing guard_profile_sensitive_updates trigger passes unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.update_my_profile_settings(p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_null_keys text[];
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'Invalid settings payload';
  end if;

  -- Keys explicitly set to JSON null are deleted from the stored object.
  select coalesce(array_agg(key), array[]::text[])
    into v_null_keys
  from jsonb_each(p_settings)
  where value = 'null'::jsonb;

  update public.profiles
     set platform_settings =
           (coalesce(platform_settings, '{}'::jsonb) || p_settings) - v_null_keys,
         updated_at = now()
   where id = v_uid;
end;
$$;

revoke all on function public.update_my_profile_settings(jsonb) from public;
grant execute on function public.update_my_profile_settings(jsonb) to authenticated;

comment on function public.update_my_profile_settings(jsonb) is
  'Atomically merges the caller''s profile platform_settings JSONB (JSON null values delete keys). Replaces the client read-merge-write to avoid lost updates.';
