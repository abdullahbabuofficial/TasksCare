-- Production completion migration
-- Adds missing columns, platform_settings table, and wallet/notification RPC helpers
-- Extends all previous migrations (20260427*)
--
-- Storage buckets required (create in Supabase dashboard or via management API):
--   kyc-documents  (public: false — serve via signed URLs or RLS)
--   task-proofs    (public: false — proof screenshots)
--

-- ─── profiles: missing columns ───────────────────────────────────────────────

alter table public.profiles
  add column if not exists phone         text,
  add column if not exists website       text,
  add column if not exists address       text,
  add column if not exists description   text,
  add column if not exists kyc_nid_url   text,
  add column if not exists kyc_selfie_url text,
  add column if not exists kyc_rejection_reason text,
  add column if not exists platform_settings jsonb default '{}'::jsonb;

-- ─── transactions: missing columns ───────────────────────────────────────────

alter table public.transactions
  add column if not exists meta             jsonb    default '{}'::jsonb,
  add column if not exists reviewed_at      timestamptz,
  add column if not exists rejection_reason text;

-- ─── announcements: add data column ─────────────────────────────────────────

alter table public.announcements
  add column if not exists data jsonb default '{}'::jsonb;

-- ─── platform_settings ───────────────────────────────────────────────────────

create table if not exists public.platform_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

-- Admins can read/write all settings
create policy "platform_settings_admin"
  on public.platform_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- Any authenticated user can read settings (needed for referral rates, etc.)
create policy "platform_settings_select_auth"
  on public.platform_settings for select
  using (auth.role() = 'authenticated');

-- Seed default referral commission settings
insert into public.platform_settings (key, value)
values
  ('referral_level1_pct', '20'),
  ('referral_level2_pct', '5'),
  ('referral_level3_pct', '2'),
  ('min_withdrawal_usd',  '5'),
  ('min_deposit_usd',     '10'),
  ('platform_fee_pct',    '10'),
  ('currency_usd_bdt',    '110')
on conflict (key) do nothing;

-- ─── increment_wallet_usd RPC ─────────────────────────────────────────────────
-- Safely increments a user's USD wallet balance in a single atomic statement.
-- Called by approveDepositRemote and approveSubmissionRemote as a fallback.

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

  update public.profiles
  set wallet_usd = wallet_usd + p_amount,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User % not found', p_user_id;
  end if;
end;
$$;

comment on function public.increment_wallet_usd(uuid, numeric) is
  'Atomically adds p_amount to a user wallet. Admin-only.';

-- ─── adjust_wallet_admin RPC ──────────────────────────────────────────────────
-- Admin wallet credit/debit with automatic transaction log entry.

create or replace function public.adjust_wallet_admin(
  p_user_id   uuid,
  p_type      text,       -- 'credit' or 'debit'
  p_amount    numeric,    -- always positive USD amount
  p_reason    text,
  p_note      text default '',
  p_admin_id  uuid default auth.uid()
)
returns uuid              -- returns the new transaction id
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

  -- Debit: ensure sufficient balance
  if p_type = 'debit' then
    perform 1 from public.profiles
    where id = p_user_id and wallet_usd >= p_amount;
    if not found then
      raise exception 'Insufficient wallet balance for debit';
    end if;
  end if;

  -- Adjust wallet atomically
  update public.profiles
  set wallet_usd = wallet_usd + v_signed_amount,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User % not found', p_user_id;
  end if;

  -- Create transaction record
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

  -- Audit log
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

-- ─── broadcast_notification RPC ───────────────────────────────────────────────
-- Insert in-app notifications for all profiles matching target_role.

create or replace function public.broadcast_notification(
  p_title        text,
  p_body         text,
  p_n_type       text default 'announcement',
  p_target_role  text default 'all',   -- 'all', 'user', 'agent'
  p_data         jsonb default '{}'::jsonb,
  p_admin_id     uuid  default auth.uid()
)
returns int               -- number of notifications inserted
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

  insert into public.notifications (user_id, n_type, title, body, data)
  select
    p.id,
    p_n_type,
    p_title,
    p_body,
    p_data
  from public.profiles p
  where p.status = 'active'
    and (p_target_role = 'all' or p.role = p_target_role);

  get diagnostics v_count = row_count;

  -- Audit
  insert into public.audit_log (actor_id, action, target_table, details)
  values (
    p_admin_id,
    'broadcast_notification',
    'notifications',
    jsonb_build_object(
      'title',       p_title,
      'target_role', p_target_role,
      'count',       v_count
    )
  );

  return v_count;
end;
$$;

comment on function public.broadcast_notification(text, text, text, text, jsonb, uuid) is
  'Admin-only: inserts in-app notifications for all active profiles matching target_role.';
