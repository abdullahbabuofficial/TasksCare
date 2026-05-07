-- Referral integrity follow-up:
-- 1. `referral_network` must read the already-materialized referral rows directly
--    instead of recursively walking the table (which can duplicate descendants).
-- 2. Level 2 / Level 3 referral toggles must affect both displayed commission
--    estimates and actual commission payouts.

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
declare
  v_l1 numeric;
  v_l2 numeric;
  v_l3 numeric;
  v_referral_on boolean;
  v_l2_on boolean;
  v_l3_on boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if auth.uid() <> root_referrer and not public.is_admin() then
    raise exception 'Not authorized to view this referral network';
  end if;

  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) / 100 into v_l1;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5) / 100 into v_l2;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2) / 100 into v_l3;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_enabled'), true) into v_referral_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level2_enabled'), true) into v_l2_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level3_enabled'), true) into v_l3_on;

  return query
  with earnings as (
    select
      t.user_id,
      coalesce(sum(t.amount_usd), 0)::numeric as earnings_from_user
    from public.transactions t
    where t.type = 'earning'
      and t.status in ('approved', 'completed')
    group by t.user_id
  )
  select
    r.id,
    r.user_id,
    coalesce(p.full_name, 'User') as user_name,
    r.referrer_id,
    r.level,
    r.joined_at::date as joined_date,
    coalesce(e.earnings_from_user, 0) as earnings_from_user,
    (
      coalesce(e.earnings_from_user, 0) *
      case
        when not v_referral_on then 0
        when r.level = 1 then v_l1
        when r.level = 2 and v_l2_on then v_l2
        when r.level = 3 and v_l3_on then v_l3
        else 0
      end
    )::numeric as commissions_earned
  from public.referrals r
  left join public.profiles p on p.id = r.user_id
  left join earnings e on e.user_id = r.user_id
  where r.referrer_id = root_referrer
  order by r.level asc, r.joined_at desc;
end;
$$;

comment on function public.referral_network(uuid) is
  'Returns the caller-authorized materialized referral rows for a root referrer with dynamic commission settings and level toggles applied.';

grant execute on function public.referral_network(uuid) to authenticated;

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
  v_level2_on    boolean;
  v_level3_on    boolean;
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
  perform set_config('taskscare.bypass_submission_guard', 'on', true);

  update public.task_submissions
  set status = 'approved',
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
      'task_id', v_sub.task_id,
      'agent_id', v_task.created_by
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
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5) into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2) into v_l3_pct;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_enabled'), true) into v_referral_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level2_enabled'), true) into v_level2_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level3_enabled'), true) into v_level3_on;

  if v_referral_on then
    for v_ref in
      select r.referrer_id, r.level
      from public.referrals r
      where r.user_id = v_sub.user_id
        and r.level between 1 and 3
    loop
      v_commission := case
        when v_ref.level = 1 then v_sub.reward_usd * (v_l1_pct / 100)
        when v_ref.level = 2 and v_level2_on then v_sub.reward_usd * (v_l2_pct / 100)
        when v_ref.level = 3 and v_level3_on then v_sub.reward_usd * (v_l3_pct / 100)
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
            'from_user_id', v_sub.user_id,
            'submission_id', p_submission_id,
            'level', v_ref.level,
            'rate_pct', case v_ref.level when 1 then v_l1_pct when 2 then v_l2_pct else v_l3_pct end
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
      'user_id', v_sub.user_id,
      'task_id', v_sub.task_id,
      'agent_id', v_task.created_by,
      'reward_usd', v_sub.reward_usd
    )
  );
end;
$$;

revoke all on function public.approve_submission(uuid, uuid) from public;
grant execute on function public.approve_submission(uuid, uuid) to authenticated;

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
  v_sub           record;
  v_task          record;
  v_caller_role   text;
  v_caller_status text;
  v_caller_tasks_disabled boolean;
  v_l1_pct        numeric;
  v_l2_pct        numeric;
  v_l3_pct        numeric;
  v_referral_on   boolean;
  v_level2_on     boolean;
  v_level3_on     boolean;
  v_ref           record;
  v_commission    numeric;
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
  perform set_config('taskscare.bypass_submission_guard', 'on', true);

  update public.task_submissions
  set status = 'approved',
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
      'task_id', v_sub.task_id,
      'agent_id', p_agent_id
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
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5) into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2) into v_l3_pct;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_enabled'), true) into v_referral_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level2_enabled'), true) into v_level2_on;
  select coalesce((select value::boolean from public.platform_settings where key = 'referral_level3_enabled'), true) into v_level3_on;

  if v_referral_on then
    for v_ref in
      select r.referrer_id, r.level
      from public.referrals r
      where r.user_id = v_sub.user_id
        and r.level between 1 and 3
    loop
      v_commission := case
        when v_ref.level = 1 then v_sub.reward_usd * (v_l1_pct / 100)
        when v_ref.level = 2 and v_level2_on then v_sub.reward_usd * (v_l2_pct / 100)
        when v_ref.level = 3 and v_level3_on then v_sub.reward_usd * (v_l3_pct / 100)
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
            'from_user_id', v_sub.user_id,
            'submission_id', p_submission_id,
            'level', v_ref.level,
            'rate_pct', case v_ref.level when 1 then v_l1_pct when 2 then v_l2_pct else v_l3_pct end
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
      'user_id', v_sub.user_id,
      'task_id', v_sub.task_id,
      'reward_usd', v_sub.reward_usd
    )
  );
end;
$$;

revoke all on function public.agent_approve_submission(uuid, uuid) from public;
grant execute on function public.agent_approve_submission(uuid, uuid) to authenticated;
