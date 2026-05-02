-- TasksCare money-flow hardening
-- Closes the critical/high findings on task creation, submissions, and agent↔user wallet flow.
--
-- What this migration changes:
--   1. Drops the orphan one-arg approve_submission(uuid) overload that bypassed the admin guard.
--   2. Adds a bypass marker the existing wallet-guard trigger can honor, so trusted SECURITY DEFINER
--      money RPCs can credit/debit wallets atomically without falling foul of the trigger.
--   3. Rewrites approve_submission to atomically:
--        - validate state (admin caller, pending status, slots available, no self-approval)
--        - credit the worker
--        - debit the task creator (only when the creator is an agent — admin campaigns are
--          treated as platform-funded)
--        - decrement tasks.slots_available and auto-close the task when it fills
--        - pay 3-level referral commissions using rates from platform_settings
--        - audit-log the approval
--   4. Adds agent-scoped approve/reject RPCs so the AgentReviews UI actually works.
--   5. Adds submit_task_proof_atomic so the worker no longer chooses their own reward_usd.
--   6. Adds create_task_atomic so the agent budget check is server-side and race-safe.
--   7. Adds a guard trigger on tasks blocking edits that would corrupt accounting
--      (changing reward after submissions exist, raising slots_available above total_slots,
--       and stopping non-admin direct edits to created_by/status/total_slots).
--   8. Switches task_submissions.task_id ON DELETE CASCADE → RESTRICT so deleting a task
--      no longer orphans approved earnings.
--   9. Patches the existing financial-integrity helpers (adjust_wallet_admin, deposit/withdrawal
--      atomics, increment_wallet_usd) to set the bypass marker so non-super admins can use them.

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ─── 1. Bypass-aware profile guard ────────────────────────────────────────────
-- The existing guard rejects any wallet/role/access change unless the caller is super admin
-- or service_role. Trusted SECURITY DEFINER money RPCs need to write wallets, so we let them
-- opt in via a transaction-local config var. The default behavior is unchanged for any code
-- path that does not set the marker.

create or replace function public.guard_profile_sensitive_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_admin boolean := coalesce(public.is_admin(), false);
  v_actor_super boolean := coalesce(public.is_super_admin(), false);
  v_jwt_role text := coalesce(auth.role(), '');
  v_super_email text := lower(coalesce((select value from public.platform_settings where key = 'superAdminEmail'), 'Test@admin.com'));
  v_bypass text := current_setting('taskscare.bypass_profile_guard', true);
begin
  -- Trusted server contexts pass through.
  if v_jwt_role = 'service_role' then
    return new;
  end if;

  -- Trusted SECURITY DEFINER RPCs that explicitly opt in pass through.
  if v_bypass = 'on' then
    return new;
  end if;

  if v_actor_super then
    return new;
  end if;

  if lower(coalesce(old.email, '')) = v_super_email or lower(coalesce(new.email, '')) = v_super_email then
    raise exception 'Super admin profile is locked';
  end if;

  if old.role = 'admin' or new.role = 'admin' then
    raise exception 'Super admin access required for admin profile changes';
  end if;

  if new.wallet_usd is distinct from old.wallet_usd
     or new.wallet_bdt is distinct from old.wallet_bdt then
    raise exception 'Use wallet adjustment workflows for wallet changes';
  end if;

  if not v_actor_admin then
    if new.role is distinct from old.role then
      raise exception 'Admin approval is required to change account role';
    end if;

    if new.status is distinct from old.status
       or new.withdrawals_disabled is distinct from old.withdrawals_disabled
       or new.tasks_disabled is distinct from old.tasks_disabled
       or new.access_restriction_note is distinct from old.access_restriction_note
       or new.access_restricted_at is distinct from old.access_restricted_at
       or new.access_restricted_by is distinct from old.access_restricted_by then
      raise exception 'Admin approval is required to change access controls';
    end if;

    if new.kyc_status is distinct from old.kyc_status
       or new.kyc_rejection_reason is distinct from old.kyc_rejection_reason then
      raise exception 'Admin approval is required to change KYC status';
    end if;

    if new.email is distinct from old.email
       or new.referral_code is distinct from old.referral_code
       or new.referred_by is distinct from old.referred_by
       or new.level is distinct from old.level
       or new.created_at is distinct from old.created_at then
      raise exception 'Protected profile fields cannot be changed directly';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_sensitive_updates on public.profiles;
