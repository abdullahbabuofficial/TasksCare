-- Atomic submission approval: credits user wallet, creates earning transaction,
-- reads referral commission rates from platform_settings, and pays referrers.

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
  v_sub        record;
  v_l1_pct     numeric;
  v_l2_pct     numeric;
  v_l3_pct     numeric;
  v_ref        record;
  v_commission numeric;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  -- Fetch and lock submission row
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

  -- Approve submission
  update public.task_submissions
  set status      = 'approved',
      reviewed_at = now()
  where id = p_submission_id;

  -- Credit task-doer wallet
  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  where id = v_sub.user_id;

  -- Create earning transaction
  insert into public.transactions (user_id, type, amount_usd, status, description, meta)
  values (
    v_sub.user_id,
    'earning',
    v_sub.reward_usd,
    'completed',
    'Task submission approved',
    jsonb_build_object('submission_id', p_submission_id, 'task_id', v_sub.task_id)
  );

  -- Read dynamic commission rates (default 20 / 5 / 2)
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) into v_l1_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5)  into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2)  into v_l3_pct;

  -- Check if referral program is enabled (default enabled)
  if coalesce((select value from public.platform_settings where key = 'referral_enabled'), 'true') = 'false' then
    null; -- Referral program disabled — skip commission payouts
  else
    -- Pay commissions to each referrer in the chain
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
        -- Credit referrer wallet
        update public.profiles
        set wallet_usd = wallet_usd + v_commission,
            updated_at = now()
        where id = v_ref.referrer_id;

        -- Commission transaction
        insert into public.transactions (user_id, type, amount_usd, status, description, meta)
        values (
          v_ref.referrer_id,
          'commission',
          v_commission,
          'completed',
          format('L%s referral commission', v_ref.level),
          jsonb_build_object(
            'from_user_id',   v_sub.user_id,
            'submission_id',  p_submission_id,
            'level',          v_ref.level,
            'rate_pct',       case v_ref.level when 1 then v_l1_pct when 2 then v_l2_pct else v_l3_pct end
          )
        );
      end if;
    end loop;
  end if;

  -- Audit log
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    p_admin_id,
    'approve_submission',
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

comment on function public.approve_submission(uuid, uuid) is
  'Admin-only: approves a submission, credits the user, and pays referral commissions atomically.';

-- Grant execute to authenticated users (is_admin() check inside enforces access)
grant execute on function public.approve_submission(uuid, uuid) to authenticated;
