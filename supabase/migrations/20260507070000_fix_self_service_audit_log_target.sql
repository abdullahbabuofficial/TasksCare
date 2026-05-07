-- ============================================================================
-- 20260507070000_fix_self_service_audit_log_target.sql
--
-- Fixes self-service audit writes to use the canonical `public.audit_log` table
-- instead of the non-existent `public.audit_logs`.
--
-- This migration patches existing linked databases where
-- 20260502180000_taskscare_user_self_service.sql may already have been applied.
-- ============================================================================

set local search_path = public, auth;

create or replace function public.request_kyc_review(
  p_nid_url    text,
  p_selfie_url text
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid    uuid := auth.uid();
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce(p_nid_url, '') = '' or coalesce(p_selfie_url, '') = '' then
    raise exception 'missing_documents' using errcode = '22023';
  end if;

  select kyc_status into v_status from public.profiles where id = v_uid for update;
  if v_status is null then
    raise exception 'profile_not_found' using errcode = '42704';
  end if;
  if v_status = 'pending' then
    raise exception 'kyc_already_pending' using errcode = '23514';
  end if;

  update public.profiles
     set kyc_status          = 'pending',
         kyc_nid_url         = p_nid_url,
         kyc_selfie_url      = p_selfie_url,
         kyc_rejection_reason = null,
         kyc_submitted_at    = now()
   where id = v_uid;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_uid,
    'kyc_resubmitted',
    'profiles',
    v_uid,
    jsonb_build_object(
      'previous_status', v_status,
      'actor_role', (select role from public.profiles where id = v_uid),
      'target_type', 'profile'
    )
  );
end;
$$;

grant execute on function public.request_kyc_review(text, text) to authenticated;

create or replace function public.request_account_deletion(p_reason text default null)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select id into v_id from public.account_deletion_requests
   where user_id = v_uid and status = 'pending';

  if v_id is null then
    insert into public.account_deletion_requests (user_id, reason)
    values (v_uid, nullif(trim(coalesce(p_reason, '')), ''))
    returning id into v_id;
  else
    update public.account_deletion_requests
       set reason = nullif(trim(coalesce(p_reason, '')), ''),
           requested_at = now()
     where id = v_id;
  end if;

  update public.profiles
     set status = 'suspended',
         withdrawals_disabled = true,
         tasks_disabled = true,
         access_restriction_note = coalesce(
           access_restriction_note,
           'Account deletion requested by user - frozen pending admin review.'
         )
   where id = v_uid;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_uid,
    'account_deletion_requested',
    'profiles',
    v_uid,
    jsonb_build_object(
      'reason', p_reason,
      'request_id', v_id,
      'actor_role', (select role from public.profiles where id = v_uid),
      'target_type', 'profile'
    )
  );

  return v_id;
end;
$$;

grant execute on function public.request_account_deletion(text) to authenticated;