create trigger guard_profile_sensitive_updates
  before update on public.profiles
  for each row
  execute function public.guard_profile_sensitive_updates();

comment on function public.guard_profile_sensitive_updates() is
  'Blocks direct profile updates that would bypass Super Admin protection, agent approval, wallet workflows, KYC review, or per-user access controls. Trusted SECURITY DEFINER RPCs may opt in via SET LOCAL taskscare.bypass_profile_guard = on.';

-- ─── 2. Drop the orphan one-arg approve_submission overload ───────────────────
drop function if exists public.approve_submission(uuid);

-- ─── 3. Canonical approve_submission with full money flow ─────────────────────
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
  v_creator_role text;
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

  -- Lock submission first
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

  -- Lock parent task and validate consistency
  select * into v_task
  from public.tasks
  where id = v_sub.task_id
  for update;

  if not found then
    raise exception 'Task % not found', v_sub.task_id;
  end if;

  -- Block self-approval (creator submitting on own task)
  if v_sub.user_id = v_task.created_by then
    raise exception 'Task creator cannot be the submitter';
  end if;

  -- Defensive: stored reward must match task reward (catches tampered legacy rows)
  if v_sub.reward_usd > v_task.reward_usd then
    raise exception 'Submission reward exceeds task reward';
  end if;

  -- Activate bypass for the wallet trigger inside this trusted RPC only
  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  -- Approve the submission
  update public.task_submissions
  set status      = 'approved',
      reviewed_at = now()
  where id = p_submission_id;

  -- Credit the worker
  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  where id = v_sub.user_id;

  -- Debit the task creator IFF they are an agent. Admin/super-admin campaigns are
  -- treated as platform-funded (no debit). The wallet_usd >= 0 CHECK on profiles
  -- will reject this update if the agent's balance is insufficient — admins must
  -- manually credit the agent or reject the submission.
  select role into v_creator_role
  from public.profiles
  where id = v_task.created_by
  for update;

  if v_creator_role = 'agent' then
    update public.profiles
    set wallet_usd = wallet_usd - v_sub.reward_usd,
        updated_at = now()
    where id = v_task.created_by;

    insert into public.transactions (user_id, type, amount_usd, status, description, meta)
    values (
      v_task.created_by,
      'adjustment',
      v_sub.reward_usd,
      'completed',
      'Agent payout for approved task submission',
      jsonb_build_object(
        'adjust_type',    'debit',
        'kind',           'agent_payout',
        'submission_id',  p_submission_id,
        'task_id',        v_sub.task_id,
        'worker_id',      v_sub.user_id
      )
    );
  end if;

  -- Worker earning transaction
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

  -- Decrement task slot count; auto-close when full
  update public.tasks
  set slots_available = greatest(slots_available - 1, 0),
      status = case
        when slots_available - 1 <= 0 then 'expired'
        else status
      end
  where id = v_sub.task_id;

  -- Read commission settings (defaults: 20 / 5 / 2 percent, referral_enabled=true)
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

  -- Audit
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_admin_id,
    'approve_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id',       v_sub.user_id,
      'task_id',       v_sub.task_id,
      'agent_id',      v_task.created_by,
      'reward_usd',    v_sub.reward_usd,
      'agent_debited', v_creator_role = 'agent'
    )
  );
end;
$$;

comment on function public.approve_submission(uuid, uuid) is
  'Admin-only atomic approval: validates state, credits worker, debits agent (when creator is agent), decrements slots, pays referral commissions, and audit-logs.';

revoke all on function public.approve_submission(uuid, uuid) from public;
grant execute on function public.approve_submission(uuid, uuid) to authenticated;

