-- TasksCare budget-escrow reconciliation.
--
-- Diagnosis: a previous out-of-band change added two BEFORE INSERT triggers via
-- the dashboard:
--   * trg_guard_task_budget_integrity  (BEFORE INSERT ON tasks)
--       — does `update profiles set wallet_usd = wallet_usd - budget` to lock
--         the campaign budget at creation time, plus inserts a transaction with
--         type='task_budget_reserved'. This is the escrow model.
--   * trg_guard_task_submission_integrity (BEFORE INSERT ON task_submissions)
--       — defence-in-depth submit checks (state, slots, no double-submit).
--
-- The first trigger does an UPDATE on profiles without setting the bypass
-- marker for `guard_profile_sensitive_updates`, so it has been failing for any
-- agent that isn't the super admin since it was deployed. No agent could
-- create a task on the live database.
--
-- This migration keeps the escrow model (it's better than the per-approval
-- debit approach) and reconciles the codebase around it:
--
--   1. The redundant trigger functions are rewritten to set the bypass marker
--      so the budget reservation actually works for normal agents.
--   2. create_task_atomic now passes through the budget-reservation trigger
--      cleanly (no duplicate debit). The function itself does NOT debit anymore
--      — the trigger does.
--   3. approve_submission and agent_approve_submission no longer debit the
--      agent. Budget is already reserved at task creation, so approving just
--      means handing the reserved funds to the worker (logically) and
--      decrementing the remaining slots.
--   4. archive_task now refunds the un-spent portion of the reserved budget
--      back to the agent (slots_available × reward_usd) before flipping the
--      status to 'expired'.
--   5. auto_expire_tasks does the same refund for past-due tasks.
--
-- Net wallet behaviour after these changes:
--   * Agent creates 2-slot $1 task → wallet -$2, status='available', slot=2
--   * Worker submits + agent approves once → worker +$1, agent unchanged, slot=1
--   * Worker submits + agent approves again → worker +$1, agent unchanged, slot=0
--   * Task auto-flips to 'expired' (no refund — every slot was consumed)
--   * archive_task on a half-filled task with slot=1 left → agent +$1, slot=0

-- ─── 1. Patch guard_task_budget_integrity to use the bypass marker ───────────

create or replace function public.guard_task_budget_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_status text;
  v_tasks_disabled boolean;
  v_balance numeric;
  v_budget numeric;
begin
  if new.reward_usd is null or new.reward_usd <= 0 then
    raise exception 'Task reward must be positive';
  end if;

  if new.total_slots is null or new.total_slots <= 0 then
    raise exception 'Total slots must be positive';
  end if;

  if new.slots_available is null or new.slots_available < 0 or new.slots_available > new.total_slots then
    raise exception 'Invalid available slots';
  end if;

  select role, status, tasks_disabled, wallet_usd
  into v_role, v_status, v_tasks_disabled, v_balance
  from public.profiles
  where id = new.created_by
  for update;

  if not found then
    raise exception 'Creator profile not found';
  end if;

  if v_role not in ('agent', 'admin', 'super_admin') then
    raise exception 'Only agents or admins can create tasks';
  end if;

  if v_status = 'suspended' then
    raise exception 'Task creator account is suspended';
  end if;

  if coalesce(v_tasks_disabled, false) then
    raise exception 'Task creation is disabled for this account';
  end if;

  if v_role = 'agent' then
    v_budget := new.reward_usd * new.total_slots;

    if coalesce(v_balance, 0) < v_budget then
      raise exception 'Insufficient agent balance to fund this task';
    end if;

    -- Trusted server-side debit; tell guard_profile_sensitive_updates to allow it.
    perform set_config('taskscare.bypass_profile_guard', 'on', true);

    update public.profiles
    set wallet_usd = wallet_usd - v_budget,
        updated_at = now()
    where id = new.created_by;

    insert into public.transactions (user_id, type, amount_usd, status, description, meta)
    values (
      new.created_by,
      'adjustment',
      v_budget,
      'completed',
      'Task campaign budget reserved',
      jsonb_build_object(
        'adjust_type', 'debit',
        'kind',        'task_budget_reserved',
        'task_title',  new.title,
        'reward_usd',  new.reward_usd,
        'total_slots', new.total_slots
      )
    );
  end if;

  return new;
