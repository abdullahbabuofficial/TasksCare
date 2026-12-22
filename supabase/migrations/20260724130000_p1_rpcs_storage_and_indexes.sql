-- ============================================================================
-- P1 Canonical RPCs, Storage Hardening, Policy Cleanup & Hot Composite Indexes
-- Timestamp: 20260724130000
--
-- Idempotent forward migration adding:
--   1. Canonical RPCs:
--      - request_deposit_atomic
--      - reject_deposit_atomic
--      - admin_reject_submission
--      - admin_flag_submission
--      - admin_approve_agent_upgrade
--      - admin_reject_agent_upgrade
--      - admin_review_kyc
--      - list_available_tasks_for_worker
--      - withdrawal_risk_scores (batch)
--      - kyc_risk_scores (batch)
--   2. Rewritten admin_daily_volume (single-pass GROUP BY, clamped 1..365)
--      and updated admin_overview_stats (lifetime totals, worker/agent KYC,
--      pending+processing withdrawals).
--   3. Storage bucket MIME/size hardening & kyc-documents / support-attachments
--      storage RLS fixes.
--   4. Safe regex numeric casts in enforce_transaction_minimums &
--      enforce_task_reward_minimum; active-status helper adoption across
--      blog_posts, contact_messages, account_deletion_requests,
--      support_canned_responses, consultant/support RPCs; support_tickets
--      BEFORE UPDATE guard; tightened agent_upgrade_requests insert RLS;
--      hot composite indexes + mailbox_messages partial unique dedupe index.
--
-- Rollback notes:
--   All new RPCs and indexes can be dropped without data loss. Additive
--   nullable columns (profiles.kyc_reviewed_at, agent_upgrade_requests.rejection_reason)
--   are backward-compatible with older application versions.
-- ============================================================================

-- Ensure additive nullable audit/review columns exist (metadata-only, no rewrite).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS kyc_reviewed_at timestamptz;