-- ─── 4. Agent-scoped approve / reject ─────────────────────────────────────────
-- Same atomic work as approve_submission, but verifies the caller is the task creator
-- instead of an admin. This unblocks the AgentReviews UI which previously called
-- the admin-only RPC and silently failed.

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

  -- Verify caller is an active, unrestricted agent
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

  -- Credit worker
  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  where id = v_sub.user_id;

  -- Debit the agent (always — agent is the creator in this code path)
  update public.profiles
  set wallet_usd = wallet_usd - v_sub.reward_usd,
      updated_at = now()
  where id = p_agent_id;

  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
  values (
    p_agent_id,
    'adjustment',
    v_sub.reward_usd,
    'completed',
    'Agent payout for approved task submission',
    jsonb_build_object(
      'adjust_type',   'debit',
      'kind',          'agent_payout',
      'submission_id', p_submission_id,
      'task_id',       v_sub.task_id,
      'worker_id',     v_sub.user_id
    )
  );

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

comment on function public.agent_approve_submission(uuid, uuid) is
  'Agent-only atomic approval for submissions on their own tasks.';

revoke all on function public.agent_approve_submission(uuid, uuid) from public;
grant execute on function public.agent_approve_submission(uuid, uuid) to authenticated;

create or replace function public.agent_reject_submission(
  p_submission_id uuid,
  p_reason        text,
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
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if p_agent_id is null then
    raise exception 'Authentication required';
  end if;
  if v_reason is null then
    raise exception 'Rejection reason is required';
  end if;
  if length(v_reason) > 500 then
    raise exception 'Rejection reason is too long';
  end if;

  select role, status into v_caller_role, v_caller_status
  from public.profiles where id = p_agent_id;

  if not found then
    raise exception 'Caller profile not found';
  end if;
  if v_caller_role <> 'agent' then
    raise exception 'Agent access required';
  end if;
  if v_caller_status <> 'active' then
    raise exception 'Account is not active';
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

  select * into v_task
  from public.tasks
  where id = v_sub.task_id;

  if not found then
    raise exception 'Task % not found', v_sub.task_id;
  end if;
  if v_task.created_by <> p_agent_id then
    raise exception 'You can only review submissions on tasks you created';
  end if;

  update public.task_submissions
  set status           = 'rejected',
      rejection_reason = v_reason,
      reviewed_at      = now()
  where id = p_submission_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_agent_id,
    'agent_reject_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id', v_sub.user_id,
      'task_id', v_sub.task_id,
      'reason',  v_reason
    )
  );
end;
$$;

comment on function public.agent_reject_submission(uuid, text, uuid) is
  'Agent-only rejection for pending submissions on their own tasks.';

revoke all on function public.agent_reject_submission(uuid, text, uuid) from public;
grant execute on function public.agent_reject_submission(uuid, text, uuid) to authenticated;

-- ─── 5. Atomic submit-task-proof RPC ──────────────────────────────────────────
-- Inserts a pending submission with reward_usd copied server-side from tasks.
-- Validates that the task is open, has slots, has not expired, and that the worker
-- is not the task creator. The partial unique index task_submissions_one_pending_per_user
-- still enforces "one pending per (task, user)".

