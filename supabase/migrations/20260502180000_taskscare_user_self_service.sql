-- ============================================================================
-- 20260502180000_taskscare_user_self_service.sql
--
-- Worker / agent self-service operations:
--   1. KYC re-review                   public.request_kyc_review
--   2. Account deletion (queued)       public.account_deletion_requests
--                                      public.request_account_deletion
--   3. Active session enumeration       public.list_my_sessions
--                                       public.revoke_my_session
--
-- All four RPCs run as SECURITY DEFINER and use auth.uid() as the principal,
-- so the calling user can never act on someone else's data.
-- ============================================================================

set local search_path = public, auth;

-- ---------------------------------------------------------------------------
-- 1. KYC re-review
-- ---------------------------------------------------------------------------
-- Lets a user with kyc_status='rejected' (or 'approved' wanting to update)
-- re-submit their NID + selfie URLs and reset their status to 'pending'.
-- Pending → no-op (already in queue).
-- ---------------------------------------------------------------------------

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
     set kyc_status            = 'pending',
         kyc_nid_url            = p_nid_url,
         kyc_selfie_url         = p_selfie_url,
         kyc_rejection_reason   = null,
         kyc_submitted_at       = now()
   where id = v_uid;

  -- Best-effort audit trail; ignore if audit_logs is missing for any reason.
  begin
    insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
    values (v_uid,
            (select role from public.profiles where id = v_uid),
            'kyc_resubmitted',
            'profile',
            v_uid,
            jsonb_build_object('previous_status', v_status));
  exception when undefined_table then null; when undefined_column then null;
  end;
end;
$$;

grant execute on function public.request_kyc_review(text, text) to authenticated;

-- The kyc_submitted_at column is best-effort: only update it if it exists.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'profiles' and column_name = 'kyc_submitted_at'
  ) then
    alter table public.profiles add column kyc_submitted_at timestamptz;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Account deletion (queued)
-- ---------------------------------------------------------------------------
-- A user can request deletion of their account; the request is queued so an
-- admin can review and process it (financial reconciliation, etc.). The
-- account is immediately suspended so the user can't keep transacting while
-- the request is open.
-- ---------------------------------------------------------------------------

create table if not exists public.account_deletion_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  reason        text,
  status        text not null default 'pending'
                check (status in ('pending', 'processed', 'cancelled')),
  requested_at  timestamptz not null default now(),
  processed_at  timestamptz,
  processed_by  uuid references auth.users(id),
  admin_note    text
);

-- Only one open request per user. Partial unique index keeps re-requests
-- from piling up while still allowing past 'processed' / 'cancelled' rows.
create unique index if not exists account_deletion_requests_user_pending_uniq
  on public.account_deletion_requests (user_id) where status = 'pending';

create index if not exists account_deletion_requests_status_idx
  on public.account_deletion_requests (status, requested_at desc);

alter table public.account_deletion_requests enable row level security;

drop policy if exists "deletion_self_select" on public.account_deletion_requests;
create policy "deletion_self_select" on public.account_deletion_requests
  for select using (user_id = auth.uid()
                    or exists (select 1 from public.profiles
                                where id = auth.uid() and role = 'admin'));

-- We never want raw inserts/updates from the client; force them through the
-- RPC. The admin path goes via the table directly with an admin profile.
drop policy if exists "deletion_admin_write" on public.account_deletion_requests;
create policy "deletion_admin_write" on public.account_deletion_requests
  for all
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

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

  -- Reuse a pending request rather than creating duplicates.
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

  -- Suspend the account so it can't keep transacting while review is pending.
  update public.profiles
     set status = 'suspended',
         withdrawals_disabled = true,
         tasks_disabled = true,
         access_restriction_note = coalesce(access_restriction_note,
           'Account deletion requested by user — frozen pending admin review.')
   where id = v_uid;

  begin
    insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
    values (v_uid,
            (select role from public.profiles where id = v_uid),
            'account_deletion_requested',
            'profile',
            v_uid,
            jsonb_build_object('reason', p_reason, 'request_id', v_id));
  exception when undefined_table then null; when undefined_column then null;
  end;

  return v_id;
end;
$$;

grant execute on function public.request_account_deletion(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Active session enumeration
-- ---------------------------------------------------------------------------
-- list_my_sessions returns the rows from auth.sessions for the calling user.
-- revoke_my_session deletes a single session by id (only if it belongs to
-- the caller). The current session can also be revoked — the next request
-- with that JWT will fail with 401, which is the intended sign-out.
-- ---------------------------------------------------------------------------

create or replace function public.list_my_sessions()
returns table (
  id           uuid,
  user_agent   text,
  ip           text,
  created_at   timestamptz,
  refreshed_at timestamptz,
  not_after    timestamptz
)
language sql
security definer
set search_path = public, auth
as $$
  select
    s.id,
    s.user_agent,
    s.ip::text,
    s.created_at,
    s.refreshed_at,
    s.not_after
  from auth.sessions s
  where s.user_id = auth.uid()
  order by coalesce(s.refreshed_at, s.created_at) desc nulls last
$$;

grant execute on function public.list_my_sessions() to authenticated;

create or replace function public.revoke_my_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from auth.sessions
   where id = p_session_id and user_id = v_uid;
end;
$$;

grant execute on function public.revoke_my_session(uuid) to authenticated;
