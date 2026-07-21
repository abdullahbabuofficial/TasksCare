-- Real USD→BDT exchange-rate history.
--
-- The Admin → Currency page previously charted a hardcoded 7-point rate series
-- and hardcoded "24h change" / "last updated" figures. This migration adds a
-- real history table plus a trigger that records every change to the
-- `exchangeRate` platform setting, so the admin UI can show genuine data.

create table if not exists public.currency_rate_history (
  id         uuid primary key default gen_random_uuid(),
  rate       numeric(12, 4) not null check (rate > 0),
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists currency_rate_history_created_at_idx
  on public.currency_rate_history (created_at desc);

alter table public.currency_rate_history enable row level security;

-- Admins (and Super Admin, who is an admin) may read the history.
drop policy if exists currency_rate_history_admin_select on public.currency_rate_history;
create policy currency_rate_history_admin_select
  on public.currency_rate_history
  for select
  using (public.is_admin());

-- Writes happen only through the SECURITY DEFINER trigger below; no direct
-- client inserts/updates/deletes are granted.

-- Record a history row whenever the exchangeRate platform setting is written to
-- a new, valid numeric value. Fires AFTER the guard trigger has authorized the
-- write. Idempotent: skips no-op writes where the numeric rate is unchanged.
create or replace function public.record_currency_rate_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_rate numeric;
  v_old_rate numeric;
begin
  if coalesce(new.key, '') <> 'exchangeRate' then
    return new;
  end if;

  begin
    v_new_rate := nullif(trim(new.value), '')::numeric;
  exception when others then
    v_new_rate := null;
  end;

  if v_new_rate is null or v_new_rate <= 0 then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    begin
      v_old_rate := nullif(trim(old.value), '')::numeric;
    exception when others then
      v_old_rate := null;
    end;
    if v_old_rate is not null and v_old_rate = v_new_rate then
      return new; -- no change; don't record a duplicate point
    end if;
  end if;

  insert into public.currency_rate_history (rate, changed_by)
  values (v_new_rate, auth.uid());

  return new;
end;
$$;

drop trigger if exists record_currency_rate_history_insert on public.platform_settings;
create trigger record_currency_rate_history_insert
  after insert on public.platform_settings
  for each row
  when (new.key = 'exchangeRate')
  execute function public.record_currency_rate_history();

drop trigger if exists record_currency_rate_history_update on public.platform_settings;
create trigger record_currency_rate_history_update
  after update on public.platform_settings
  for each row
  when (new.key = 'exchangeRate')
  execute function public.record_currency_rate_history();

comment on table public.currency_rate_history is
  'Append-only USD→BDT rate history, populated by record_currency_rate_history() on exchangeRate platform_settings writes.';

-- Seed one row from the current exchangeRate value (if present) so the chart is
-- not empty before the next admin save.
insert into public.currency_rate_history (rate)
select trim(value)::numeric
from public.platform_settings
where key = 'exchangeRate'
  and trim(coalesce(value, '')) ~ '^[0-9]+(\.[0-9]+)?$'
  and trim(value)::numeric > 0
  and not exists (select 1 from public.currency_rate_history)
on conflict do nothing;