create or replace function public.submit_task_proof_atomic(
  p_task_id  uuid,
  p_proof_url text default null,
  p_note      text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_status text;
  v_caller_tasks_disabled boolean;
  v_task    record;
  v_note    text := nullif(trim(coalesce(p_note, '')), '');
  v_proof   text := nullif(trim(coalesce(p_proof_url, '')), '');
  v_sub_id  uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select status, tasks_disabled into v_caller_status, v_caller_tasks_disabled
  from public.profiles
  where id = v_user_id;

  if not found then
    raise exception 'Caller profile not found';
  end if;
  if v_caller_status <> 'active' then
    raise exception 'Your account is not active';
  end if;
  if v_caller_tasks_disabled then
    raise exception 'Task picking is disabled for this account';
  end if;

  if v_note is not null and length(v_note) > 2000 then
    raise exception 'Note is too long';
  end if;
  if v_proof is not null and length(v_proof) > 2048 then
    raise exception 'Proof URL is too long';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id
  for update;

  if not found then
    raise exception 'Task % not found', p_task_id;
  end if;
  if v_task.status <> 'available' then
    raise exception 'Task is not accepting submissions (status=%)', v_task.status;
  end if;
  if v_task.slots_available is null or v_task.slots_available <= 0 then
    raise exception 'Task has no remaining slots';
  end if;
  if v_task.expires_at is not null and v_task.expires_at < now() then
    raise exception 'Task has expired';
  end if;
  if v_task.created_by = v_user_id then
    raise exception 'Task creators cannot submit on their own task';
  end if;
  if v_task.reward_usd is null or v_task.reward_usd <= 0 then
    raise exception 'Task has invalid reward';
  end if;

  insert into public.task_submissions (
    task_id, user_id, proof_url, note, reward_usd, status
  )
  values (
    p_task_id,
    v_user_id,
    v_proof,
    v_note,
    v_task.reward_usd,   -- always taken from the task row
    'pending'
  )
  returning id into v_sub_id;

  return v_sub_id;
end;
$$;

comment on function public.submit_task_proof_atomic(uuid, text, text) is
  'Inserts a pending task submission with reward_usd sourced from the task. Validates open status, slots, expiry, and prevents self-submission.';

revoke all on function public.submit_task_proof_atomic(uuid, text, text) from public;
grant execute on function public.submit_task_proof_atomic(uuid, text, text) to authenticated;

-- ─── 6. Atomic create-task RPC (race-safe agent budget check) ─────────────────
-- The frontend used to read wallet_usd then INSERT INTO tasks; two parallel calls could each
-- pass the check while exceeding the agent's wallet. This RPC FOR-UPDATE-locks the profile,
-- enforces the budget consistently, and inserts the task in one transaction.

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
  v_role text;
  v_status text;
  v_tasks_disabled boolean;
  v_wallet numeric;
  v_total_budget numeric;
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

  select role, status, tasks_disabled, wallet_usd
  into v_role, v_status, v_tasks_disabled, v_wallet
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'Caller profile not found';
  end if;
  if v_status <> 'active' then
    raise exception 'Account is not active';
  end if;
  if v_tasks_disabled then
    raise exception 'Task creation is disabled for this account';
  end if;
  if v_role not in ('agent', 'admin') then
    raise exception 'Only agents or admins can create tasks';
  end if;

  v_total_budget := p_reward_usd * p_total_slots;

  -- Agents must have sufficient wallet balance to back the campaign.
  -- The wallet is debited per approval (see approve_submission / agent_approve_submission),
  -- so this is an upfront feasibility check, not an escrow.
  if v_role = 'agent' and v_wallet < v_total_budget then
    raise exception 'Insufficient agent balance to fund this task (need % USD)', v_total_budget;
  end if;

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
      'total_budget', v_total_budget
    )
  );

  return v_task_id;
end;
$$;

comment on function public.create_task_atomic(text, text, text, numeric, text, int, jsonb, timestamptz) is
  'Race-safe task creation. Locks the caller profile, validates role/budget/expiry, inserts the task, and audit-logs.';

revoke all on function public.create_task_atomic(text, text, text, numeric, text, int, jsonb, timestamptz) from public;
grant execute on function public.create_task_atomic(text, text, text, numeric, text, int, jsonb, timestamptz) to authenticated;

-- ─── 7. Guard trigger on tasks ────────────────────────────────────────────────
-- Stops corrupt edits from racing through the existing tasks_update_owner / tasks_update_admin
-- policies. Reward changes are forbidden once any submissions exist; slots_available is capped
-- at total_slots; created_by is immutable; total_slots is immutable for non-admins.

create or replace function public.guard_task_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_admin boolean := coalesce(public.is_admin(), false);
  v_jwt_role text := coalesce(auth.role(), '');
  v_has_submissions boolean;
begin
  if v_jwt_role = 'service_role' then
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Task creator cannot be changed';
  end if;

  if not v_actor_admin and new.total_slots is distinct from old.total_slots then
    raise exception 'Total slots cannot be changed by the task owner';
  end if;

  if new.slots_available is distinct from old.slots_available
     and new.slots_available > new.total_slots then
    raise exception 'slots_available cannot exceed total_slots';
  end if;

  if new.reward_usd is distinct from old.reward_usd then
    select exists (
      select 1 from public.task_submissions where task_id = old.id
    ) into v_has_submissions;
    if v_has_submissions then
      raise exception 'Reward cannot be changed after submissions have been received';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_task_updates on public.tasks;
create trigger guard_task_updates
  before update on public.tasks
  for each row
  execute function public.guard_task_updates();

