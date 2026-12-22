-- P0 financial integrity fixes for TasksCare
-- Applies atomic wallet, submission, deposit, and withdrawal operations.

create or replace function approve_submission(p_submission_id uuid)
returns void
language plpgsql
as $$
declare
  v_user uuid;
  v_reward numeric;
  v_status text;
begin
  select user_id, reward_usd, status into v_user, v_reward, v_status
  from task_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Submission not found';
  end if;

  if v_status <> 'pending' then
    raise exception 'Submission already processed';
  end if;

  if v_reward is null or v_reward <= 0 then
    raise exception 'Invalid reward amount';
  end if;

  update task_submissions
  set status = 'approved', reviewed_at = now()
  where id = p_submission_id;

  insert into transactions (user_id, type, amount_usd, status, description, meta)
  values (
    v_user,
    'earning',
    v_reward,
    'completed',
    'Task reward',
    jsonb_build_object('submission_id', p_submission_id)
  );

  update profiles
  set wallet_usd = wallet_usd + v_reward
  where id = v_user;
end;
$$;

create or replace function approve_deposit_atomic(p_tx uuid)
returns void
language plpgsql
as $$
declare
  v_user uuid;
  v_amount numeric;
  v_status text;
begin
  select user_id, amount_usd, status into v_user, v_amount, v_status
  from transactions
  where id = p_tx and type = 'deposit'
  for update;

  if not found then
    raise exception 'Deposit not found';
  end if;

  if v_status <> 'pending' then
    raise exception 'Deposit already processed';
  end if;

  if v_amount is null or v_amount <= 0 then
    raise exception 'Invalid deposit amount';
  end if;

  update transactions
  set status = 'approved', reviewed_at = now()
  where id = p_tx;

  update profiles
  set wallet_usd = wallet_usd + v_amount
  where id = v_user;
end;
$$;

create or replace function increment_wallet_usd(p_user_id uuid, p_amount numeric)
returns void
language plpgsql
as $$
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  update profiles
  set wallet_usd = wallet_usd + p_amount
  where id = p_user_id;

  if not found then
    raise exception 'User not found';
  end if;
end;
$$;

create or replace function request_withdrawal_atomic(
  p_user uuid,
  p_amount numeric,
  p_method text default null,
  p_account_number text default null,
  p_account_name text default null,
  p_note text default null
)
returns uuid
language plpgsql
as $$
declare
  v_balance numeric;
  v_tx uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  select wallet_usd into v_balance
  from profiles
  where id = p_user
  for update;

  if not found then
    raise exception 'User not found';
  end if;

  if v_balance < p_amount then
    raise exception 'Insufficient balance';
  end if;

  update profiles
  set wallet_usd = wallet_usd - p_amount
  where id = p_user;

  insert into transactions (user_id, type, amount_usd, status, description, meta)
  values (
    p_user,
    'withdrawal',
    p_amount,
    'pending',
    coalesce('Withdrawal via ' || nullif(p_method, '') || ' to ' || nullif(p_account_number, ''), 'Withdrawal request'),
    jsonb_build_object(
      'method', p_method,
      'account_number', p_account_number,
      'account_name', p_account_name,
      'note', p_note
    )
  )
  returning id into v_tx;

  return v_tx;
end;
$$;

create or replace function reject_withdrawal_atomic(p_tx uuid, p_reason text)
returns void
language plpgsql
as $$
declare
  v_user uuid;
  v_amount numeric;
  v_status text;
begin
  select user_id, amount_usd, status into v_user, v_amount, v_status
  from transactions
  where id = p_tx and type = 'withdrawal'
  for update;

  if not found then
    raise exception 'Withdrawal not found';
  end if;

  if v_status <> 'pending' then
    raise exception 'Withdrawal already processed';
  end if;

  update transactions
  set status = 'rejected', rejection_reason = p_reason, reviewed_at = now()
  where id = p_tx;

  update profiles
  set wallet_usd = wallet_usd + v_amount
  where id = v_user;
end;
$$;

create or replace function approve_withdrawal_atomic(p_tx uuid)
returns void
language plpgsql
as $$
declare
  v_status text;
begin
  select status into v_status
  from transactions
  where id = p_tx and type = 'withdrawal'
  for update;

  if not found then
    raise exception 'Withdrawal not found';
  end if;

  if v_status <> 'pending' then
    raise exception 'Withdrawal already processed';
  end if;

  update transactions
  set status = 'approved', reviewed_at = now()
  where id = p_tx;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_wallet_usd_non_negative'
  ) then
    alter table profiles
      add constraint profiles_wallet_usd_non_negative check (wallet_usd >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'transactions_amount_usd_positive'
  ) then
    alter table transactions
      add constraint transactions_amount_usd_positive check (amount_usd > 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'task_submissions_reward_usd_positive'
  ) then
    alter table task_submissions
      add constraint task_submissions_reward_usd_positive check (reward_usd > 0);
  end if;
end $$;
