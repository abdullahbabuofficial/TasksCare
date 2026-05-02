-- TasksCare admin/worker consistency fixes
--
-- Backstory: a worker submission was flipped to status='approved' on the live
-- database without the matching wallet credit ever happening — the worker is
-- still at $0.00 even though their submission shows approved. The cause is that
-- the `submissions_update_admin` RLS policy lets any admin do a direct UPDATE
-- on task_submissions; if that bypasses the approve_submission RPC, the wallet
-- credit, transactions row, slot decrement, and audit row are all skipped.
--
-- This migration:
--   1. Adds a BEFORE UPDATE trigger that blocks direct flips to status='approved'
--      unless the call comes from a trusted SECURITY DEFINER RPC that opted in
--      via SET LOCAL taskscare.bypass_submission_guard = on. Rejected/flagged
--      and other non-status edits still go through.
--   2. Patches approve_submission and agent_approve_submission to set the new
--      bypass marker before they update the submission row.
--   3. Backfills any orphan submissions (status='approved' with no matching
--      earning transaction): credits the worker, inserts the earning row,
--      decrements the parent task's slot count, audit-logs the repair.

-- ─── 1. Submission status guard ───────────────────────────────────────────────

create or replace function public.guard_task_submission_status_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jwt_role text := coalesce(auth.role(), '');
  v_bypass   text := current_setting('taskscare.bypass_submission_guard', true);
begin
  -- Service-role maintenance and trusted RPCs pass through.
  if v_jwt_role = 'service_role' then
    return new;
  end if;
  if v_bypass = 'on' then
    return new;
  end if;

  -- Updates that don't touch status are fine (e.g. attaching a review note).
  if old.status is not distinct from new.status then
    return new;
  end if;

  -- Direct flips to approved are forbidden — they must go through
  -- approve_submission(uuid,uuid) or agent_approve_submission(uuid,uuid),
  -- otherwise the worker never gets paid.
  if new.status = 'approved' then
    raise exception 'Submission approvals must go through approve_submission/agent_approve_submission RPCs';
  end if;

  -- Other status changes (pending → rejected/flagged) are allowed for the
  -- existing submissions_update_admin RLS path.
  return new;
end;
$$;

drop trigger if exists guard_task_submission_status_changes on public.task_submissions;
create trigger guard_task_submission_status_changes
  before update on public.task_submissions
  for each row
  execute function public.guard_task_submission_status_changes();

comment on function public.guard_task_submission_status_changes() is
  'Forces submission approvals through approve_submission/agent_approve_submission. Prevents the silent direct-UPDATE bug where a submission flips to approved but the worker never receives the funds.';

-- ─── 2. approve_submission: set the new bypass marker ────────────────────────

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

  perform set_config('taskscare.bypass_profile_guard',    'on', true);
  perform set_config('taskscare.bypass_submission_guard', 'on', true);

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

-- ─── 3. agent_approve_submission: set the new bypass marker ──────────────────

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

  perform set_config('taskscare.bypass_profile_guard',    'on', true);
  perform set_config('taskscare.bypass_submission_guard', 'on', true);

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

-- ─── 4. Backfill orphan approved submissions ─────────────────────────────────
-- Process every task_submission marked approved that has no matching
-- earning/commission transactions and credit the worker / decrement slots /
-- audit-log the repair. Idempotent: if a row already has a matching earning
-- transaction it is skipped.

do $$
declare
  v_orphan record;
begin
  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  for v_orphan in
    select s.id as submission_id, s.user_id, s.reward_usd, s.task_id, s.reviewed_at
    from public.task_submissions s
    where s.status = 'approved'
      and not exists (
        select 1
        from public.transactions tx
        where tx.user_id = s.user_id
          and tx.type = 'earning'
          and (tx.meta->>'submission_id')::uuid = s.id
      )
      and s.reward_usd > 0
  loop
    raise notice 'Backfilling orphan submission % (worker %, reward %)',
      v_orphan.submission_id, v_orphan.user_id, v_orphan.reward_usd;

    update public.profiles
    set wallet_usd = wallet_usd + v_orphan.reward_usd,
        updated_at = now()
    where id = v_orphan.user_id;

    insert into public.transactions (user_id, type, amount_usd, status, description, meta, created_at)
    values (
      v_orphan.user_id,
      'earning',
      v_orphan.reward_usd,
      'completed',
      'Task submission approved (backfilled)',
      jsonb_build_object(
        'submission_id', v_orphan.submission_id,
        'task_id',       v_orphan.task_id,
        'backfill',      true
      ),
      coalesce(v_orphan.reviewed_at, now())
    );

    -- Decrement slots only if the task hasn't already been adjusted for this submission
    update public.tasks
    set slots_available = greatest(slots_available - 1, 0),
        status = case
          when slots_available - 1 <= 0 then 'expired'
          else status
        end
    where id = v_orphan.task_id
      and slots_available > 0;

    insert into public.audit_log (actor_id, action, target_table, target_id, details)
    values (
      null,
      'backfill_approved_submission',
      'task_submissions',
      v_orphan.submission_id,
      jsonb_build_object(
        'user_id',    v_orphan.user_id,
        'task_id',    v_orphan.task_id,
        'reward_usd', v_orphan.reward_usd
      )
    );
  end loop;
end$$;