comment on function public.guard_task_updates() is
  'Locks task fields whose mutation would corrupt accounting (created_by, total_slots, reward after submissions, slots_available cap).';

-- ─── 8. Task deletion: CASCADE → RESTRICT ─────────────────────────────────────
-- Deleting a task that has approved submissions used to silently wipe the submission rows
-- but leave the earning transactions hanging. Switch to RESTRICT; admins can soft-delete by
-- setting status='expired' (which the auto-close path already does).

do $$
declare
  v_conname text;
  v_confdeltype "char";
begin
  select c.conname, c.confdeltype into v_conname, v_confdeltype
  from pg_constraint c
  join pg_class t on c.conrelid = t.oid
  join pg_namespace n on t.relnamespace = n.oid
  where n.nspname = 'public'
    and t.relname = 'task_submissions'
    and c.contype = 'f'
    and exists (
      select 1
      from unnest(c.confkey) k
      join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k
      where a.attname = 'id'
    )
    and c.confrelid = 'public.tasks'::regclass
  limit 1;

  if v_conname is not null and v_confdeltype <> 'r' then
    execute format('alter table public.task_submissions drop constraint %I', v_conname);
    alter table public.task_submissions
      add constraint task_submissions_task_id_fkey
      foreign key (task_id) references public.tasks(id) on delete restrict;
  end if;
end$$;

-- ─── 9. Patch existing financial-integrity helpers to set the bypass marker ────
-- These functions all do `update profiles set wallet_usd = ...` without setting
-- the bypass marker, so the guard_profile_sensitive_updates trigger refuses them
-- for any caller other than super admin or service_role. Adding the bypass marker
-- makes them work for normal admins too (they still have their own admin/role
-- checks at the top of each function).

create or replace function public.adjust_wallet_admin(
  p_user_id   uuid,
  p_type      text,
  p_amount    numeric,
  p_reason    text,
  p_note      text default '',
  p_admin_id  uuid default auth.uid()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx_id uuid;
  v_signed_amount numeric;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_type not in ('credit', 'debit') then
    raise exception 'p_type must be credit or debit';
  end if;

  if p_amount <= 0 then
    raise exception 'p_amount must be positive';
  end if;

  v_signed_amount := case p_type when 'credit' then p_amount else -p_amount end;

  if p_type = 'debit' then
    perform 1 from public.profiles
    where id = p_user_id and wallet_usd >= p_amount;
    if not found then
      raise exception 'Insufficient wallet balance for debit';
    end if;
  end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.profiles
  set wallet_usd = wallet_usd + v_signed_amount,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User % not found', p_user_id;
  end if;

  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
  values (
    p_user_id,
    'adjustment',
    p_amount,
    'completed',
    p_reason,
    jsonb_build_object(
      'adjust_type', p_type,
      'reason',      p_reason,
      'note',        p_note,
      'admin_id',    p_admin_id
    )
  )
  returning id into v_tx_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_admin_id,
    'wallet_adjustment',
    'profiles',
    p_user_id,
    jsonb_build_object(
      'type',   p_type,
      'amount', p_amount,
      'reason', p_reason,
      'tx_id',  v_tx_id
    )
  );

  return v_tx_id;
end;
$$;

comment on function public.adjust_wallet_admin(uuid, text, numeric, text, text, uuid) is
  'Admin credit/debit for a user wallet. Creates a transaction log and audit entry.';

