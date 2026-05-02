-- TasksCare task review queue
--
-- Adds the moderation gate that admin operators want before agent campaigns go
-- live: agent-created tasks are now inserted with status='pending_review'
-- (still budget-reserved). Admins approve via approve_task_publish (flips to
-- 'available') or reject via reject_task_review (refunds the agent and marks
-- the task 'rejected'). Admin/super_admin tasks continue to bypass the queue
-- and publish straight to 'available'.

-- ─── 1. Insert-time hook: auto-flip agent tasks to pending_review ────────────
-- Runs after guard_task_budget_integrity (which reserves the budget) and
-- before-insert; we use a separate AFTER trigger so this stays decoupled and
-- keeps the budget escrow path identical.

create or replace function public.gate_agent_task_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if new.status <> 'available' then
    return new; -- explicit override (e.g. paused or pre-set pending_review)
  end if;

  select role into v_role from public.profiles where id = new.created_by;
  if v_role = 'agent' then
    new.status := 'pending_review';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_gate_agent_task_review on public.tasks;
create trigger trg_gate_agent_task_review
  before insert on public.tasks
  for each row
  execute function public.gate_agent_task_review();

comment on function public.gate_agent_task_review() is
  'Forces agent-created tasks to start in pending_review so admins can moderate before users see them.';

-- ─── 2. approve_task_publish: admin flips pending_review → available ─────────

create or replace function public.approve_task_publish(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task % not found', p_task_id;
  end if;

  if v_task.status <> 'pending_review' then
    raise exception 'Task is not pending review (status=%)', v_task.status;
  end if;

  update public.tasks
  set status = 'available'
  where id = p_task_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    'approve_task_publish',
    'tasks',
    p_task_id,
    jsonb_build_object('previous_status', v_task.status, 'task_title', v_task.title)
  );
end;
$$;

revoke all on function public.approve_task_publish(uuid) from public;
grant execute on function public.approve_task_publish(uuid) to authenticated;

comment on function public.approve_task_publish(uuid) is
  'Admin-only: publishes a pending_review task by flipping it to available.';

-- ─── 3. reject_task_review: admin rejects + refunds agent budget ─────────────

create or replace function public.reject_task_review(p_task_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
  v_creator_role text;
  v_refund numeric;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if v_reason is null then
    raise exception 'Rejection reason is required';
  end if;
  if length(v_reason) > 1000 then
    raise exception 'Rejection reason is too long';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task % not found', p_task_id;
  end if;

  if v_task.status <> 'pending_review' then
    raise exception 'Task is not pending review (status=%)', v_task.status;
  end if;

  select role into v_creator_role
  from public.profiles
  where id = v_task.created_by;

  perform set_config('taskscare.bypass_profile_guard', 'on', true);

  -- Refund the full reserved budget for agent campaigns. (Admin/super_admin
  -- creators don't reserve so there's nothing to refund.)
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
      'Task campaign budget refund (rejected by admin)',
      jsonb_build_object(
        'adjust_type',    'credit',
        'kind',           'task_budget_refund',
        'task_id',        v_task.id,
        'slots_refunded', v_task.slots_available,
        'reason',         v_reason
      )
    );
  end if;

  update public.tasks
  set status = 'rejected',
      slots_available = 0
  where id = p_task_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    'reject_task_review',
    'tasks',
    p_task_id,
    jsonb_build_object(
      'previous_status', v_task.status,
      'task_title',      v_task.title,
      'reason',          v_reason,
      'refunded_usd',    coalesce(v_refund, 0)
    )
  );
end;
$$;

revoke all on function public.reject_task_review(uuid, text) from public;
grant execute on function public.reject_task_review(uuid, text) to authenticated;

comment on function public.reject_task_review(uuid, text) is
  'Admin-only: rejects a pending_review task and refunds the agent campaign budget.';

-- ─── 4. submit_task_proof_atomic must keep blocking pending_review tasks ─────
-- The existing function already rejects tasks whose status is not 'available',
-- so pending_review is implicitly blocked. Added a clearer error message.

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

  if v_task.status = 'pending_review' then
    raise exception 'Task is awaiting admin approval and not yet open for submissions';
  end if;
  if v_task.status = 'rejected' then
    raise exception 'Task was rejected by an admin';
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
    v_task.reward_usd,
    'pending'
  )
  returning id into v_sub_id;

  return v_sub_id;
end;
$$;

revoke all on function public.submit_task_proof_atomic(uuid, text, text) from public;
grant execute on function public.submit_task_proof_atomic(uuid, text, text) to authenticated;
