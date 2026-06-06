-- Deterministic risk scoring for withdrawals and KYC (A1/A2).
--
-- New RPCs:
--   withdrawal_risk_score(p_tx uuid)  → (score_label text, score_numeric int, signals jsonb)
--   kyc_risk_score(p_user uuid)       → (score_label text, score_numeric int, signals jsonb)
--
-- score_label: 'low' | 'medium' | 'high'
-- score_numeric: 0–100 (higher = riskier)
-- signals: JSON object with per-signal names and contributions for audit/display

-- ─── withdrawal_risk_score ────────────────────────────────────────────────────

create or replace function public.withdrawal_risk_score(p_tx uuid)
returns table (
  score_label   text,
  score_numeric int,
  signals       jsonb
)
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
declare
  v_user_id        uuid;
  v_amount         numeric;
  v_wallet_usd     numeric;
  v_kyc_status     text;
  v_account_age_days int;
  v_withdrawal_count_7d bigint;
  v_total_earned_30d numeric;

  -- signal scores (0-100 each, weighted below)
  sig_amount_ratio   int := 0;  -- withdrawal vs wallet
  sig_velocity       int := 0;  -- frequency in 7 days
  sig_kyc            int := 0;  -- KYC status
  sig_account_age    int := 0;  -- account age

  v_score int;
  v_label text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  -- Fetch transaction and user data
  select t.user_id, t.amount_usd, p.wallet_usd, p.kyc_status,
         extract(day from now() - p.created_at)::int
  into v_user_id, v_amount, v_wallet_usd, v_kyc_status, v_account_age_days
  from public.transactions t
  join public.profiles p on p.id = t.user_id
  where t.id = p_tx
    and t.type = 'withdrawal';

  if not found then
    raise exception 'Withdrawal transaction % not found', p_tx;
  end if;

  -- Count withdrawals in the past 7 days for this user
  select count(*)
  into v_withdrawal_count_7d
  from public.transactions
  where user_id = v_user_id
    and type = 'withdrawal'
    and created_at >= now() - interval '7 days';

  -- Sum earnings in last 30 days (activity signal)
  select coalesce(sum(amount_usd), 0)
  into v_total_earned_30d
  from public.transactions
  where user_id = v_user_id
    and type = 'earning'
    and status in ('approved', 'completed')
    and created_at >= now() - interval '30 days';

  -- ── Signal: withdrawal-to-wallet ratio ──
  -- > 90%: high risk (80), > 60%: medium (40), else low (0)
  if v_wallet_usd > 0 then
    if v_amount / v_wallet_usd > 0.9 then
      sig_amount_ratio := 80;
    elsif v_amount / v_wallet_usd > 0.6 then
      sig_amount_ratio := 40;
    else
      sig_amount_ratio := 10;
    end if;
  else
    sig_amount_ratio := 90; -- withdrawal with zero wallet balance is very suspicious
  end if;

  -- ── Signal: withdrawal velocity (7-day count) ──
  if v_withdrawal_count_7d >= 5 then
    sig_velocity := 80;
  elsif v_withdrawal_count_7d >= 3 then
    sig_velocity := 50;
  elsif v_withdrawal_count_7d >= 2 then
    sig_velocity := 25;
  else
    sig_velocity := 0;
  end if;

  -- ── Signal: KYC status ──
  sig_kyc := case v_kyc_status
    when 'approved' then 0
    when 'pending'  then 40
    when 'rejected' then 80
    else 50
  end;

  -- ── Signal: account age ──
  if v_account_age_days < 7 then
    sig_account_age := 80;
  elsif v_account_age_days < 30 then
    sig_account_age := 40;
  elsif v_account_age_days < 90 then
    sig_account_age := 15;
  else
    sig_account_age := 0;
  end if;

  -- Weighted composite (weights sum to 1.0)
  v_score := (
    sig_amount_ratio * 0.35
    + sig_velocity   * 0.25
    + sig_kyc        * 0.25
    + sig_account_age * 0.15
  )::int;

  v_score := greatest(0, least(100, v_score));

  v_label := case
    when v_score >= 60 then 'high'
    when v_score >= 30 then 'medium'
    else 'low'
  end;

  return query select
    v_label,
    v_score,
    jsonb_build_object(
      'amount_ratio_score', sig_amount_ratio,
      'velocity_score',     sig_velocity,
      'kyc_score',          sig_kyc,
      'account_age_score',  sig_account_age,
      'withdrawal_amount',  v_amount,
      'wallet_balance',     v_wallet_usd,
      'withdrawals_7d',     v_withdrawal_count_7d,
      'earned_30d',         v_total_earned_30d,
      'account_age_days',   v_account_age_days,
      'kyc_status',         v_kyc_status
    );