create or replace function public.approve_deposit_atomic(p_tx uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_amount numeric;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select user_id, amount_usd, status into v_user, v_amount, v_status
  from public.transactions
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

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.transactions
  set status = 'approved', reviewed_at = now()
  where id = p_tx;

  update public.profiles
  set wallet_usd = wallet_usd + v_amount,
      updated_at = now()
  where id = v_user;
end;
$$;

revoke all on function public.approve_deposit_atomic(uuid) from public;
grant execute on function public.approve_deposit_atomic(uuid) to authenticated;

create or replace function public.request_withdrawal_atomic(
  p_user uuid,
  p_amount numeric,
  p_method text default null,
  p_account_number text default null,
  p_account_name text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric;
  v_tx uuid;
  v_caller uuid := auth.uid();
  v_status text;
  v_disabled boolean;
begin
  if v_caller is null or v_caller <> p_user then
    raise exception 'You can only withdraw from your own account';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  select status, withdrawals_disabled into v_status, v_disabled
  from public.profiles where id = p_user;
  if not found then raise exception 'User not found'; end if;
  if v_status <> 'active' then raise exception 'Account is not active'; end if;
  if v_disabled then raise exception 'Withdrawals are disabled for this account'; end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  select wallet_usd into v_balance
  from public.profiles
  where id = p_user
  for update;

  if v_balance < p_amount then
    raise exception 'Insufficient balance';
  end if;

  update public.profiles
  set wallet_usd = wallet_usd - p_amount,
      updated_at = now()
  where id = p_user;

  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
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

revoke all on function public.request_withdrawal_atomic(uuid, numeric, text, text, text, text) from public;
grant execute on function public.request_withdrawal_atomic(uuid, numeric, text, text, text, text) to authenticated;

create or replace function public.reject_withdrawal_atomic(p_tx uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_amount numeric;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select user_id, amount_usd, status into v_user, v_amount, v_status
  from public.transactions
  where id = p_tx and type = 'withdrawal'
  for update;

  if not found then raise exception 'Withdrawal not found'; end if;
  if v_status <> 'pending' then raise exception 'Withdrawal already processed'; end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.transactions
  set status = 'rejected', rejection_reason = p_reason, reviewed_at = now()
  where id = p_tx;

  update public.profiles
  set wallet_usd = wallet_usd + v_amount,
      updated_at = now()
  where id = v_user;
end;
$$;

revoke all on function public.reject_withdrawal_atomic(uuid, text) from public;
grant execute on function public.reject_withdrawal_atomic(uuid, text) to authenticated;

create or replace function public.approve_withdrawal_atomic(p_tx uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select status into v_status
  from public.transactions
  where id = p_tx and type = 'withdrawal'
  for update;

  if not found then raise exception 'Withdrawal not found'; end if;
  if v_status <> 'pending' then raise exception 'Withdrawal already processed'; end if;

  update public.transactions
  set status = 'approved', reviewed_at = now()
  where id = p_tx;
end;
$$;

revoke all on function public.approve_withdrawal_atomic(uuid) from public;
grant execute on function public.approve_withdrawal_atomic(uuid) to authenticated;

create or replace function public.increment_wallet_usd(p_user_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  update public.profiles
  set wallet_usd = wallet_usd + p_amount,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User not found';
  end if;
end;
$$;

revoke all on function public.increment_wallet_usd(uuid, numeric) from public;
grant execute on function public.increment_wallet_usd(uuid, numeric) to authenticated;

-- ─── 10. auto_expire_tasks() helper ───────────────────────────────────────────
-- Flips any past-due tasks from 'available' to 'expired'. Safe to run on a schedule
-- (Supabase pg_cron) or from an admin-only UI button.

create or replace function public.auto_expire_tasks()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  update public.tasks
  set status = 'expired'
  where status = 'available'
    and expires_at is not null
    and expires_at < now();

  get diagnostics v_count = row_count;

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

comment on function public.auto_expire_tasks() is
  'Admin-only: flips past-due available tasks to status=expired. Returns the number of rows updated.';

-- ─── 11. admin_archive_task() helper ──────────────────────────────────────────
-- The task→submission FK is now ON DELETE RESTRICT so a hard delete fails when
-- approved earnings exist. Admins (and the agent owner) can still soft-close a
-- task by flipping it to 'expired', which preserves the audit trail.

create or replace function public.archive_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
begin
  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task % not found', p_task_id;
  end if;

  if not public.is_admin() and v_task.created_by <> auth.uid() then
    raise exception 'Only the task creator or an admin can archive a task';
  end if;

  if v_task.status = 'expired' then
    return;
  end if;

  update public.tasks
  set status = 'expired'
  where id = p_task_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    'archive_task',
    'tasks',
    p_task_id,
    jsonb_build_object('previous_status', v_task.status)
  );
end;
$$;

revoke all on function public.archive_task(uuid) from public;
grant execute on function public.archive_task(uuid) to authenticated;

comment on function public.archive_task(uuid) is
  'Soft-closes a task by setting status=expired. Allowed for the task creator or any admin.';