ALTER TABLE public.agent_upgrade_requests
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- ----------------------------------------------------------------------------
-- 1. Canonical new RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.request_deposit_atomic(
  p_amount numeric,
  p_method text,
  p_transaction_id text,
  p_proof_url text DEFAULT NULL::text,
  p_note text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid           uuid := auth.uid();
  v_role          text;
  v_status        text;
  v_method        text := lower(trim(coalesce(p_method, '')));
  v_tx_ref        text := nullif(trim(coalesce(p_transaction_id, '')), '');
  v_proof         text := nullif(trim(coalesce(p_proof_url, '')), '');
  v_note          text := nullif(trim(coalesce(p_note, '')), '');
  v_dup_exists    boolean;
  v_tx_id         uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role, status
  INTO v_role, v_status
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;
  IF v_role <> 'agent' THEN
    RAISE EXCEPTION 'Only agents can request deposits';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Deposit amount must be positive';
  END IF;

  IF v_method NOT IN ('bkash', 'nagad', 'rocket', 'upay', 'bank', 'usdt_trc20', 'usdt_erc20') THEN
    RAISE EXCEPTION 'Unsupported deposit payment method: %', coalesce(p_method, '');
  END IF;

  IF v_tx_ref IS NULL THEN
    RAISE EXCEPTION 'Transaction reference ID is required';
  END IF;
  IF length(v_tx_ref) > 200 THEN
    RAISE EXCEPTION 'Transaction reference ID is too long';
  END IF;

  IF v_proof IS NOT NULL AND length(v_proof) > 2048 THEN
    RAISE EXCEPTION 'Proof URL is too long (maximum 2048 characters)';
  END IF;

  IF v_note IS NOT NULL AND length(v_note) > 1000 THEN
    RAISE EXCEPTION 'Note is too long (maximum 1000 characters)';
  END IF;

  -- Serialize concurrent submissions sharing the same external reference ID.
  PERFORM pg_advisory_xact_lock(hashtext('deposit_txid:' || lower(v_tx_ref)));

  SELECT EXISTS (
    SELECT 1
    FROM public.transactions
    WHERE type = 'deposit'
      AND status <> 'rejected'
      AND lower(trim(coalesce(meta->>'transaction_id', ''))) = lower(v_tx_ref)
  ) INTO v_dup_exists;

  IF v_dup_exists THEN
    RAISE EXCEPTION 'Duplicate transaction ID: this deposit reference has already been submitted';
  END IF;

  INSERT INTO public.transactions (
    user_id,
    type,
    amount_usd,
    status,
    description,
    meta
  )
  VALUES (
    v_uid,
    'deposit',
    p_amount,
    'pending',
    'Deposit via ' || v_method,
    jsonb_strip_nulls(
      jsonb_build_object(
        'method',         v_method,
        'transaction_id', v_tx_ref,
        'proof_url',      v_proof,
        'note',           v_note
      )
    )
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    'request_deposit',
    'transactions',
    v_tx_id,
    jsonb_build_object(
      'amount_usd',     p_amount,
      'method',         v_method,
      'transaction_id', v_tx_ref
    )
  );

  RETURN v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.request_deposit_atomic(numeric, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_deposit_atomic(numeric, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_deposit_atomic(
  p_tx uuid,
  p_reason text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user         uuid;
  v_amount       numeric;
  v_status       text;
  v_target_role  text;
  v_target_email text;
  v_super_email  text;
  v_reason       text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT user_id, amount_usd, status
  INTO v_user, v_amount, v_status
  FROM public.transactions
  WHERE id = p_tx AND type = 'deposit'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deposit not found';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'Deposit already processed';
  END IF;
  IF v_user = auth.uid() THEN
    RAISE EXCEPTION 'Cannot process your own transaction';
  END IF;

  SELECT lower(nullif(trim(value), ''))
  INTO v_super_email
  FROM public.platform_settings
  WHERE key = 'superAdminEmail';

  SELECT role, email
  INTO v_target_role, v_target_email
  FROM public.profiles
  WHERE id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user profile not found';
  END IF;
  IF v_super_email IS NOT NULL AND lower(coalesce(v_target_email, '')) = v_super_email THEN
    RAISE EXCEPTION 'Super Admin transactions cannot be processed here';
  END IF;
  IF v_target_role = 'admin' AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin access required to process admin transactions';
  END IF;

  UPDATE public.transactions
  SET status = 'rejected',
      rejection_reason = v_reason,
      reviewed_at = now()
  WHERE id = p_tx;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'reject_deposit',
    'transactions',
    p_tx,
    jsonb_build_object(
      'user_id',    v_user,
      'amount_usd', v_amount,
      'reason',     v_reason
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reject_deposit_atomic(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_deposit_atomic(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_submission(
  p_submission_id uuid,
  p_reason text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub    record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;

  IF v_sub.status NOT IN ('pending', 'flagged') THEN
    RAISE EXCEPTION 'Submission % cannot be rejected from status %', p_submission_id, v_sub.status;
  END IF;

  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  UPDATE public.task_submissions
  SET status = 'rejected',
      rejection_reason = coalesce(v_reason, 'Rejected by admin'),
      reviewed_at = now()
  WHERE id = p_submission_id;

  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_reject_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id',         v_sub.user_id,
      'task_id',         v_sub.task_id,
      'previous_status', v_sub.status,
      'reason',          coalesce(v_reason, 'Rejected by admin')
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reject_submission(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reject_submission(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_flag_submission(
  p_submission_id uuid,
  p_reason text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub    record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Flag reason is too long';
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;

  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending submissions can be flagged (status=%)', v_sub.status;
  END IF;

  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  UPDATE public.task_submissions
  SET status = 'flagged',
      rejection_reason = v_reason,
      reviewed_at = now()
  WHERE id = p_submission_id;

  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_flag_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id', v_sub.user_id,
      'task_id', v_sub.task_id,
      'reason',  v_reason
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_flag_submission(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_flag_submission(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_agent_upgrade(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req     record;
  v_profile record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_req
  FROM public.agent_upgrade_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agent upgrade request % not found', p_request_id;
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Agent upgrade request is already %', v_req.status;
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_req.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile % not found', v_req.user_id;
  END IF;

  IF v_profile.role <> 'user' THEN
    RAISE EXCEPTION 'Only user accounts can be upgraded to agent (current role=%)', v_profile.role;
  END IF;

  IF v_profile.status <> 'active' THEN
    RAISE EXCEPTION 'Cannot upgrade a non-active user account';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.agent_upgrade_requests
  SET status = 'approved',
      reviewed_at = now()
  WHERE id = p_request_id;

  UPDATE public.profiles
  SET role = 'agent',
      updated_at = now()
  WHERE id = v_req.user_id;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_approve_agent_upgrade',
    'agent_upgrade_requests',
    p_request_id,
    jsonb_build_object(
      'user_id',       v_req.user_id,
      'business_name', v_req.business_name
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_approve_agent_upgrade(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_approve_agent_upgrade(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_agent_upgrade(
  p_request_id uuid,
  p_reason text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req    record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT * INTO v_req
  FROM public.agent_upgrade_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agent upgrade request % not found', p_request_id;
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Agent upgrade request is already %', v_req.status;
  END IF;

  UPDATE public.agent_upgrade_requests
  SET status = 'rejected',
      rejection_reason = v_reason,
      reviewed_at = now()
  WHERE id = p_request_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_reject_agent_upgrade',
    'agent_upgrade_requests',
    p_request_id,
    jsonb_build_object(
      'user_id', v_req.user_id,
      'reason',  v_reason
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reject_agent_upgrade(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reject_agent_upgrade(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_kyc(
  p_user_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_reason  text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid KYC decision: %', coalesce(p_decision, '');
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % not found', p_user_id;
  END IF;

  IF v_profile.role NOT IN ('user', 'agent') THEN
    RAISE EXCEPTION 'KYC review only applies to user and agent accounts';
  END IF;

  IF v_profile.kyc_status <> 'pending' THEN
    RAISE EXCEPTION 'User KYC is not pending review (status=%)', v_profile.kyc_status;
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.profiles
  SET kyc_status           = p_decision,
      kyc_rejection_reason = CASE WHEN p_decision = 'rejected' THEN v_reason ELSE NULL END,
      kyc_reviewed_at      = now(),
      updated_at           = now()
  WHERE id = p_user_id;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_review_kyc',
    'profiles',
    p_user_id,
    jsonb_build_object(
      'decision',        p_decision,
      'reason',          v_reason,
      'previous_status', v_profile.kyc_status
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_kyc(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_kyc(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_available_tasks_for_worker(p_limit integer DEFAULT 300)
RETURNS SETOF public.tasks
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 300), 1), 500);
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT t.*
  FROM public.tasks t
  WHERE t.status = 'available'
    AND t.slots_available > 0
    AND (t.expires_at IS NULL OR t.expires_at > now())
    AND t.created_by <> v_uid
    AND NOT EXISTS (
      SELECT 1
      FROM public.task_submissions s
      WHERE s.task_id = t.id
        AND s.user_id = v_uid
        AND s.status IN ('pending', 'approved', 'flagged')
    )
  ORDER BY t.created_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.list_available_tasks_for_worker(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_available_tasks_for_worker(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.withdrawal_risk_scores(p_tx_ids uuid[])
RETURNS TABLE(tx_id uuid, score integer, level text, reasons text[])
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_tx_ids IS NULL OR cardinality(p_tx_ids) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH target_txs AS (
    SELECT
      t.id,
      t.user_id,
      t.amount_usd,
      p.wallet_usd,
      p.kyc_status,
      extract(day FROM now() - p.created_at)::integer AS account_age_days
    FROM public.transactions t
    JOIN public.profiles p ON p.id = t.user_id
    WHERE t.id = ANY(p_tx_ids)
      AND t.type = 'withdrawal'
  ),
  velocity AS (
    SELECT
      tx.user_id,
      count(*)::bigint AS withdrawal_count_7d
    FROM public.transactions tx
    WHERE tx.user_id IN (SELECT DISTINCT user_id FROM target_txs)
      AND tx.type = 'withdrawal'
      AND tx.created_at >= now() - interval '7 days'
    GROUP BY tx.user_id
  ),
  scored AS (
    SELECT
      tt.id AS tx_id,
      CASE
        WHEN tt.wallet_usd > 0 THEN
          CASE
            WHEN tt.amount_usd / tt.wallet_usd > 0.9 THEN 80
            WHEN tt.amount_usd / tt.wallet_usd > 0.6 THEN 40
            ELSE 10
          END
        ELSE 90
      END AS sig_amount_ratio,
      CASE
        WHEN coalesce(v.withdrawal_count_7d, 0) >= 5 THEN 80
        WHEN coalesce(v.withdrawal_count_7d, 0) >= 3 THEN 50
        WHEN coalesce(v.withdrawal_count_7d, 0) >= 2 THEN 25
        ELSE 0
      END AS sig_velocity,
      CASE tt.kyc_status
        WHEN 'approved' THEN 0
        WHEN 'pending'  THEN 40
        WHEN 'rejected' THEN 80
        ELSE 50
      END AS sig_kyc,
      CASE
        WHEN tt.account_age_days < 7  THEN 80
        WHEN tt.account_age_days < 30 THEN 40
        WHEN tt.account_age_days < 90 THEN 15
        ELSE 0
      END AS sig_account_age,
      tt.wallet_usd,
      tt.kyc_status,
      tt.account_age_days,
      coalesce(v.withdrawal_count_7d, 0) AS withdrawal_count_7d
    FROM target_txs tt
    LEFT JOIN velocity v ON v.user_id = tt.user_id
  ),
  finalized AS (
    SELECT
      s.tx_id,
      greatest(0, least(100, (
        s.sig_amount_ratio * 0.35
        + s.sig_velocity   * 0.25
        + s.sig_kyc        * 0.25
        + s.sig_account_age * 0.15
      )::integer)) AS score,
      array_remove(ARRAY[
        CASE
          WHEN s.wallet_usd <= 0 THEN 'Zero wallet balance on withdrawal'
          WHEN s.sig_amount_ratio >= 80 THEN 'Withdrawal exceeds 90% of wallet'
          WHEN s.sig_amount_ratio >= 40 THEN 'Withdrawal exceeds 60% of wallet'
          ELSE NULL
        END,
        CASE
          WHEN s.withdrawal_count_7d >= 5 THEN 'High 7-day withdrawal velocity (5+)'
          WHEN s.withdrawal_count_7d >= 3 THEN 'Elevated 7-day withdrawal velocity (3+)'
          WHEN s.withdrawal_count_7d >= 2 THEN 'Multiple withdrawals in 7 days'
          ELSE NULL
        END,
        CASE
          WHEN s.kyc_status = 'rejected' THEN 'KYC rejected'
          WHEN s.kyc_status = 'pending'  THEN 'KYC pending verification'
          WHEN s.kyc_status <> 'approved' THEN 'KYC unverified'
          ELSE NULL
        END,
        CASE
          WHEN s.account_age_days < 7  THEN 'New account (<7 days)'
          WHEN s.account_age_days < 30 THEN 'Young account (<30 days)'
          ELSE NULL
        END
      ], NULL) AS reasons
    FROM scored s
  )
  SELECT
    f.tx_id,
    f.score,
    CASE
      WHEN f.score >= 60 THEN 'high'
      WHEN f.score >= 30 THEN 'medium'
      ELSE 'low'
    END AS level,
    f.reasons
  FROM finalized f;
END;
$$;

REVOKE ALL ON FUNCTION public.withdrawal_risk_scores(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.withdrawal_risk_scores(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.kyc_risk_scores(p_user_ids uuid[])
RETURNS TABLE(user_id uuid, score integer, level text, reasons text[])
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH target_users AS (
    SELECT
      p.id AS user_id,
      p.kyc_status,
      extract(day FROM now() - p.created_at)::integer AS account_age_days,
      (p.kyc_nid_url IS NOT NULL AND p.kyc_nid_url <> '') AS has_nid,
      (p.kyc_selfie_url IS NOT NULL AND p.kyc_selfie_url <> '') AS has_selfie
    FROM public.profiles p
    WHERE p.id = ANY(p_user_ids)
  ),
  tx_agg AS (
    SELECT
      t.user_id,
      coalesce(sum(t.amount_usd) FILTER (WHERE t.type = 'withdrawal' AND t.status IN ('approved', 'completed')), 0) AS total_withdrawn,
      coalesce(sum(t.amount_usd) FILTER (WHERE t.type = 'earning' AND t.status IN ('approved', 'completed')), 0) AS total_earned
    FROM public.transactions t
    WHERE t.user_id IN (SELECT tu.user_id FROM target_users tu)
      AND t.type IN ('withdrawal', 'earning')
      AND t.status IN ('approved', 'completed')
    GROUP BY t.user_id
  ),
  scored AS (
    SELECT
      tu.user_id,
      greatest(
        CASE
          WHEN NOT tu.has_nid AND NOT tu.has_selfie THEN 80
          WHEN NOT tu.has_nid OR NOT tu.has_selfie THEN 40
          ELSE 0
        END,
        CASE WHEN tu.kyc_status = 'rejected' THEN 70 ELSE 0 END
      ) AS sig_docs,
      CASE
        WHEN tu.account_age_days < 7  THEN 80
        WHEN tu.account_age_days < 30 THEN 40
        WHEN tu.account_age_days < 90 THEN 15
        ELSE 0
      END AS sig_account_age,
      CASE
        WHEN coalesce(ta.total_earned, 0) > 0 THEN
          CASE
            WHEN coalesce(ta.total_withdrawn, 0) / ta.total_earned > 1.2 THEN 80
            WHEN coalesce(ta.total_withdrawn, 0) / ta.total_earned > 0.9 THEN 30
            ELSE 0
          END
        WHEN coalesce(ta.total_withdrawn, 0) > 0 THEN 90
        ELSE 0
      END AS sig_activity_ratio,
      tu.has_nid,
      tu.has_selfie,
      tu.kyc_status,
      tu.account_age_days,
      coalesce(ta.total_withdrawn, 0) AS total_withdrawn,
      coalesce(ta.total_earned, 0) AS total_earned
    FROM target_users tu
    LEFT JOIN tx_agg ta ON ta.user_id = tu.user_id
  ),
  finalized AS (
    SELECT
      s.user_id,
      greatest(0, least(100, (
        s.sig_docs           * 0.45
        + s.sig_account_age  * 0.25
        + s.sig_activity_ratio * 0.30
      )::integer)) AS score,
      array_remove(ARRAY[
        CASE
          WHEN NOT s.has_nid AND NOT s.has_selfie THEN 'Missing NID and selfie documents'
          WHEN NOT s.has_nid THEN 'Missing NID document'
          WHEN NOT s.has_selfie THEN 'Missing selfie document'
          ELSE NULL
        END,
        CASE
          WHEN s.kyc_status = 'rejected' THEN 'Previously rejected KYC'
          ELSE NULL
        END,
        CASE
          WHEN s.account_age_days < 7  THEN 'New account (<7 days)'
          WHEN s.account_age_days < 30 THEN 'Young account (<30 days)'
          ELSE NULL
        END,
        CASE
          WHEN s.total_earned = 0 AND s.total_withdrawn > 0 THEN 'Withdrawals without task earnings'
          WHEN s.total_earned > 0 AND s.total_withdrawn / s.total_earned > 1.2 THEN 'Withdrawals exceed lifetime earnings'
          WHEN s.total_earned > 0 AND s.total_withdrawn / s.total_earned > 0.9 THEN 'High withdrawal-to-earnings ratio'
          ELSE NULL
        END
      ], NULL) AS reasons
    FROM scored s
  )
  SELECT
    f.user_id,
    f.score,
    CASE
      WHEN f.score >= 60 THEN 'high'
      WHEN f.score >= 30 THEN 'medium'
      ELSE 'low'
    END AS level,
    f.reasons
  FROM finalized f;
END;
$$;

REVOKE ALL ON FUNCTION public.kyc_risk_scores(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.kyc_risk_scores(uuid[]) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Rewrite admin_daily_volume (single-pass GROUP BY) & admin_overview_stats
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_daily_volume(days_back integer DEFAULT 30)
RETURNS TABLE(
  stat_date date,
  new_users bigint,
  new_agents bigint,
  deposit_volume_usd numeric,
  withdrawal_volume_usd numeric,
  earning_volume_usd numeric,
  task_submissions bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_days       integer := least(greatest(coalesce(days_back, 30), 1), 365);
  v_start_date date    := (current_date - (v_days - 1))::date;
  v_scan_since timestamptz := (v_start_date - 1)::timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  WITH dates AS (
    SELECT generate_series(v_start_date, current_date, interval '1 day')::date AS d
  ),
  prof_daily AS (
    SELECT
      p.created_at::date AS d,
      count(*) FILTER (WHERE p.role = 'user')::bigint AS new_users,
      count(*) FILTER (WHERE p.role = 'agent')::bigint AS new_agents
    FROM public.profiles p
    WHERE p.created_at >= v_scan_since
      AND p.created_at::date >= v_start_date
    GROUP BY p.created_at::date
  ),
  tx_daily AS (
    SELECT
      t.created_at::date AS d,
      coalesce(sum(t.amount_usd) FILTER (WHERE t.type = 'deposit'), 0)::numeric AS deposit_volume_usd,
      coalesce(sum(t.amount_usd) FILTER (WHERE t.type = 'withdrawal'), 0)::numeric AS withdrawal_volume_usd,
      coalesce(sum(t.amount_usd) FILTER (WHERE t.type = 'earning'), 0)::numeric AS earning_volume_usd
    FROM public.transactions t
    WHERE t.status IN ('approved', 'completed')
      AND t.type IN ('deposit', 'withdrawal', 'earning')
      AND t.created_at >= v_scan_since
      AND t.created_at::date >= v_start_date
    GROUP BY t.created_at::date
  ),
  sub_daily AS (
    SELECT
      s.submitted_at::date AS d,
      count(*)::bigint AS task_submissions
    FROM public.task_submissions s
    WHERE s.submitted_at >= v_scan_since
      AND s.submitted_at::date >= v_start_date
    GROUP BY s.submitted_at::date
  )
  SELECT
    d.d AS stat_date,
    coalesce(pd.new_users, 0)::bigint AS new_users,
    coalesce(pd.new_agents, 0)::bigint AS new_agents,
    coalesce(td.deposit_volume_usd, 0)::numeric AS deposit_volume_usd,
    coalesce(td.withdrawal_volume_usd, 0)::numeric AS withdrawal_volume_usd,
    coalesce(td.earning_volume_usd, 0)::numeric AS earning_volume_usd,
    coalesce(sd.task_submissions, 0)::bigint AS task_submissions
  FROM dates d
  LEFT JOIN prof_daily pd ON pd.d = d.d
  LEFT JOIN tx_daily td ON td.d = d.d
  LEFT JOIN sub_daily sd ON sd.d = d.d
  ORDER BY d.d ASC;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_overview_stats();

CREATE OR REPLACE FUNCTION public.admin_overview_stats()
RETURNS TABLE(
  total_users bigint,
  total_agents bigint,
  active_users_30d bigint,
  kyc_pending bigint,
  pending_deposits bigint,
  pending_deposits_usd numeric,
  pending_withdrawals bigint,
  pending_withdrawals_usd numeric,
  system_balance_usd numeric,
  lifetime_deposits_usd numeric,
  lifetime_withdrawals_usd numeric,
  lifetime_earnings_usd numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.profiles WHERE role = 'user')::bigint AS total_users,
    (SELECT count(*) FROM public.profiles WHERE role = 'agent')::bigint AS total_agents,
    (SELECT count(DISTINCT user_id)
       FROM public.transactions
       WHERE type = 'earning'
         AND status IN ('approved', 'completed')
         AND created_at >= now() - interval '30 days')::bigint AS active_users_30d,
    (SELECT count(*)
       FROM public.profiles
       WHERE kyc_status = 'pending'
         AND role IN ('user', 'agent'))::bigint AS kyc_pending,
    (SELECT count(*)
       FROM public.transactions
       WHERE type = 'deposit'
         AND status = 'pending')::bigint AS pending_deposits,
    coalesce((SELECT sum(amount_usd)
       FROM public.transactions
       WHERE type = 'deposit'
         AND status = 'pending'), 0)::numeric AS pending_deposits_usd,
    (SELECT count(*)
       FROM public.transactions
       WHERE type = 'withdrawal'
         AND status IN ('pending', 'processing'))::bigint AS pending_withdrawals,
    coalesce((SELECT sum(amount_usd)
       FROM public.transactions
       WHERE type = 'withdrawal'
         AND status IN ('pending', 'processing')), 0)::numeric AS pending_withdrawals_usd,
    coalesce((SELECT sum(wallet_usd) FROM public.profiles), 0)::numeric AS system_balance_usd,
    coalesce((SELECT sum(amount_usd)
       FROM public.transactions
       WHERE type = 'deposit'
         AND status IN ('approved', 'completed')), 0)::numeric AS lifetime_deposits_usd,
    coalesce((SELECT sum(amount_usd)
       FROM public.transactions
       WHERE type = 'withdrawal'
         AND status IN ('approved', 'completed')), 0)::numeric AS lifetime_withdrawals_usd,
    coalesce((SELECT sum(amount_usd)
       FROM public.transactions
       WHERE type = 'earning'
         AND status IN ('approved', 'completed')), 0)::numeric AS lifetime_earnings_usd;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_overview_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_overview_stats() TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Storage bucket MIME/size hardening & kyc-documents / support-attachments RLS
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg','image/png','image/webp','image/gif']),
  ('task-proofs', 'task-proofs', false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('kyc-documents', 'kyc-documents', false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('support-attachments', 'support-attachments', false, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif','application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public             = EXCLUDED.public,
    file_size_limit    = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- task-proofs deposit proof SELECT policy (existing task_proofs_insert_own_folder
-- already allows authenticated users/agents to upload to ${auth.uid()}/deposits/...).
DROP POLICY IF EXISTS "task_proofs_select_deposit_owner_or_admin" ON storage.objects;
CREATE POLICY "task_proofs_select_deposit_owner_or_admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'task-proofs'
    AND (
      public.is_admin()
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND (storage.foldername(name))[2] = 'deposits'
      )
    )
  );

-- kyc-documents RLS (private bucket; own-folder + temporary upgrade/ compat + admin read)
DROP POLICY IF EXISTS "kyc_documents_insert_own" ON storage.objects;
CREATE POLICY "kyc_documents_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'kyc-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR name LIKE ('upgrade/' || auth.uid()::text || '-%')
    )
  );

DROP POLICY IF EXISTS "kyc_documents_update_own" ON storage.objects;
CREATE POLICY "kyc_documents_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'kyc-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "kyc_documents_select_own" ON storage.objects;
CREATE POLICY "kyc_documents_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR name LIKE ('upgrade/' || auth.uid()::text || '-%')
    )
  );

DROP POLICY IF EXISTS "kyc_documents_select_admin" ON storage.objects;
CREATE POLICY "kyc_documents_select_admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND public.is_admin()
  );

-- support-attachments RLS: non-staff can only read attachments linked to non-internal messages
DROP POLICY IF EXISTS "support_attachments_storage_select" ON storage.objects;
CREATE POLICY "support_attachments_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'support-attachments'
    AND (storage.foldername(name))[1] = 'tickets'
    AND (
      (
        (public.is_admin() OR public.is_consultant())
        AND EXISTS (
          SELECT 1
          FROM public.support_tickets t
          WHERE t.id::text = (storage.foldername(objects.name))[2]
        )
      )
      OR EXISTS (
        SELECT 1
        FROM public.support_messages m
        JOIN public.support_tickets t ON t.id = m.ticket_id
        WHERE t.id::text = (storage.foldername(objects.name))[2]
          AND t.user_id = auth.uid()
          AND m.internal IS FALSE
          AND m.attachment_path = objects.name
      )
    )
  );

DROP POLICY IF EXISTS "support_attachments_storage_delete" ON storage.objects;
CREATE POLICY "support_attachments_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'support-attachments'
    AND (
      public.is_admin()
      OR (
        public.is_consultant()
        AND owner = auth.uid()
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Safe regex numeric casts, policy/RPC active-status cleanup, support_tickets
--    update guard, tightened agent_upgrade_requests insert RLS & hot indexes
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_transaction_minimums()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min numeric;
  v_max numeric;
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' OR coalesce(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;

  IF NEW.type = 'withdrawal' THEN
    SELECT CASE
             WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric
             ELSE NULL
           END
    INTO v_min
    FROM public.platform_settings
    WHERE key = 'min_withdrawal_usd';

    v_min := coalesce(v_min, 5);
    IF coalesce(NEW.amount_usd, 0) < v_min THEN
      RAISE EXCEPTION 'Minimum withdrawal is %', v_min USING errcode = '23514';
    END IF;

    SELECT CASE
             WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric
             ELSE NULL
           END
    INTO v_max
    FROM public.platform_settings
    WHERE key = 'max_withdrawal_usd';

    IF v_max IS NOT NULL AND v_max > 0 AND coalesce(NEW.amount_usd, 0) > v_max THEN
      RAISE EXCEPTION 'Maximum withdrawal is %', v_max USING errcode = '23514';
    END IF;
  ELSIF NEW.type = 'deposit' THEN
    SELECT CASE
             WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric
             ELSE NULL
           END
    INTO v_min
    FROM public.platform_settings
    WHERE key = 'min_deposit_usd';

    v_min := coalesce(v_min, 10);
    IF coalesce(NEW.amount_usd, 0) < v_min THEN
      RAISE EXCEPTION 'Minimum deposit is %', v_min USING errcode = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_task_reward_minimum()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min numeric;
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' OR coalesce(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;

  SELECT CASE
           WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric
           ELSE NULL
         END
  INTO v_min
  FROM public.platform_settings
  WHERE key = 'min_task_reward_usd';

  v_min := coalesce(v_min, 0.10);
  IF coalesce(NEW.reward_usd, 0) < v_min THEN
    RAISE EXCEPTION 'Minimum task reward is %', v_min USING errcode = '23514';
  END IF;

  RETURN NEW;
END;
$$;

-- Replace inline profiles.role = 'admin' policies with public.is_admin() / public.is_consultant()
DROP POLICY IF EXISTS "blog_posts_admin_read" ON public.blog_posts;
CREATE POLICY "blog_posts_admin_read"
  ON public.blog_posts FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "blog_posts_admin_insert" ON public.blog_posts;
CREATE POLICY "blog_posts_admin_insert"
  ON public.blog_posts FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "blog_posts_admin_update" ON public.blog_posts;
CREATE POLICY "blog_posts_admin_update"
  ON public.blog_posts FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "blog_posts_admin_delete" ON public.blog_posts;
CREATE POLICY "blog_posts_admin_delete"
  ON public.blog_posts FOR DELETE
  USING (public.is_admin());

DROP POLICY IF EXISTS "contact_admin_read" ON public.contact_messages;
CREATE POLICY "contact_admin_read"
  ON public.contact_messages FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "contact_admin_update" ON public.contact_messages;
CREATE POLICY "contact_admin_update"
  ON public.contact_messages FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "deletion_admin_write" ON public.account_deletion_requests;
CREATE POLICY "deletion_admin_write"
  ON public.account_deletion_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "deletion_self_select" ON public.account_deletion_requests;
CREATE POLICY "deletion_self_select"
  ON public.account_deletion_requests FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "support_canned_select" ON public.support_canned_responses;
CREATE POLICY "support_canned_select"
  ON public.support_canned_responses FOR SELECT
  USING (
    (owner_id IS NULL AND (public.is_consultant() OR public.is_admin()))
    OR owner_id = auth.uid()
  );

DROP POLICY IF EXISTS "support_canned_insert" ON public.support_canned_responses;
CREATE POLICY "support_canned_insert"
  ON public.support_canned_responses FOR INSERT
  WITH CHECK (
    (owner_id = auth.uid() AND (public.is_consultant() OR public.is_admin()))
    OR (owner_id IS NULL AND public.is_admin())
  );

DROP POLICY IF EXISTS "support_canned_update" ON public.support_canned_responses;
CREATE POLICY "support_canned_update"
  ON public.support_canned_responses FOR UPDATE
  USING (
    (owner_id = auth.uid() AND (public.is_consultant() OR public.is_admin()))
    OR (owner_id IS NULL AND public.is_admin())
  )
  WITH CHECK (
    (owner_id = auth.uid() AND (public.is_consultant() OR public.is_admin()))
    OR (owner_id IS NULL AND public.is_admin())
  );

DROP POLICY IF EXISTS "support_canned_delete" ON public.support_canned_responses;
CREATE POLICY "support_canned_delete"
  ON public.support_canned_responses FOR DELETE
  USING (
    (owner_id = auth.uid() AND (public.is_consultant() OR public.is_admin()))
    OR (owner_id IS NULL AND public.is_admin())
  );

-- Enforce active status on consultant & support analytics RPCs
CREATE OR REPLACE FUNCTION public.consultant_assign_ticket(p_ticket uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_role   text;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  SELECT role, status INTO v_role, v_status
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS NULL OR v_role NOT IN ('consultant', 'admin') OR v_status <> 'active' THEN
    RAISE EXCEPTION 'active consultant or admin role required';
  END IF;

  UPDATE public.support_tickets
  SET assignee_id = v_uid,
      status = CASE
                 WHEN status = 'open' THEN 'pending_staff'
                 ELSE status
               END
  WHERE id = p_ticket
    AND (assignee_id IS NULL OR assignee_id = v_uid OR v_role = 'admin');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ticket not assignable';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.consultant_set_ticket_status(p_ticket uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_role   text;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  SELECT role, status INTO v_role, v_status
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS NULL OR v_role NOT IN ('consultant', 'admin') OR v_status <> 'active' THEN
    RAISE EXCEPTION 'active consultant or admin role required';
  END IF;

  IF p_status NOT IN ('open', 'pending_user', 'pending_staff', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'invalid status %', p_status;
  END IF;

  UPDATE public.support_tickets
  SET status = p_status
  WHERE id = p_ticket
    AND (
      v_role = 'admin'
      OR assignee_id = v_uid
      OR assignee_id IS NULL
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ticket not updatable';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.support_analytics_consultants(
  window_days integer DEFAULT 30,
  max_rows integer DEFAULT 20
)
RETURNS TABLE(
  consultant_id uuid,
  full_name text,
  email text,
  avatar_url text,
  assigned_count bigint,
  resolved_count bigint,
  avg_first_response_secs numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_role   text;
  v_status text;
  v_since  timestamptz := now() - make_interval(days => least(greatest(coalesce(window_days, 30), 1), 365));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  SELECT role, status INTO v_role, v_status
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'consultant') OR v_status <> 'active' THEN
    RAISE EXCEPTION 'active admin or consultant role required';
  END IF;

  RETURN QUERY
    WITH assigned AS (
      SELECT assignee_id, count(*) AS n
      FROM public.support_tickets
      WHERE assignee_id IS NOT NULL
        AND (created_at >= v_since OR updated_at >= v_since)
      GROUP BY assignee_id
    ), resolved AS (
      SELECT assignee_id, count(*) AS n
      FROM public.support_tickets
      WHERE assignee_id IS NOT NULL
        AND status = 'resolved'
        AND updated_at >= v_since
      GROUP BY assignee_id
    ), first_resp AS (
      SELECT t.assignee_id,
             avg(extract(epoch FROM (m.first_at - t.created_at))) AS avg_secs
      FROM public.support_tickets t
      JOIN LATERAL (
        SELECT min(created_at) AS first_at
        FROM public.support_messages
        WHERE ticket_id = t.id
          AND author_role = 'consultant'
          AND internal = false
      ) m ON m.first_at IS NOT NULL
      WHERE t.assignee_id IS NOT NULL
        AND t.created_at >= v_since
      GROUP BY t.assignee_id
    )
    SELECT p.id AS consultant_id,
           p.full_name,
           p.email,
           p.avatar_url,
           coalesce(a.n, 0) AS assigned_count,
           coalesce(r.n, 0) AS resolved_count,
           f.avg_secs AS avg_first_response_secs
    FROM public.profiles p
    LEFT JOIN assigned a ON a.assignee_id = p.id
    LEFT JOIN resolved r ON r.assignee_id = p.id
    LEFT JOIN first_resp f ON f.assignee_id = p.id
    WHERE p.role IN ('consultant', 'admin')
      AND (a.n IS NOT NULL OR r.n IS NOT NULL)
    ORDER BY coalesce(r.n, 0) DESC, coalesce(a.n, 0) DESC
    LIMIT least(greatest(coalesce(max_rows, 20), 1), 100);
END;
$$;

CREATE OR REPLACE FUNCTION public.support_analytics_summary(window_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid            uuid := auth.uid();
  v_role           text;
  v_status         text;
  v_window         integer := least(greatest(coalesce(window_days, 30), 1), 365);
  v_since          timestamptz := now() - make_interval(days => v_window);
  v_open_total     integer;
  v_resolved_window integer;
  v_closed_window  integer;
  v_unassigned_open integer;
  v_urgent_open    integer;
  v_avg_first      numeric;
  v_avg_resolution numeric;
  v_by_status      jsonb;
  v_by_priority    jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  SELECT role, status INTO v_role, v_status
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'consultant') OR v_status <> 'active' THEN
    RAISE EXCEPTION 'active admin or consultant role required';
  END IF;

  SELECT count(*) FILTER (WHERE status NOT IN ('resolved', 'closed'))
    INTO v_open_total
    FROM public.support_tickets;

  SELECT count(*) INTO v_resolved_window
    FROM public.support_tickets
    WHERE status = 'resolved' AND updated_at >= v_since;

  SELECT count(*) INTO v_closed_window
    FROM public.support_tickets
    WHERE status = 'closed' AND updated_at >= v_since;

  SELECT count(*) INTO v_unassigned_open
    FROM public.support_tickets
    WHERE assignee_id IS NULL AND status NOT IN ('resolved', 'closed');

  SELECT count(*) INTO v_urgent_open
    FROM public.support_tickets
    WHERE priority = 'urgent' AND status NOT IN ('resolved', 'closed');

  SELECT avg(extract(epoch FROM (mfirst.first_at - t.created_at)))
    INTO v_avg_first
    FROM public.support_tickets t
    JOIN LATERAL (
      SELECT min(m.created_at) AS first_at
      FROM public.support_messages m
      WHERE m.ticket_id = t.id
        AND m.author_role = 'consultant'
        AND m.internal = false
    ) mfirst ON mfirst.first_at IS NOT NULL
    WHERE t.created_at >= v_since;

  SELECT avg(extract(epoch FROM (t.updated_at - t.created_at)))
    INTO v_avg_resolution
    FROM public.support_tickets t
    WHERE t.status IN ('resolved', 'closed')
      AND t.updated_at >= v_since;

  SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
    INTO v_by_status
    FROM (
      SELECT status, count(*) AS n
      FROM public.support_tickets
      GROUP BY status
    ) s;

  SELECT coalesce(jsonb_object_agg(priority, n), '{}'::jsonb)
    INTO v_by_priority
    FROM (
      SELECT priority, count(*) AS n
      FROM public.support_tickets
      WHERE status NOT IN ('resolved', 'closed')
      GROUP BY priority
    ) p;

  RETURN jsonb_build_object(
    'open_total', v_open_total,
    'resolved_window', v_resolved_window,
    'closed_window', v_closed_window,
    'unassigned_open', v_unassigned_open,
    'urgent_open', v_urgent_open,
    'avg_first_response_secs', v_avg_first,
    'avg_resolution_secs', v_avg_resolution,
    'by_status', v_by_status,
    'by_priority', v_by_priority,
    'window_days', v_window
  );
END;
$$;

-- Block non-staff edits to support_tickets staff columns or reopening closed tickets
CREATE OR REPLACE FUNCTION public.guard_support_ticket_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') = 'service_role'
     OR coalesce(public.is_admin(), false)
     OR coalesce(public.is_consultant(), false) THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Ticket owner cannot be changed';
  END IF;

  IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id THEN
    RAISE EXCEPTION 'Only support staff can change ticket assignee';
  END IF;

  IF NEW.priority IS DISTINCT FROM OLD.priority THEN
    RAISE EXCEPTION 'Only support staff can change ticket priority';
  END IF;

  IF NEW.source IS DISTINCT FROM OLD.source THEN
    RAISE EXCEPTION 'Ticket source cannot be changed';
  END IF;

  IF OLD.status = 'closed' AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Closed tickets cannot be reopened by users';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_support_ticket_updates ON public.support_tickets;
CREATE TRIGGER trg_guard_support_ticket_updates
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_support_ticket_updates();

-- Tighten agent_upgrade_requests insert policy
DROP POLICY IF EXISTS "Users can submit upgrade requests" ON public.agent_upgrade_requests;
CREATE POLICY "Users can submit upgrade requests"
  ON public.agent_upgrade_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND reviewed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.status = 'active'
        AND p.role = 'user'
    )
  );

-- ----------------------------------------------------------------------------
-- 5. Hot composite indexes & mailbox deduplication unique index (idempotent)
-- ----------------------------------------------------------------------------

-- transactions
CREATE INDEX IF NOT EXISTS idx_transactions_type_status_created
  ON public.transactions (type, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_type_status_created
  ON public.transactions (user_id, type, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_deposit_txid
  ON public.transactions ((lower(trim(meta->>'transaction_id'))))
  WHERE type = 'deposit' AND status <> 'rejected' AND meta ? 'transaction_id';

-- task_submissions
CREATE INDEX IF NOT EXISTS idx_submissions_status_submitted
  ON public.task_submissions (status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_task_status_submitted
  ON public.task_submissions (task_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_user_status_submitted
  ON public.task_submissions (user_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_user_task
  ON public.task_submissions (user_id, task_id);

-- tasks
CREATE INDEX IF NOT EXISTS idx_tasks_available_feed
  ON public.tasks (created_at DESC)
  WHERE status = 'available' AND slots_available > 0;

CREATE INDEX IF NOT EXISTS idx_tasks_status_expires
  ON public.tasks (status, expires_at)
  WHERE expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_creator_status_created
  ON public.tasks (created_by, status, created_at DESC);

-- profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role_status_created
  ON public.profiles (role, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_kyc_pending
  ON public.profiles (role, kyc_submitted_at DESC)
  WHERE kyc_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_profiles_lower_email
  ON public.profiles (lower(email));

-- audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at
  ON public.audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_target
  ON public.audit_log (target_table, target_id, created_at DESC);

-- support_tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_status_last_msg
  ON public.support_tickets (status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_updated
  ON public.support_tickets (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_priority_open
  ON public.support_tickets (priority, last_message_at DESC)
  WHERE status NOT IN ('resolved', 'closed');

-- support_messages
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket_role_internal
  ON public.support_messages (ticket_id, author_role, internal, created_at);

CREATE INDEX IF NOT EXISTS idx_support_messages_attachment_path
  ON public.support_messages (attachment_path)
  WHERE attachment_path IS NOT NULL;

-- announcements
CREATE INDEX IF NOT EXISTS idx_announcements_active_created
  ON public.announcements (active, expires_at, created_at DESC);

-- agent_upgrade_requests
CREATE INDEX IF NOT EXISTS idx_agent_upgrade_requests_status_created
  ON public.agent_upgrade_requests (status, created_at DESC);

-- event_claims
CREATE INDEX IF NOT EXISTS idx_event_claims_status_claimed
  ON public.event_claims (status, claimed_at DESC);

-- contact_messages
CREATE INDEX IF NOT EXISTS idx_contact_messages_lower_email
  ON public.contact_messages (lower(email), created_at DESC);

-- blog_subscribers
CREATE INDEX IF NOT EXISTS idx_blog_subscribers_source_status
  ON public.blog_subscribers (source, status, subscribed_at DESC);

-- Deduplicate any pre-existing duplicate provider_message_id rows before creating the unique index
WITH ranked_dupes AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY recipient_email, provider_message_id
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM public.mailbox_messages
  WHERE provider_message_id IS NOT NULL
)
UPDATE public.mailbox_messages m
SET provider_message_id = NULL
FROM ranked_dupes r
WHERE m.id = r.id
  AND r.rn > 1;

-- mailbox_messages partial unique dedupe index
CREATE UNIQUE INDEX IF NOT EXISTS idx_mailbox_messages_dedupe
  ON public.mailbox_messages (recipient_email, provider_message_id)
  WHERE provider_message_id IS NOT NULL;