end;
$$;

comment on function public.guard_task_budget_integrity() is
  'BEFORE INSERT trigger on tasks: validates inputs, role, and (for agents) atomically reserves the campaign budget from the agent wallet.';

-- ─── 2. Patch guard_task_submission_integrity (no profile update — kept defensive) ───

create or replace function public.guard_task_submission_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_status text;
  v_tasks_disabled boolean;
  v_task_status text;
  v_reward numeric;
  v_slots integer;
  v_existing_count integer;
  v_creator uuid;
begin
  if new.reward_usd is null or new.reward_usd <= 0 then
    raise exception 'Invalid reward amount';
  end if;

  select role, status, tasks_disabled
  into v_role, v_status, v_tasks_disabled
  from public.profiles
  where id = new.user_id;

  if not found then
    raise exception 'User profile not found';
  end if;

  if v_role <> 'user' then
    raise exception 'Only users can submit task proofs';
  end if;

  if v_status = 'suspended' then
    raise exception 'Your account is suspended';
  end if;

  if coalesce(v_tasks_disabled, false) then
    raise exception 'Task submissions are disabled for this account';
  end if;

  select status, reward_usd, slots_available, created_by
  into v_task_status, v_reward, v_slots, v_creator
  from public.tasks
  where id = new.task_id
  for update;

  if not found then
    raise exception 'Task not found';
  end if;

  if v_creator = new.user_id then
    raise exception 'Task creators cannot submit on their own task';
  end if;

  if v_task_status not in ('available', 'open') then
    raise exception 'Task is not available';
  end if;

  if coalesce(v_slots, 0) <= 0 then
    raise exception 'No slots available for this task';
  end if;

  -- Defence-in-depth: source reward from tasks regardless of what the client sent.
  if new.reward_usd <> v_reward then
    new.reward_usd := v_reward;
  end if;

  select count(*) into v_existing_count
  from public.task_submissions
  where task_id = new.task_id
    and user_id = new.user_id
    and status in ('pending', 'approved');

  if v_existing_count > 0 then
    raise exception 'You already submitted this task';
  end if;

  return new;
end;
$$;

comment on function public.guard_task_submission_integrity() is
  'BEFORE INSERT trigger on task_submissions. Validates role/state, blocks self-submission, prevents double-submission, and overwrites client-supplied reward_usd with the value from the parent task.';

-- ─── 3. approve_submission: stop debiting the agent (already reserved) ───────

