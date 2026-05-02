-- TasksCare task-lifecycle helpers (follow-up to 20260502120000).
-- These two helpers were defined in the original hardening migration but the
-- live database was rolled out before they landed. Re-applying the parent file
-- would skip the rest (CLI marks it applied), so we ship the helpers as a
-- standalone migration. Both definitions are idempotent (CREATE OR REPLACE).

-- ─── auto_expire_tasks() ──────────────────────────────────────────────────────
-- Flips any past-due tasks from 'available' to 'expired'. Safe to run on a
-- schedule (Supabase pg_cron) or from an admin-only UI button.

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

-- ─── archive_task(p_task_id) ─────────────────────────────────────────────────
-- The task→submission FK is now ON DELETE RESTRICT so a hard delete fails when
-- approved earnings exist. The task creator (and admins) can still soft-close
-- a task by flipping it to 'expired', which preserves the audit trail.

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

-- ─── Verify the parent migration RPCs landed ─────────────────────────────────
-- Raises a clear warning if any of the canonical RPCs from 20260502120000 went
-- missing — easier to spot than a silent regression.

do $$
declare
  v_expected text[] := array[
    'approve_submission(uuid,uuid)',
    'agent_approve_submission(uuid,uuid)',
    'agent_reject_submission(uuid,text,uuid)',
    'submit_task_proof_atomic(uuid,text,text)',
    'create_task_atomic(text,text,text,numeric,text,integer,jsonb,timestamp with time zone)'
  ];
  v_signature text;
  v_missing text[] := array[]::text[];
begin
  foreach v_signature in array v_expected loop
    if not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' = v_signature
    ) then
      v_missing := array_append(v_missing, v_signature);
    end if;
  end loop;

  if array_length(v_missing, 1) is not null then
    raise warning 'TasksCare hardening: parent migration RPC(s) missing: %', v_missing;
  end if;
end$$;