end;
$$;

comment on function public.withdrawal_risk_score(uuid) is
  'Returns low|medium|high risk label, numeric score (0-100), and per-signal breakdown for a withdrawal transaction. Admin only.';

-- ─── kyc_risk_score ───────────────────────────────────────────────────────────

create or replace function public.kyc_risk_score(p_user uuid)
returns table (
  score_label   text,
  score_numeric int,
  signals       jsonb
)
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
declare
  v_kyc_status       text;
  v_account_age_days int;
  v_has_nid          boolean;
  v_has_selfie       boolean;
  v_total_withdrawn  numeric;
  v_total_earned     numeric;
  v_submission_count bigint;

  sig_docs           int := 0;
  sig_account_age    int := 0;
  sig_activity_ratio int := 0;

  v_score int;
  v_label text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select
    p.kyc_status,
    extract(day from now() - p.created_at)::int,
    p.kyc_nid_url is not null and p.kyc_nid_url <> '',
    p.kyc_selfie_url is not null and p.kyc_selfie_url <> ''
  into v_kyc_status, v_account_age_days, v_has_nid, v_has_selfie
  from public.profiles p
  where p.id = p_user;

  if not found then
    raise exception 'User % not found', p_user;
  end if;

  -- Lifetime withdrawals
  select coalesce(sum(amount_usd), 0)
  into v_total_withdrawn
  from public.transactions
  where user_id = p_user
    and type = 'withdrawal'
    and status in ('approved', 'completed');

  -- Lifetime earnings
  select coalesce(sum(amount_usd), 0)
  into v_total_earned
  from public.transactions
  where user_id = p_user
    and type = 'earning'
    and status in ('approved', 'completed');

  -- Approved submission count
  select count(*)
  into v_submission_count
  from public.task_submissions
  where user_id = p_user
    and status = 'approved';

  -- ── Signal: document completeness ──
  if not v_has_nid and not v_has_selfie then
    sig_docs := 80;
  elsif not v_has_nid or not v_has_selfie then
    sig_docs := 40;
  else
    sig_docs := 0;
  end if;

  -- KYC rejection bumps score further
  if v_kyc_status = 'rejected' then
    sig_docs := greatest(sig_docs, 70);
  end if;

  -- ── Signal: account age ──
  if v_account_age_days < 7 then
    sig_account_age := 80;
  elsif v_account_age_days < 30 then
    sig_account_age := 40;
  elsif v_account_age_days < 90 then
    sig_account_age := 15;
  else
    sig_account_age := 0;
  end if;

  -- ── Signal: withdrawal-to-earnings ratio (financial behaviour) ──
  if v_total_earned > 0 then
    if v_total_withdrawn / v_total_earned > 1.2 then
      sig_activity_ratio := 80; -- withdrew more than ever earned — suspicious
    elsif v_total_withdrawn / v_total_earned > 0.9 then
      sig_activity_ratio := 30;
    else
      sig_activity_ratio := 0;
    end if;
  elsif v_total_withdrawn > 0 then
    sig_activity_ratio := 90; -- withdrawn without earnings
  else
    sig_activity_ratio := 0;
  end if;

  v_score := (
    sig_docs           * 0.45
    + sig_account_age  * 0.25
    + sig_activity_ratio * 0.30
  )::int;

  v_score := greatest(0, least(100, v_score));

  v_label := case
    when v_score >= 60 then 'high'
    when v_score >= 30 then 'medium'
    else 'low'
  end;

  return query select
    v_label,
    v_score,
    jsonb_build_object(
      'docs_score',            sig_docs,
      'account_age_score',     sig_account_age,
      'activity_ratio_score',  sig_activity_ratio,
      'kyc_status',            v_kyc_status,
      'has_nid',               v_has_nid,
      'has_selfie',            v_has_selfie,
      'account_age_days',      v_account_age_days,
      'total_withdrawn_usd',   v_total_withdrawn,
      'total_earned_usd',      v_total_earned,
      'approved_submissions',  v_submission_count
    );
end;
$$;

comment on function public.kyc_risk_score(uuid) is
  'Returns low|medium|high risk label, numeric score (0-100), and per-signal breakdown for a user KYC review. Admin only.';