create or replace function public.approve_submission(
  p_submission_id uuid,
  p_admin_id      uuid default auth.uid()
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub          record;
  v_task         record;
  v_l1_pct       numeric;
  v_l2_pct       numeric;
  v_l3_pct       numeric;
  v_referral_on  boolean;
  v_ref          record;
  v_commission   numeric;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Submission % not found', p_submission_id;
  end if;

  if v_sub.status <> 'pending' then
    raise exception 'Submission % is already %', p_submission_id, v_sub.status;
  end if;

  if v_sub.reward_usd is null or v_sub.reward_usd <= 0 then
    raise exception 'Submission has invalid reward amount';
  end if;

  select * into v_task
  from public.tasks
  where id = v_sub.task_id
  for update;

  if not found then
    raise exception 'Task % not found', v_sub.task_id;
  end if;

  if v_sub.user_id = v_task.created_by then
    raise exception 'Task creator cannot be the submitter';
  end if;

  if v_sub.reward_usd > v_task.reward_usd then
    raise exception 'Submission reward exceeds task reward';
  end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.task_submissions
  set status      = 'approved',
      reviewed_at = now()
  where id = p_submission_id;

  -- Worker credit (agent budget is already reserved by guard_task_budget_integrity).
  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  where id = v_sub.user_id;

  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
  values (
    v_sub.user_id,
    'earning',
    v_sub.reward_usd,
    'completed',
    'Task submission approved',
    jsonb_build_object(
      'submission_id', p_submission_id,
      'task_id',       v_sub.task_id,
      'agent_id',      v_task.created_by
    )
  );

  update public.tasks
  set slots_available = greatest(slots_available - 1, 0),
      status = case
        when slots_available - 1 <= 0 then 'expired'
        else status
      end
  where id = v_sub.task_id;

  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) into v_l1_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5)  into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2)  into v_l3_pct;
  v_referral_on := coalesce((select value::boolean from public.platform_settings where key = 'referral_enabled'), true);

  if v_referral_on then
    for v_ref in
      select r.referrer_id, r.level
      from public.referrals r
      where r.user_id = v_sub.user_id
        and r.level between 1 and 3
    loop
      v_commission := case v_ref.level
        when 1 then v_sub.reward_usd * (v_l1_pct / 100)
        when 2 then v_sub.reward_usd * (v_l2_pct / 100)
        when 3 then v_sub.reward_usd * (v_l3_pct / 100)
        else 0
      end;

      if v_commission > 0 then
        update public.profiles
        set wallet_usd = wallet_usd + v_commission,
            updated_at = now()
        where id = v_ref.referrer_id;

        insert into public.transactions (user_id, type, amount_usd, status, description, meta)
        values (
          v_ref.referrer_id,
          'commission',
          v_commission,
          'completed',
          format('L%s referral commission', v_ref.level),
          jsonb_build_object(
            'from_user_id',  v_sub.user_id,
            'submission_id', p_submission_id,
            'level',         v_ref.level,
            'rate_pct',      case v_ref.level when 1 then v_l1_pct when 2 then v_l2_pct else v_l3_pct end
          )
        );
      end if;
    end loop;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_admin_id,
    'approve_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id',    v_sub.user_id,
      'task_id',    v_sub.task_id,
      'agent_id',   v_task.created_by,
      'reward_usd', v_sub.reward_usd
    )
  );
end;
$$;

revoke all on function public.approve_submission(uuid, uuid) from public;
grant execute on function public.approve_submission(uuid, uuid) to authenticated;

-- ─── 4. agent_approve_submission: same change as approve_submission ──────────

