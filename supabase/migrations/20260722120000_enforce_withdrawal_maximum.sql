-- Enforce the admin-configured maximum withdrawal server-side.
--
-- The Admin → Settings panel exposes a "Maximum Withdrawal" control, but until
-- now nothing consumed it (it was saved to an orphan key). This extends the
-- existing enforce_transaction_minimums() trigger to also reject user-initiated
-- withdrawals above `platform_settings.max_withdrawal_usd` when that key is set
-- to a positive value. Minimums are unchanged. Service-role and admins remain
-- exempt for manual corrections.

create or replace function public.enforce_transaction_minimums()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min numeric;
  v_max numeric;
begin
  -- Trusted server paths and admin corrections bypass the limits.
  if coalesce(auth.role(), '') = 'service_role' or coalesce(public.is_admin(), false) then
    return new;
  end if;

  if new.type = 'withdrawal' then
    v_min := coalesce((select value::numeric from public.platform_settings where key = 'min_withdrawal_usd'), 5);
    if coalesce(new.amount_usd, 0) < v_min then
      raise exception 'Minimum withdrawal is %', v_min using errcode = '23514';
    end if;
    -- Only enforce a maximum when a positive value is configured.
    v_max := (select value::numeric from public.platform_settings where key = 'max_withdrawal_usd');
    if v_max is not null and v_max > 0 and coalesce(new.amount_usd, 0) > v_max then
      raise exception 'Maximum withdrawal is %', v_max using errcode = '23514';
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

comment on function public.enforce_transaction_minimums() is
  'Enforces platform_settings withdrawal/deposit minimums and the optional max_withdrawal_usd maximum on user-initiated transaction inserts. Service-role and admins are exempt.';