create or replace function public.agent_approve_submission(
  p_submission_id uuid,
  p_agent_id      uuid default auth.uid()
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub          record;
  v_task         record;
  v_caller_role  text;
  v_caller_status text;
  v_caller_tasks_disabled boolean;
  v_l1_pct       numeric;
  v_l2_pct       numeric;
  v_l3_pct       numeric;
  v_referral_on  boolean;
  v_ref          record;
  v_commission   numeric;
begin
  if p_agent_id is null then
    raise exception 'Authentication required';
  end if;

  select role, status, tasks_disabled
  into v_caller_role, v_caller_status, v_caller_tasks_disabled
  from public.profiles
  where id = p_agent_id;

  if not found then
    raise exception 'Caller profile not found';
  end if;
  if v_caller_role <> 'agent' then
    raise exception 'Agent access required';
  end if;
  if v_caller_status <> 'active' then
    raise exception 'Account is not active';
  end if;
  if v_caller_tasks_disabled then
    raise exception 'Task management is disabled for this account';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Submission % not found', p_submission_id;
  end if;
  if v_sub.status <> 'pending' then
    raise exception 'Submission % is already %', p_submission_id, v_sub.status;
  end if;
  if v_sub.reward_usd is null or v_sub.reward_usd <= 0 then
    raise exception 'Submission has invalid reward amount';
  end if;

  select * into v_task
  from public.tasks
  where id = v_sub.task_id
  for update;

  if not found then
    raise exception 'Task % not found', v_sub.task_id;
  end if;

  if v_task.created_by <> p_agent_id then
    raise exception 'You can only review submissions on tasks you created';
  end if;

  if v_sub.user_id = v_task.created_by then
    raise exception 'Task creator cannot be the submitter';
  end if;

  if v_sub.reward_usd > v_task.reward_usd then
    raise exception 'Submission reward exceeds task reward';
  end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.task_submissions
  set status      = 'approved',
      reviewed_at = now()
  where id = p_submission_id;

  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  where id = v_sub.user_id;

  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
  values (
    v_sub.user_id,
    'earning',
    v_sub.reward_usd,
    'completed',
    'Task submission approved',
    jsonb_build_object(
      'submission_id', p_submission_id,
      'task_id',       v_sub.task_id,
      'agent_id',      p_agent_id
    )
  );

  update public.tasks
  set slots_available = greatest(slots_available - 1, 0),
      status = case
        when slots_available - 1 <= 0 then 'expired'
        else status
      end
  where id = v_sub.task_id;

  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) into v_l1_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5)  into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2)  into v_l3_pct;
  v_referral_on := coalesce((select value::boolean from public.platform_settings where key = 'referral_enabled'), true);

  if v_referral_on then
    for v_ref in
      select r.referrer_id, r.level
      from public.referrals r
      where r.user_id = v_sub.user_id
        and r.level between 1 and 3
    loop
      v_commission := case v_ref.level
        when 1 then v_sub.reward_usd * (v_l1_pct / 100)
        when 2 then v_sub.reward_usd * (v_l2_pct / 100)
        when 3 then v_sub.reward_usd * (v_l3_pct / 100)
        else 0
      end;

      if v_commission > 0 then
        update public.profiles
        set wallet_usd = wallet_usd + v_commission,
            updated_at = now()
        where id = v_ref.referrer_id;

        insert into public.transactions (user_id, type, amount_usd, status, description, meta)
        values (
          v_ref.referrer_id,
          'commission',
          v_commission,
          'completed',
          format('L%s referral commission', v_ref.level),
          jsonb_build_object(
            'from_user_id',  v_sub.user_id,
            'submission_id', p_submission_id,
            'level',         v_ref.level,
            'rate_pct',      case v_ref.level when 1 then v_l1_pct when 2 then v_l2_pct else v_l3_pct end
          )
        );
      end if;
    end loop;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_agent_id,
    'agent_approve_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id',    v_sub.user_id,
      'task_id',    v_sub.task_id,
      'reward_usd', v_sub.reward_usd
    )
  );
end;
$$;

revoke all on function public.agent_approve_submission(uuid, uuid) from public;
grant execute on function public.agent_approve_submission(uuid, uuid) to authenticated;

-- ─── 5. archive_task: refund unspent budget on close ─────────────────────────

create or replace function public.archive_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
  v_creator_role text;
  v_refund numeric;
begin
  select * into v_task
  from public.tasks
  where id = p_task_id
  for update;

  if not found then
    raise exception 'Task % not found', p_task_id;
  end if;

  if not public.is_admin() and v_task.created_by <> auth.uid() then
    raise exception 'Only the task creator or an admin can archive a task';
  end if;

  if v_task.status = 'expired' then
    -- Already closed; idempotent return without re-refunding.
    return;
  end if;

  select role into v_creator_role
  from public.profiles
  where id = v_task.created_by;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  -- Refund the unspent portion (remaining slots × reward) for agent campaigns.
  if v_creator_role = 'agent' and coalesce(v_task.slots_available, 0) > 0 then
    v_refund := v_task.slots_available * v_task.reward_usd;

    update public.profiles
    set wallet_usd = wallet_usd + v_refund,
        updated_at = now()
    where id = v_task.created_by;

    insert into public.transactions (user_id, type, amount_usd, status, description, meta)
    values (
      v_task.created_by,
      'adjustment',
      v_refund,
      'completed',
      'Task campaign budget refund (archive)',
      jsonb_build_object(
        'adjust_type',    'credit',
        'kind',           'task_budget_refund',
        'task_id',        v_task.id,
        'slots_refunded', v_task.slots_available
      )
    );
  end if;

  update public.tasks
  set slots_available = 0,
      status = 'expired'
  where id = p_task_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    'archive_task',
    'tasks',
    p_task_id,
    jsonb_build_object(
      'previous_status', v_task.status,
      'refunded_usd',    coalesce(v_refund, 0)
    )
  );
end;
$$;

revoke all on function public.archive_task(uuid) from public;
grant execute on function public.archive_task(uuid) to authenticated;

comment on function public.archive_task(uuid) is
  'Soft-closes a task by setting status=expired. Refunds the unspent portion of the reserved budget back to agent campaigns.';

-- ─── 6. auto_expire_tasks: refund unspent budgets on past-due tasks ──────────

create or replace function public.auto_expire_tasks()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_task record;
  v_creator_role text;
  v_refund numeric;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  for v_task in
    select id, created_by, reward_usd, slots_available
    from public.tasks
    where status = 'available'
      and expires_at is not null
      and expires_at < now()
    for update
  loop
    select role into v_creator_role
    from public.profiles
    where id = v_task.created_by;

    if v_creator_role = 'agent' and coalesce(v_task.slots_available, 0) > 0 then
      v_refund := v_task.slots_available * v_task.reward_usd;

      update public.profiles
      set wallet_usd = wallet_usd + v_refund,
          updated_at = now()
      where id = v_task.created_by;

      insert into public.transactions (user_id, type, amount_usd, status, description, meta)
      values (
        v_task.created_by,
        'adjustment',
        v_refund,
        'completed',
        'Task campaign budget refund (expired)',
        jsonb_build_object(
          'adjust_type',    'credit',
          'kind',           'task_budget_refund',
          'task_id',        v_task.id,
          'slots_refunded', v_task.slots_available
        )
      );
    end if;

    update public.tasks
    set status = 'expired',
        slots_available = 0
    where id = v_task.id;

    v_count := v_count + 1;
  end loop;

  insert into public.audit_log (actor_id, action, target_table, details)
  values (
    auth.uid(),
    'auto_expire_tasks',
    'tasks',
    jsonb_build_object('expired_count', v_count)
  );

  return v_count;
end;
$$;

revoke all on function public.auto_expire_tasks() from public;
grant execute on function public.auto_expire_tasks() to authenticated;

-- ─── 7. create_task_atomic: trust the trigger, drop redundant in-function checks ──
-- The function still validates inputs, but the budget reservation is now done
-- exclusively by guard_task_budget_integrity (so we don't double-debit).

create or replace function public.create_task_atomic(
  p_title         text,
  p_type          text,
  p_description   text,
  p_reward_usd    numeric,
  p_difficulty    text,
  p_total_slots   int,
  p_requirements  jsonb,
  p_expires_at    timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_task_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_reward_usd is null or p_reward_usd <= 0 then
    raise exception 'Reward must be positive';
  end if;
  if p_total_slots is null or p_total_slots <= 0 then
    raise exception 'Slots must be positive';
  end if;
  if p_total_slots > 10000 then
    raise exception 'Slots exceed maximum of 10000';
  end if;
  if length(coalesce(p_title, '')) = 0 then
    raise exception 'Title is required';
  end if;
  if p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'Invalid difficulty';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Expiry must be in the future';
  end if;

  -- Insert the task. guard_task_budget_integrity validates the creator
  -- profile (role/status/tasks_disabled) and atomically reserves the campaign
  -- budget for agent creators.
  insert into public.tasks (
    created_by, title, type, description, reward_usd, difficulty,
    slots_available, total_slots, requirements, expires_at, status
  )
  values (
    v_user_id, p_title, p_type, p_description, p_reward_usd, p_difficulty,
    p_total_slots, p_total_slots, coalesce(p_requirements, '[]'::jsonb), p_expires_at, 'available'
  )
  returning id into v_task_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_user_id,
    'create_task',
    'tasks',
    v_task_id,
    jsonb_build_object(
      'reward_usd',   p_reward_usd,
      'total_slots',  p_total_slots,
      'total_budget', p_reward_usd * p_total_slots
    )
  );

  return v_task_id;
end;
$$;

revoke all on function public.create_task_atomic(text, text, text, numeric, text, int, jsonb, timestamptz) from public;
grant execute on function public.create_task_atomic(text, text, text, numeric, text, int, jsonb, timestamptz) to authenticated;
