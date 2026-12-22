-- ============================================================================
-- P0 Financial Integrity, Role Helper & RLS Hardening Migration
-- Timestamp: 20260724120000
--
-- Idempotent forward migration hardening:
--   1. Active-status role helpers (is_admin, is_consultant, is_super_admin)
--      with fail-closed Super Admin lookup (no hardcoded Test@admin.com).
--   2. guard_profile_sensitive_updates() Super Admin immutability even under
--      bypass_profile_guard, plus normal-admin field/role restrictions.
--   3. Strict auth.uid() caller binding & escrowed-slot enforcement on
--      approve_submission, agent_approve_submission, agent_reject_submission.
--   4. Task update guardrails, active-owner update RLS, bypass_task_guard on
--      all 6 task-mutating RPCs, and atomic pending-submission rejection on
--      archive_task / auto_expire_tasks before escrow refund.
--   5. Lock down direct client INSERT/UPDATE on transactions & task_submissions;
--      allow user + agent in submit_task_proof_atomic, guard_task_submission_integrity,
--      and claim_event_prize; make approved submissions unconditionally terminal.
--   6. Attach missing BEFORE INSERT triggers trg_guard_task_budget_integrity
--      and trg_guard_task_submission_integrity.
--   7. Fix request_kyc_review & request_account_deletion, drop overbroad
--      profile policies, expose minimal task_review_submitters view, revoke
--      public/authenticated execute on increment_wallet_usd, bind actor_id in
--      admin RPCs & audit_log RLS, and audit deposit/withdrawal RPCs.
--
-- Rollback notes:
--   All functions, triggers, views, and policies can be reverted to their
--   prior definitions from migrations 20260502120000..20260723120000.
--   No destructive data drops or column removals are performed.
-- ============================================================================

-- Ensure kyc_reviewed_at exists so profile guard covers it cleanly.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS kyc_reviewed_at timestamptz;

-- ----------------------------------------------------------------------------
-- 1. Active-status role helpers (SET row_security = off, fail-closed Super Admin)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_consultant()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'consultant'
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.platform_settings s ON s.key = 'superAdminEmail'
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.status = 'active'
      AND nullif(trim(s.value), '') IS NOT NULL
      AND lower(p.email) = lower(trim(s.value))
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id uuid, new_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_email text;
  v_super_email  text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin access required';
  END IF;

  IF new_role NOT IN ('user', 'agent', 'admin') THEN
    RAISE EXCEPTION 'Invalid role: %', new_role;
  END IF;

  SELECT lower(nullif(trim(value), ''))
  INTO v_super_email
  FROM public.platform_settings
  WHERE key = 'superAdminEmail';

  IF v_super_email IS NULL THEN
    RAISE EXCEPTION 'Super Admin identity is not configured';
  END IF;

  SELECT email INTO v_target_email
  FROM public.profiles
  WHERE id = target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % not found', target_user_id;
  END IF;

  IF lower(coalesce(v_target_email, '')) = v_super_email AND new_role <> 'admin' THEN
    RAISE EXCEPTION 'Super Admin cannot be demoted';
  END IF;

  UPDATE public.profiles
  SET role = new_role,
      updated_at = now()
  WHERE id = target_user_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'admin_set_user_role',
    'profiles',
    target_user_id,
    jsonb_build_object('new_role', new_role)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_user_access(
  p_user_id uuid,
  p_status text DEFAULT NULL::text,
  p_withdrawals_disabled boolean DEFAULT NULL::boolean,
  p_tasks_disabled boolean DEFAULT NULL::boolean,
  p_note text DEFAULT NULL::text,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller         uuid := auth.uid();
  v_target         public.profiles%rowtype;
  v_actor_is_super boolean;
  v_super_email    text;
BEGIN
  IF v_caller IS NULL OR (p_admin_id IS NOT NULL AND p_admin_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT coalesce(public.is_super_admin(), false) INTO v_actor_is_super;

  SELECT lower(nullif(trim(value), ''))
  INTO v_super_email
  FROM public.platform_settings
  WHERE key = 'superAdminEmail';

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % not found', p_user_id;
  END IF;

  IF v_target.role = 'admin' AND NOT v_actor_is_super THEN
    RAISE EXCEPTION 'Super Admin access required';
  END IF;

  IF v_super_email IS NOT NULL AND lower(coalesce(v_target.email, '')) = v_super_email THEN
    RAISE EXCEPTION 'Super Admin cannot be restricted';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'Invalid status: %', p_status;
  END IF;

  UPDATE public.profiles
  SET status = coalesce(p_status, status),
      withdrawals_disabled = coalesce(p_withdrawals_disabled, withdrawals_disabled),
      tasks_disabled = coalesce(p_tasks_disabled, tasks_disabled),
      access_restriction_note = p_note,
      access_restricted_at = CASE
        WHEN p_status IS NOT NULL OR p_withdrawals_disabled IS NOT NULL OR p_tasks_disabled IS NOT NULL THEN now()
        ELSE access_restricted_at
      END,
      access_restricted_by = CASE
        WHEN p_status IS NOT NULL OR p_withdrawals_disabled IS NOT NULL OR p_tasks_disabled IS NOT NULL THEN v_caller
        ELSE access_restricted_by
      END,
      updated_at = now()
  WHERE id = p_user_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
    'user_access_update',
    'profiles',
    p_user_id,
    jsonb_build_object(
      'status', p_status,
      'withdrawals_disabled', p_withdrawals_disabled,
      'tasks_disabled', p_tasks_disabled,
      'note', p_note
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Harden guard_profile_sensitive_updates()
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_profile_sensitive_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role        text := coalesce(auth.role(), '');
  v_bypass          text := current_setting('taskscare.bypass_profile_guard', true);
  v_actor_admin     boolean := coalesce(public.is_admin(), false);
  v_actor_super     boolean := coalesce(public.is_super_admin(), false);
  v_super_email     text;
  v_target_is_super boolean := false;
BEGIN
  -- Trusted service-role backend contexts pass through.
  IF v_jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT lower(nullif(trim(value), ''))
  INTO v_super_email
  FROM public.platform_settings
  WHERE key = 'superAdminEmail';

  IF v_super_email IS NOT NULL THEN
    v_target_is_super :=
      lower(coalesce(OLD.email, '')) = v_super_email
      OR lower(coalesce(NEW.email, '')) = v_super_email;
  END IF;

  -- Super Admin identity/role/status/restriction lock is NEVER bypassed by
  -- taskscare.bypass_profile_guard for non-service_role callers.
  IF v_target_is_super THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.withdrawals_disabled IS DISTINCT FROM OLD.withdrawals_disabled
       OR NEW.tasks_disabled IS DISTINCT FROM OLD.tasks_disabled
       OR NEW.access_restriction_note IS DISTINCT FROM OLD.access_restriction_note
       OR NEW.access_restricted_at IS DISTINCT FROM OLD.access_restricted_at
       OR NEW.access_restricted_by IS DISTINCT FROM OLD.access_restricted_by THEN
      RAISE EXCEPTION 'Super admin profile is locked';
    END IF;
  END IF;

  -- Trusted SECURITY DEFINER RPCs may opt in (e.g., L1/L2/L3 referral
  -- commission credits during submission approval, wallet/escrow updates,
  -- self-service KYC/deletion, agent upgrade). Super Admin identity/status/
  -- restriction fields above remain immutable even under bypass.
  IF v_bypass = 'on' THEN
    RETURN NEW;
  END IF;

  IF v_target_is_super AND NOT v_actor_super THEN
    RAISE EXCEPTION 'Super admin profile is locked';
  END IF;

  IF v_actor_super THEN
    RETURN NEW;
  END IF;

  IF OLD.role = 'admin' OR NEW.role = 'admin' THEN
    RAISE EXCEPTION 'Super admin access required for admin profile changes';
  END IF;

  IF (OLD.role = 'consultant' OR NEW.role = 'consultant')
     AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Super admin access required for consultant role changes';
  END IF;

  IF NEW.wallet_usd IS DISTINCT FROM OLD.wallet_usd
     OR NEW.wallet_bdt IS DISTINCT FROM OLD.wallet_bdt THEN
    RAISE EXCEPTION 'Use wallet adjustment workflows for wallet changes';
  END IF;

  -- Immutable identity & referral lineage fields cannot be mutated by normal
  -- admins or self-service updates.
  IF NEW.email IS DISTINCT FROM OLD.email
     OR NEW.referral_code IS DISTINCT FROM OLD.referral_code
     OR NEW.referred_by IS DISTINCT FROM OLD.referred_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Protected profile fields cannot be changed directly';
  END IF;

  IF NOT v_actor_admin THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Admin approval is required to change account role';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.withdrawals_disabled IS DISTINCT FROM OLD.withdrawals_disabled
       OR NEW.tasks_disabled IS DISTINCT FROM OLD.tasks_disabled
       OR NEW.access_restriction_note IS DISTINCT FROM OLD.access_restriction_note
       OR NEW.access_restricted_at IS DISTINCT FROM OLD.access_restricted_at
       OR NEW.access_restricted_by IS DISTINCT FROM OLD.access_restricted_by THEN
      RAISE EXCEPTION 'Admin approval is required to change access controls';
    END IF;

    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
       OR NEW.kyc_rejection_reason IS DISTINCT FROM OLD.kyc_rejection_reason
       OR NEW.kyc_submitted_at IS DISTINCT FROM OLD.kyc_submitted_at
       OR NEW.kyc_reviewed_at IS DISTINCT FROM OLD.kyc_reviewed_at THEN
      RAISE EXCEPTION 'Admin approval is required to change KYC status';
    END IF;

    IF NEW.kyc_nid_url IS DISTINCT FROM OLD.kyc_nid_url
       OR NEW.kyc_selfie_url IS DISTINCT FROM OLD.kyc_selfie_url THEN
      IF OLD.kyc_status = 'approved' THEN
        RAISE EXCEPTION 'Cannot modify KYC documents after approval';
      END IF;

      IF NEW.kyc_nid_url IS DISTINCT FROM OLD.kyc_nid_url
         AND NEW.kyc_nid_url IS NOT NULL
         AND NEW.kyc_nid_url <> '' THEN
        IF left(NEW.kyc_nid_url, length(OLD.id::text || '/')) <> OLD.id::text || '/'
           OR length(NEW.kyc_nid_url) <= length(OLD.id::text || '/')
           OR position('..' in NEW.kyc_nid_url) > 0
           OR position('://' in NEW.kyc_nid_url) > 0 THEN
          RAISE EXCEPTION 'Invalid KYC document storage path';
        END IF;
      END IF;

      IF NEW.kyc_selfie_url IS DISTINCT FROM OLD.kyc_selfie_url
         AND NEW.kyc_selfie_url IS NOT NULL
         AND NEW.kyc_selfie_url <> '' THEN
        IF left(NEW.kyc_selfie_url, length(OLD.id::text || '/')) <> OLD.id::text || '/'
           OR length(NEW.kyc_selfie_url) <= length(OLD.id::text || '/')
           OR position('..' in NEW.kyc_selfie_url) > 0
           OR position('://' in NEW.kyc_selfie_url) > 0 THEN
          RAISE EXCEPTION 'Invalid KYC document storage path';
        END IF;
      END IF;
    END IF;

    IF NEW.level IS DISTINCT FROM OLD.level THEN
      RAISE EXCEPTION 'Protected profile fields cannot be changed directly';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Submission approval / rejection RPCs (exact signatures, strict auth.uid(),
--    escrowed-slot enforcement, bypass flags)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.agent_approve_submission(
  p_submission_id uuid,
  p_agent_id uuid DEFAULT auth.uid()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller                uuid := auth.uid();
  v_task_id               uuid;
  v_sub                   record;
  v_task                  record;
  v_caller_role           text;
  v_caller_status         text;
  v_caller_tasks_disabled boolean;
  v_l1_pct                numeric;
  v_l2_pct                numeric;
  v_l3_pct                numeric;
  v_referral_on           boolean;
  v_level2_on             boolean;
  v_level3_on             boolean;
  v_ref                   record;
  v_commission            numeric;
BEGIN
  IF v_caller IS NULL OR (p_agent_id IS NOT NULL AND p_agent_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT role, status, tasks_disabled
  INTO v_caller_role, v_caller_status, v_caller_tasks_disabled
  FROM public.profiles
  WHERE id = v_caller;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caller profile not found';
  END IF;
  IF v_caller_role <> 'agent' THEN
    RAISE EXCEPTION 'Agent access required';
  END IF;
  IF v_caller_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;
  IF coalesce(v_caller_tasks_disabled, false) THEN
    RAISE EXCEPTION 'Task management is disabled for this account';
  END IF;

  -- Lock tasks BEFORE task_submissions (consistent with archive_task & auto_expire_tasks)
  -- to eliminate lock-order deadlocks.
  SELECT task_id INTO v_task_id
  FROM public.task_submissions
  WHERE id = p_submission_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = v_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', v_task_id;
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;
  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Submission % is already %', p_submission_id, v_sub.status;
  END IF;
  IF v_sub.reward_usd IS NULL OR v_sub.reward_usd <= 0 THEN
    RAISE EXCEPTION 'Submission has invalid reward amount';
  END IF;
  IF v_task.created_by <> v_caller THEN
    RAISE EXCEPTION 'You can only review submissions on tasks you created';
  END IF;
  IF v_sub.user_id = v_task.created_by THEN
    RAISE EXCEPTION 'Task creator cannot be the submitter';
  END IF;
  IF v_sub.reward_usd > v_task.reward_usd THEN
    RAISE EXCEPTION 'Submission reward exceeds task reward';
  END IF;
  IF v_task.status NOT IN ('available', 'paused') OR coalesce(v_task.slots_available, 0) <= 0 THEN
    RAISE EXCEPTION 'No escrowed slots remaining on task';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  UPDATE public.task_submissions
  SET status = 'approved',
      reviewed_at = now()
  WHERE id = p_submission_id;

  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  UPDATE public.profiles
  SET wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  WHERE id = v_sub.user_id;

  INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
  VALUES (
    v_sub.user_id,
    'earning',
    v_sub.reward_usd,
    'completed',
    'Task submission approved',
    jsonb_build_object(
      'submission_id', p_submission_id,
      'task_id', v_sub.task_id,
      'agent_id', v_caller
    )
  );

  UPDATE public.tasks
  SET slots_available = greatest(slots_available - 1, 0),
      status = CASE
        WHEN slots_available - 1 <= 0 THEN 'expired'
        ELSE status
      END
  WHERE id = v_sub.task_id;

  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);

  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level1_pct'), 20) INTO v_l1_pct;
  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level2_pct'), 5) INTO v_l2_pct;
  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level3_pct'), 2) INTO v_l3_pct;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_enabled'), true) INTO v_referral_on;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_level2_enabled'), true) INTO v_level2_on;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_level3_enabled'), true) INTO v_level3_on;

  IF v_referral_on THEN
    FOR v_ref IN
      SELECT r.referrer_id, r.level
      FROM public.referrals r
      WHERE r.user_id = v_sub.user_id
        AND r.level BETWEEN 1 AND 3
    LOOP
      v_commission := CASE
        WHEN v_ref.level = 1 THEN v_sub.reward_usd * (v_l1_pct / 100)
        WHEN v_ref.level = 2 AND v_level2_on THEN v_sub.reward_usd * (v_l2_pct / 100)
        WHEN v_ref.level = 3 AND v_level3_on THEN v_sub.reward_usd * (v_l3_pct / 100)
        ELSE 0
      END;

      IF v_commission > 0 THEN
        UPDATE public.profiles
        SET wallet_usd = wallet_usd + v_commission,
            updated_at = now()
        WHERE id = v_ref.referrer_id;

        INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
        VALUES (
          v_ref.referrer_id,
          'commission',
          v_commission,
          'completed',
          format('L%s referral commission', v_ref.level),
          jsonb_build_object(
            'from_user_id', v_sub.user_id,
            'submission_id', p_submission_id,
            'level', v_ref.level,
            'rate_pct', CASE v_ref.level WHEN 1 THEN v_l1_pct WHEN 2 THEN v_l2_pct ELSE v_l3_pct END
          )
        );
      END IF;
    END LOOP;
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
    'agent_approve_submission',
    'task_submissions',
    p_submission_id,
    jsonb_build_object(
      'user_id', v_sub.user_id,
      'task_id', v_sub.task_id,
      'reward_usd', v_sub.reward_usd
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.agent_reject_submission(
  p_submission_id uuid,
  p_reason text,
  p_agent_id uuid DEFAULT auth.uid()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller        uuid := auth.uid();
  v_sub           record;
  v_task          record;
  v_caller_role   text;
  v_caller_status text;
  v_reason        text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF v_caller IS NULL OR (p_agent_id IS NOT NULL AND p_agent_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF v_reason IS NULL THEN
    RAISE EXCEPTION 'Rejection reason is required';
  END IF;
  IF length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT role, status INTO v_caller_role, v_caller_status
  FROM public.profiles
  WHERE id = v_caller;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caller profile not found';
  END IF;
  IF v_caller_role <> 'agent' THEN
    RAISE EXCEPTION 'Agent access required';
  END IF;
  IF v_caller_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;
  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Submission % is already %', p_submission_id, v_sub.status;
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = v_sub.task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', v_sub.task_id;
  END IF;
  IF v_task.created_by <> v_caller THEN
    RAISE EXCEPTION 'You can only review submissions on tasks you created';
  END IF;

  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  UPDATE public.task_submissions
  SET status           = 'rejected',
      rejection_reason = v_reason,
      reviewed_at      = now()
  WHERE id = p_submission_id;

  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
    'agent_reject_submission',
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

CREATE OR REPLACE FUNCTION public.approve_submission(
  p_submission_id uuid,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller      uuid := auth.uid();
  v_task_id     uuid;
  v_sub         record;
  v_task        record;
  v_l1_pct      numeric;
  v_l2_pct      numeric;
  v_l3_pct      numeric;
  v_referral_on boolean;
  v_level2_on   boolean;
  v_level3_on   boolean;
  v_ref         record;
  v_commission  numeric;
BEGIN
  IF v_caller IS NULL OR (p_admin_id IS NOT NULL AND p_admin_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Lock tasks BEFORE task_submissions (consistent with archive_task & auto_expire_tasks)
  -- to eliminate lock-order deadlocks.
  SELECT task_id INTO v_task_id
  FROM public.task_submissions
  WHERE id = p_submission_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = v_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', v_task_id;
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;
  IF v_sub.status NOT IN ('pending', 'flagged') THEN
    RAISE EXCEPTION 'Submission % is already %', p_submission_id, v_sub.status;
  END IF;
  IF v_sub.reward_usd IS NULL OR v_sub.reward_usd <= 0 THEN
    RAISE EXCEPTION 'Submission has invalid reward amount';
  END IF;
  IF v_sub.user_id = v_task.created_by THEN
    RAISE EXCEPTION 'Task creator cannot be the submitter';
  END IF;
  IF v_sub.reward_usd > v_task.reward_usd THEN
    RAISE EXCEPTION 'Submission reward exceeds task reward';
  END IF;
  IF v_task.status NOT IN ('available', 'paused') OR coalesce(v_task.slots_available, 0) <= 0 THEN
    RAISE EXCEPTION 'No escrowed slots remaining on task';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  UPDATE public.task_submissions
  SET status = 'approved',
      reviewed_at = now()
  WHERE id = p_submission_id;

  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  UPDATE public.profiles
  SET wallet_usd = wallet_usd + v_sub.reward_usd,
      updated_at = now()
  WHERE id = v_sub.user_id;

  INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
  VALUES (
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

  UPDATE public.tasks
  SET slots_available = greatest(slots_available - 1, 0),
      status = CASE
        WHEN slots_available - 1 <= 0 THEN 'expired'
        ELSE status
      END
  WHERE id = v_sub.task_id;

  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);

  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level1_pct'), 20) INTO v_l1_pct;
  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level2_pct'), 5) INTO v_l2_pct;
  SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' THEN value::numeric END FROM public.platform_settings WHERE key = 'referral_level3_pct'), 2) INTO v_l3_pct;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_enabled'), true) INTO v_referral_on;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_level2_enabled'), true) INTO v_level2_on;
  SELECT coalesce((SELECT CASE WHEN lower(value) IN ('true', 'false') THEN value::boolean END FROM public.platform_settings WHERE key = 'referral_level3_enabled'), true) INTO v_level3_on;

  IF v_referral_on THEN
    FOR v_ref IN
      SELECT r.referrer_id, r.level
      FROM public.referrals r
      WHERE r.user_id = v_sub.user_id
        AND r.level BETWEEN 1 AND 3
    LOOP
      v_commission := CASE
        WHEN v_ref.level = 1 THEN v_sub.reward_usd * (v_l1_pct / 100)
        WHEN v_ref.level = 2 AND v_level2_on THEN v_sub.reward_usd * (v_l2_pct / 100)
        WHEN v_ref.level = 3 AND v_level3_on THEN v_sub.reward_usd * (v_l3_pct / 100)
        ELSE 0
      END;

      IF v_commission > 0 THEN
        UPDATE public.profiles
        SET wallet_usd = wallet_usd + v_commission,
            updated_at = now()
        WHERE id = v_ref.referrer_id;

        INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
        VALUES (
          v_ref.referrer_id,
          'commission',
          v_commission,
          'completed',
          format('L%s referral commission', v_ref.level),
          jsonb_build_object(
            'from_user_id', v_sub.user_id,
            'submission_id', p_submission_id,
            'level', v_ref.level,
            'rate_pct', CASE v_ref.level WHEN 1 THEN v_l1_pct WHEN 2 THEN v_l2_pct ELSE v_l3_pct END
          )
        );
      END IF;
    END LOOP;
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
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
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Harden guard_task_updates(), tasks_update_owner, and task-mutating RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_task_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_admin     boolean := coalesce(public.is_admin(), false);
  v_jwt_role        text := coalesce(auth.role(), '');
  v_bypass          text := current_setting('taskscare.bypass_task_guard', true);
  v_has_submissions boolean;
BEGIN
  IF v_jwt_role = 'service_role' OR v_bypass = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Task creator cannot be changed';
  END IF;

  IF NOT v_actor_admin THEN
    IF NEW.reward_usd IS DISTINCT FROM OLD.reward_usd THEN
      RAISE EXCEPTION 'Task reward cannot be changed directly';
    END IF;

    IF NEW.total_slots IS DISTINCT FROM OLD.total_slots THEN
      RAISE EXCEPTION 'Total slots cannot be changed directly';
    END IF;

    IF NEW.slots_available IS DISTINCT FROM OLD.slots_available THEN
      RAISE EXCEPTION 'Available slots cannot be changed directly';
    END IF;

    IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
      RAISE EXCEPTION 'Task expiry cannot be changed directly';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'available' AND NEW.status = 'paused')
        OR (OLD.status = 'paused' AND NEW.status = 'available')
      ) THEN
        RAISE EXCEPTION 'Direct status transition from % to % is not allowed', OLD.status, NEW.status;
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- Admin direct updates still maintain slot and reward invariants.
  IF NEW.slots_available IS DISTINCT FROM OLD.slots_available
     AND (NEW.slots_available < 0 OR NEW.slots_available > NEW.total_slots) THEN
    RAISE EXCEPTION 'slots_available must be between 0 and total_slots';
  END IF;

  IF NEW.reward_usd IS DISTINCT FROM OLD.reward_usd THEN
    SELECT EXISTS (
      SELECT 1 FROM public.task_submissions WHERE task_id = OLD.id
    ) INTO v_has_submissions;
    IF v_has_submissions THEN
      RAISE EXCEPTION 'Reward cannot be changed after submissions have been received';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "tasks_insert_owner_agent_active" ON public.tasks;

CREATE OR REPLACE FUNCTION public.gate_agent_task_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = NEW.created_by;

  IF v_role = 'agent' THEN
    NEW.status := 'pending_review';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gate_agent_task_review ON public.tasks;
CREATE TRIGGER trg_gate_agent_task_review
  BEFORE INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.gate_agent_task_review();

DROP POLICY IF EXISTS "tasks_update_owner" ON public.tasks;
CREATE POLICY "tasks_update_owner"
  ON public.tasks FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = created_by
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.status = 'active'
        AND coalesce(p.tasks_disabled, false) = false
    )
  )
  WITH CHECK (
    auth.uid() = created_by
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.status = 'active'
        AND coalesce(p.tasks_disabled, false) = false
    )
  );

CREATE OR REPLACE FUNCTION public.archive_task(p_task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller         uuid := auth.uid();
  v_is_admin       boolean := coalesce(public.is_admin(), false);
  v_caller_status  text;
  v_task           record;
  v_creator_role   text;
  v_refund         numeric := 0;
  v_rejected_count integer := 0;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', p_task_id;
  END IF;

  IF NOT v_is_admin THEN
    IF v_task.created_by <> v_caller THEN
      RAISE EXCEPTION 'Only the task creator or an admin can archive a task';
    END IF;

    SELECT status INTO v_caller_status
    FROM public.profiles
    WHERE id = v_caller;

    IF v_caller_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'Account is not active';
    END IF;
  END IF;

  IF v_task.status IN ('expired', 'rejected') THEN
    -- Already closed; idempotent return without re-refunding.
    RETURN;
  END IF;

  SELECT role INTO v_creator_role
  FROM public.profiles
  WHERE id = v_task.created_by;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  -- Atomically reject remaining pending/flagged submissions before refunding escrow.
  UPDATE public.task_submissions
  SET status = 'rejected',
      rejection_reason = 'Task archived',
      reviewed_at = now()
  WHERE task_id = p_task_id
    AND status IN ('pending', 'flagged');
  GET DIAGNOSTICS v_rejected_count = ROW_COUNT;

  -- Refund the unspent portion (remaining slots * reward) for agent campaigns.
  IF v_creator_role = 'agent' AND coalesce(v_task.slots_available, 0) > 0 THEN
    v_refund := v_task.slots_available * v_task.reward_usd;

    UPDATE public.profiles
    SET wallet_usd = wallet_usd + v_refund,
        updated_at = now()
    WHERE id = v_task.created_by;

    INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
    VALUES (
      v_task.created_by,
      'adjustment',
      v_refund,
      'completed',
      'Task campaign budget refund (archive)',
      jsonb_build_object(
        'adjust_type',    'credit',
        'kind',           'task_budget_refund',
        'task_id',        v_task.id,
        'slots_refunded', v_task.slots_available
      )
    );
  END IF;

  UPDATE public.tasks
  SET slots_available = 0,
      status = 'expired'
  WHERE id = p_task_id;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
    'archive_task',
    'tasks',
    p_task_id,
    jsonb_build_object(
      'previous_status',        v_task.status,
      'refunded_usd',           coalesce(v_refund, 0),
      'rejected_pending_count', v_rejected_count
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_expire_tasks()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count          integer := 0;
  v_rejected_total integer := 0;
  v_rejected_task  integer := 0;
  v_task           record;
  v_creator_role   text;
  v_refund         numeric;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'on', true);

  FOR v_task IN
    SELECT id, created_by, reward_usd, slots_available
    FROM public.tasks
    WHERE status IN ('available', 'paused')
      AND expires_at IS NOT NULL
      AND expires_at <= now()
    FOR UPDATE
  LOOP
    -- Atomically reject remaining pending/flagged submissions before refunding escrow.
    UPDATE public.task_submissions
    SET status = 'rejected',
        rejection_reason = 'Task expired',
        reviewed_at = now()
    WHERE task_id = v_task.id
      AND status IN ('pending', 'flagged');
    GET DIAGNOSTICS v_rejected_task = ROW_COUNT;
    v_rejected_total := v_rejected_total + v_rejected_task;

    SELECT role INTO v_creator_role
    FROM public.profiles
    WHERE id = v_task.created_by;

    IF v_creator_role = 'agent' AND coalesce(v_task.slots_available, 0) > 0 THEN
      v_refund := v_task.slots_available * v_task.reward_usd;

      UPDATE public.profiles
      SET wallet_usd = wallet_usd + v_refund,
          updated_at = now()
      WHERE id = v_task.created_by;

      INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
      VALUES (
        v_task.created_by,
        'adjustment',
        v_refund,
        'completed',
        'Task campaign budget refund (expired)',
        jsonb_build_object(
          'adjust_type',    'credit',
          'kind',           'task_budget_refund',
          'task_id',        v_task.id,
          'slots_refunded', v_task.slots_available
        )
      );
    END IF;

    UPDATE public.tasks
    SET status = 'expired',
        slots_available = 0
    WHERE id = v_task.id;

    v_count := v_count + 1;
  END LOOP;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);
  PERFORM set_config('taskscare.bypass_submission_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, details)
  VALUES (
    auth.uid(),
    'auto_expire_tasks',
    'tasks',
    jsonb_build_object(
      'expired_count',          v_count,
      'rejected_pending_count', v_rejected_total
    )
  );

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_task_publish(p_task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', p_task_id;
  END IF;

  IF v_task.status <> 'pending_review' THEN
    RAISE EXCEPTION 'Task is not pending review (status=%)', v_task.status;
  END IF;

  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);

  UPDATE public.tasks
  SET status = 'available'
  WHERE id = p_task_id;

  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'approve_task_publish',
    'tasks',
    p_task_id,
    jsonb_build_object('previous_status', v_task.status, 'task_title', v_task.title)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_task_review(p_task_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task         record;
  v_creator_role text;
  v_refund       numeric := 0;
  v_reason       text := nullif(trim(coalesce(p_reason, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF v_reason IS NULL THEN
    RAISE EXCEPTION 'Rejection reason is required';
  END IF;
  IF length(v_reason) > 1000 THEN
    RAISE EXCEPTION 'Rejection reason is too long';
  END IF;

  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', p_task_id;
  END IF;

  IF v_task.status <> 'pending_review' THEN
    RAISE EXCEPTION 'Task is not pending review (status=%)', v_task.status;
  END IF;

  SELECT role INTO v_creator_role
  FROM public.profiles
  WHERE id = v_task.created_by;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'on', true);

  IF v_creator_role = 'agent' AND coalesce(v_task.slots_available, 0) > 0 THEN
    v_refund := v_task.slots_available * v_task.reward_usd;

    UPDATE public.profiles
    SET wallet_usd = wallet_usd + v_refund,
        updated_at = now()
    WHERE id = v_task.created_by;

    INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
    VALUES (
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
  END IF;

  UPDATE public.tasks
  SET status = 'rejected',
      slots_available = 0
  WHERE id = p_task_id;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);
  PERFORM set_config('taskscare.bypass_task_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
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
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Lock down direct client INSERT/UPDATE on transactions & task_submissions;
--    align user+agent eligibility on submissions & event claims
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "transactions_insert_withdrawal_allowed" ON public.transactions;
DROP POLICY IF EXISTS "transactions_insert_admin" ON public.transactions;
DROP POLICY IF EXISTS "submissions_insert_self" ON public.task_submissions;

CREATE OR REPLACE FUNCTION public.submit_task_proof_atomic(
  p_task_id uuid,
  p_proof_url text DEFAULT NULL::text,
  p_note text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id               uuid := auth.uid();
  v_caller_role           text;
  v_caller_status         text;
  v_caller_tasks_disabled boolean;
  v_task                  record;
  v_note                  text := nullif(trim(coalesce(p_note, '')), '');
  v_proof                 text := nullif(trim(coalesce(p_proof_url, '')), '');
  v_sub_id                uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role, status, tasks_disabled
  INTO v_caller_role, v_caller_status, v_caller_tasks_disabled
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caller profile not found';
  END IF;
  IF v_caller_role NOT IN ('user', 'agent') THEN
    RAISE EXCEPTION 'Only worker accounts can submit task proofs';
  END IF;
  IF v_caller_status <> 'active' THEN
    RAISE EXCEPTION 'Your account is not active';
  END IF;
  IF coalesce(v_caller_tasks_disabled, false) THEN
    RAISE EXCEPTION 'Task picking is disabled for this account';
  END IF;

  IF v_note IS NOT NULL AND length(v_note) > 2000 THEN
    RAISE EXCEPTION 'Note is too long';
  END IF;
  IF v_proof IS NOT NULL AND length(v_proof) > 2048 THEN
    RAISE EXCEPTION 'Proof URL is too long';
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task % not found', p_task_id;
  END IF;

  IF v_task.status = 'pending_review' THEN
    RAISE EXCEPTION 'Task is awaiting admin approval and not yet open for submissions';
  END IF;
  IF v_task.status = 'rejected' THEN
    RAISE EXCEPTION 'Task was rejected by an admin';
  END IF;
  IF v_task.status <> 'available' THEN
    RAISE EXCEPTION 'Task is not accepting submissions (status=%)', v_task.status;
  END IF;
  IF v_task.slots_available IS NULL OR v_task.slots_available <= 0 THEN
    RAISE EXCEPTION 'Task has no remaining slots';
  END IF;
  IF v_task.expires_at IS NOT NULL AND v_task.expires_at <= now() THEN
    RAISE EXCEPTION 'Task has expired';
  END IF;
  IF v_task.created_by = v_user_id THEN
    RAISE EXCEPTION 'Task creators cannot submit on their own task';
  END IF;
  IF v_task.reward_usd IS NULL OR v_task.reward_usd <= 0 THEN
    RAISE EXCEPTION 'Task has invalid reward';
  END IF;

  INSERT INTO public.task_submissions (
    task_id, user_id, proof_url, note, reward_usd, status
  )
  VALUES (
    p_task_id,
    v_user_id,
    v_proof,
    v_note,
    v_task.reward_usd,
    'pending'
  )
  RETURNING id INTO v_sub_id;

  RETURN v_sub_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_task_submission_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role       text := coalesce(auth.role(), '');
  v_role           text;
  v_status         text;
  v_tasks_disabled boolean;
  v_task_status    text;
  v_reward         numeric;
  v_slots          integer;
  v_expires_at     timestamptz;
  v_existing_count integer;
  v_creator        uuid;
BEGIN
  IF v_jwt_role <> 'service_role' THEN
    NEW.status := 'pending';
    NEW.reviewed_at := NULL;
    NEW.rejection_reason := NULL;
  END IF;

  SELECT role, status, tasks_disabled
  INTO v_role, v_status, v_tasks_disabled
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  IF v_role NOT IN ('user', 'agent') THEN
    RAISE EXCEPTION 'Only worker accounts can submit task proofs';
  END IF;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Your account is not active';
  END IF;

  IF coalesce(v_tasks_disabled, false) THEN
    RAISE EXCEPTION 'Task submissions are disabled for this account';
  END IF;

  SELECT status, reward_usd, slots_available, expires_at, created_by
  INTO v_task_status, v_reward, v_slots, v_expires_at, v_creator
  FROM public.tasks
  WHERE id = NEW.task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF v_creator = NEW.user_id THEN
    RAISE EXCEPTION 'Task creators cannot submit on their own task';
  END IF;

  IF v_task_status <> 'available' THEN
    RAISE EXCEPTION 'Task is not available';
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    RAISE EXCEPTION 'Task has expired';
  END IF;

  IF coalesce(v_slots, 0) <= 0 THEN
    RAISE EXCEPTION 'No slots available for this task';
  END IF;

  IF v_reward IS NULL OR v_reward <= 0 THEN
    RAISE EXCEPTION 'Invalid reward amount';
  END IF;

  -- Defence-in-depth: always source reward from tasks row.
  NEW.reward_usd := v_reward;

  SELECT count(*) INTO v_existing_count
  FROM public.task_submissions
  WHERE task_id = NEW.task_id
    AND user_id = NEW.user_id
    AND status IN ('pending', 'approved');

  IF v_existing_count > 0 THEN
    RAISE EXCEPTION 'You already submitted this task';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_task_submission_status_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role text := coalesce(auth.role(), '');
  v_bypass   text := current_setting('taskscare.bypass_submission_guard', true);
BEGIN
  IF v_jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Approved submissions are unconditionally terminal for non-service_role.
  IF OLD.status = 'approved' THEN
    RAISE EXCEPTION 'Approved submissions are immutable';
  END IF;

  IF v_bypass = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.reward_usd IS DISTINCT FROM OLD.reward_usd
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.task_id IS DISTINCT FROM OLD.task_id THEN
    RAISE EXCEPTION 'Submission status and financial fields must be updated through review RPCs';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_event_prize(
  p_event_id uuid,
  p_shipping_name text,
  p_shipping_phone text,
  p_shipping_address text,
  p_shipping_city text,
  p_shipping_country text,
  p_shipping_notes text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id   uuid := auth.uid();
  v_event     record;
  v_caller    record;
  v_completed integer;
  v_existing  uuid;
  v_claim_id  uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role, status INTO v_caller
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_caller.role NOT IN ('user', 'agent') THEN
    RAISE EXCEPTION 'Only worker accounts can claim event prizes';
  END IF;
  IF v_caller.status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  IF length(coalesce(trim(p_shipping_name), '')) < 2 THEN
    RAISE EXCEPTION 'Shipping name is required';
  END IF;
  IF length(coalesce(trim(p_shipping_phone), '')) < 4 THEN
    RAISE EXCEPTION 'Shipping phone is required';
  END IF;
  IF length(coalesce(trim(p_shipping_address), '')) < 4 THEN
    RAISE EXCEPTION 'Shipping address is required';
  END IF;
  IF length(coalesce(trim(p_shipping_city), '')) < 2 THEN
    RAISE EXCEPTION 'Shipping city is required';
  END IF;
  IF length(coalesce(trim(p_shipping_country), '')) < 2 THEN
    RAISE EXCEPTION 'Shipping country is required';
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event % not found', p_event_id;
  END IF;
  IF NOT v_event.active THEN
    RAISE EXCEPTION 'This event is no longer active';
  END IF;

  SELECT id INTO v_existing
  FROM public.event_claims
  WHERE event_id = p_event_id
    AND user_id = v_user_id
    AND status <> 'rejected'
  LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'You have already claimed this prize';
  END IF;

  SELECT count(*) INTO v_completed
  FROM public.task_submissions
  WHERE user_id = v_user_id
    AND status = 'approved';

  IF v_completed < v_event.threshold_tasks THEN
    RAISE EXCEPTION 'You need % approved tasks to claim this prize (you have %)',
      v_event.threshold_tasks, v_completed;
  END IF;

  INSERT INTO public.event_claims (
    event_id, user_id, status,
    shipping_name, shipping_phone, shipping_address,
    shipping_city, shipping_country, shipping_notes
  )
  VALUES (
    p_event_id, v_user_id, 'pending',
    trim(p_shipping_name), trim(p_shipping_phone), trim(p_shipping_address),
    trim(p_shipping_city), trim(p_shipping_country), nullif(trim(coalesce(p_shipping_notes, '')), '')
  )
  RETURNING id INTO v_claim_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_user_id,
    'event_claim_create',
    'event_claims',
    v_claim_id,
    jsonb_build_object(
      'event_id', p_event_id,
      'event_title', v_event.title,
      'prize_name', v_event.prize_name,
      'threshold_tasks', v_event.threshold_tasks,
      'completed_tasks', v_completed
    )
  );

  RETURN v_claim_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Harden guard_task_budget_integrity() and attach missing INSERT triggers
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_task_budget_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role           text;
  v_status         text;
  v_tasks_disabled boolean;
  v_balance        numeric;
  v_budget         numeric;
BEGIN
  IF NEW.reward_usd IS NULL OR NEW.reward_usd <= 0 THEN
    RAISE EXCEPTION 'Task reward must be positive';
  END IF;

  IF NEW.total_slots IS NULL OR NEW.total_slots <= 0 THEN
    RAISE EXCEPTION 'Total slots must be positive';
  END IF;

  IF NEW.slots_available IS NULL OR NEW.slots_available < 0 OR NEW.slots_available > NEW.total_slots THEN
    RAISE EXCEPTION 'Invalid available slots';
  END IF;

  SELECT role, status, tasks_disabled, wallet_usd
  INTO v_role, v_status, v_tasks_disabled, v_balance
  FROM public.profiles
  WHERE id = NEW.created_by
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Creator profile not found';
  END IF;

  IF v_role NOT IN ('agent', 'admin') THEN
    RAISE EXCEPTION 'Only agents or admins can create tasks';
  END IF;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Task creator account is not active';
  END IF;

  IF coalesce(v_tasks_disabled, false) THEN
    RAISE EXCEPTION 'Task creation is disabled for this account';
  END IF;

  IF v_role = 'agent' THEN
    v_budget := NEW.reward_usd * NEW.total_slots;

    IF coalesce(v_balance, 0) < v_budget THEN
      RAISE EXCEPTION 'Insufficient agent balance to fund this task';
    END IF;

    PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

    UPDATE public.profiles
    SET wallet_usd = wallet_usd - v_budget,
        updated_at = now()
    WHERE id = NEW.created_by;

    PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

    INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
    VALUES (
      NEW.created_by,
      'adjustment',
      v_budget,
      'completed',
      'Task campaign budget reserved',
      jsonb_build_object(
        'adjust_type', 'debit',
        'kind',        'task_budget_reserved',
        'task_title',  NEW.title,
        'reward_usd',  NEW.reward_usd,
        'total_slots', NEW.total_slots
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_task_budget_integrity ON public.tasks;
CREATE TRIGGER trg_guard_task_budget_integrity
  BEFORE INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_task_budget_integrity();

DROP TRIGGER IF EXISTS trg_guard_task_submission_integrity ON public.task_submissions;
CREATE TRIGGER trg_guard_task_submission_integrity
  BEFORE INSERT ON public.task_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_task_submission_integrity();

-- ----------------------------------------------------------------------------
-- 7. Self-service RPC fixes, profile RLS cleanup, task_review_submitters view,
--    increment_wallet_usd revoke, admin actor binding & financial audit logs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.request_kyc_review(p_nid_url text, p_selfie_url text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid            uuid := auth.uid();
  v_prefix         text;
  v_nid            text := nullif(trim(coalesce(p_nid_url, '')), '');
  v_selfie         text := nullif(trim(coalesce(p_selfie_url, '')), '');
  v_role           text;
  v_account_status text;
  v_kyc_status     text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING errcode = '28000';
  END IF;

  IF v_nid IS NULL AND v_selfie IS NULL THEN
    RAISE EXCEPTION 'missing_documents' USING errcode = '22023';
  END IF;

  v_prefix := v_uid::text || '/';

  IF v_nid IS NOT NULL THEN
    IF length(v_nid) > 512
       OR v_nid ~* '^(https?://|data:)'
       OR position('..' in v_nid) > 0
       OR left(v_nid, length(v_prefix)) <> v_prefix
       OR length(v_nid) <= length(v_prefix) THEN
      RAISE EXCEPTION 'invalid_document_path' USING errcode = '22023';
    END IF;
  END IF;

  IF v_selfie IS NOT NULL THEN
    IF length(v_selfie) > 512
       OR v_selfie ~* '^(https?://|data:)'
       OR position('..' in v_selfie) > 0
       OR left(v_selfie, length(v_prefix)) <> v_prefix
       OR length(v_selfie) <= length(v_prefix) THEN
      RAISE EXCEPTION 'invalid_document_path' USING errcode = '22023';
    END IF;
  END IF;

  SELECT role, status, kyc_status
  INTO v_role, v_account_status, v_kyc_status
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found' USING errcode = '42704';
  END IF;

  IF v_account_status <> 'active' THEN
    RAISE EXCEPTION 'account_not_active' USING errcode = '42501';
  END IF;

  IF v_role NOT IN ('user', 'agent') THEN
    RAISE EXCEPTION 'kyc_not_applicable' USING errcode = '42501';
  END IF;

  IF v_kyc_status IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'kyc_already_%', v_kyc_status USING errcode = '23514';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.profiles
  SET kyc_status           = 'pending',
      kyc_nid_url          = coalesce(v_nid, kyc_nid_url),
      kyc_selfie_url       = coalesce(v_selfie, kyc_selfie_url),
      kyc_rejection_reason = NULL,
      kyc_submitted_at     = now(),
      updated_at           = now()
  WHERE id = v_uid;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    'kyc_resubmitted',
    'profiles',
    v_uid,
    jsonb_build_object(
      'previous_status', v_kyc_status,
      'actor_role', v_role,
      'target_type', 'profile'
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_account_deletion(p_reason text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_role text;
  v_id   uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING errcode = '28000';
  END IF;

  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found' USING errcode = '42704';
  END IF;

  IF v_role = 'admin' OR public.is_super_admin() THEN
    RAISE EXCEPTION 'Admin accounts cannot request self-service deletion' USING errcode = '42501';
  END IF;

  SELECT id INTO v_id
  FROM public.account_deletion_requests
  WHERE user_id = v_uid AND status = 'pending';

  IF v_id IS NULL THEN
    INSERT INTO public.account_deletion_requests (user_id, reason)
    VALUES (v_uid, nullif(trim(coalesce(p_reason, '')), ''))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.account_deletion_requests
    SET reason = nullif(trim(coalesce(p_reason, '')), ''),
        requested_at = now()
    WHERE id = v_id;
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.profiles
  SET status = 'suspended',
      withdrawals_disabled = true,
      tasks_disabled = true,
      access_restriction_note = coalesce(
        access_restriction_note,
        'Account deletion requested by user - frozen pending admin review.'
      ),
      updated_at = now()
  WHERE id = v_uid;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    'account_deletion_requested',
    'profiles',
    v_uid,
    jsonb_build_object(
      'reason', p_reason,
      'request_id', v_id,
      'actor_role', v_role,
      'target_type', 'profile'
    )
  );

  RETURN v_id;
END;
$$;

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_task_review_participants" ON public.profiles;

CREATE OR REPLACE VIEW public.task_review_submitters
WITH (security_invoker = false) AS
  SELECT
    p.id,
    p.full_name,
    p.avatar_url
  FROM public.profiles p
  WHERE public.is_admin()
     OR EXISTS (
       SELECT 1
       FROM public.task_submissions s
       JOIN public.tasks t ON t.id = s.task_id
       WHERE s.user_id = p.id
         AND t.created_by = auth.uid()
     );

REVOKE ALL ON public.task_review_submitters FROM PUBLIC, anon;
GRANT SELECT ON public.task_review_submitters TO authenticated;

COMMENT ON VIEW public.task_review_submitters IS
  'Minimal submitter identity projection (id, full_name, avatar_url) for task creators reviewing submissions on their tasks and for active admins.';

DO $$
BEGIN
  IF to_regprocedure('public.increment_wallet_usd(uuid,numeric)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.increment_wallet_usd(uuid, numeric) FROM PUBLIC, authenticated, anon;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.adjust_wallet_admin(
  p_user_id uuid,
  p_type text,
  p_amount numeric,
  p_reason text,
  p_note text DEFAULT ''::text,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller        uuid := auth.uid();
  v_target        public.profiles%rowtype;
  v_super_email   text;
  v_tx_id         uuid;
  v_signed_amount numeric;
BEGIN
  IF v_caller IS NULL OR (p_admin_id IS NOT NULL AND p_admin_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_type NOT IN ('credit', 'debit') THEN
    RAISE EXCEPTION 'p_type must be credit or debit';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'p_amount must be positive';
  END IF;

  SELECT lower(nullif(trim(value), ''))
  INTO v_super_email
  FROM public.platform_settings
  WHERE key = 'superAdminEmail';

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % not found', p_user_id;
  END IF;

  IF v_super_email IS NOT NULL AND lower(coalesce(v_target.email, '')) = v_super_email THEN
    RAISE EXCEPTION 'Super Admin wallet cannot be adjusted';
  END IF;

  IF v_target.role = 'admin' AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin access required to adjust an admin wallet';
  END IF;

  v_signed_amount := CASE p_type WHEN 'credit' THEN p_amount ELSE -p_amount END;

  IF p_type = 'debit' AND coalesce(v_target.wallet_usd, 0) < p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance for debit';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.profiles
  SET wallet_usd = wallet_usd + v_signed_amount,
      updated_at = now()
  WHERE id = p_user_id;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
  VALUES (
    p_user_id,
    'adjustment',
    p_amount,
    'completed',
    p_reason,
    jsonb_build_object(
      'adjust_type', p_type,
      'reason',      p_reason,
      'note',        p_note,
      'admin_id',    v_caller
    )
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_caller,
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

  RETURN v_tx_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_title text,
  p_body text,
  p_n_type text DEFAULT 'announcement'::text,
  p_target_role text DEFAULT 'all'::text,
  p_data jsonb DEFAULT '{}'::jsonb,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_count  integer;
BEGIN
  IF v_caller IS NULL OR (p_admin_id IS NOT NULL AND p_admin_id <> v_caller) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  INSERT INTO public.notifications (user_id, n_type, title, body, data)
  SELECT
    p.id,
    p_n_type,
    p_title,
    p_body,
    p_data
  FROM public.profiles p
  WHERE p.status = 'active'
    AND (p_target_role = 'all' OR p.role = p_target_role);

  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.audit_log (actor_id, action, target_table, details)
  VALUES (
    v_caller,
    'broadcast_notification',
    'notifications',
    jsonb_build_object(
      'title',       p_title,
      'target_role', p_target_role,
      'count',       v_count
    )
  );

  RETURN v_count;
END;
$$;

DROP POLICY IF EXISTS "audit_log_insert_admin" ON public.audit_log;
CREATE POLICY "audit_log_insert_admin"
  ON public.audit_log FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND actor_id = auth.uid()
  );

CREATE OR REPLACE FUNCTION public.approve_deposit_atomic(p_tx uuid)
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
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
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
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid deposit amount';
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

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.transactions
  SET status = 'approved',
      reviewed_at = now()
  WHERE id = p_tx;

  UPDATE public.profiles
  SET wallet_usd = wallet_usd + v_amount,
      updated_at = now()
  WHERE id = v_user;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'approve_deposit',
    'transactions',
    p_tx,
    jsonb_build_object(
      'user_id',    v_user,
      'amount_usd', v_amount
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_withdrawal_atomic(p_tx uuid)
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
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT user_id, amount_usd, status
  INTO v_user, v_amount, v_status
  FROM public.transactions
  WHERE id = p_tx AND type = 'withdrawal'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal not found';
  END IF;
  IF v_status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION 'Withdrawal already processed';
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
  SET status = 'approved',
      reviewed_at = now()
  WHERE id = p_tx;

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'approve_withdrawal',
    'transactions',
    p_tx,
    jsonb_build_object(
      'user_id',         v_user,
      'amount_usd',      v_amount,
      'previous_status', v_status
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_withdrawal_atomic(p_tx uuid, p_reason text)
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

  SELECT user_id, amount_usd, status
  INTO v_user, v_amount, v_status
  FROM public.transactions
  WHERE id = p_tx AND type = 'withdrawal'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal not found';
  END IF;
  IF v_status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION 'Withdrawal already processed';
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

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.transactions
  SET status = 'rejected',
      rejection_reason = v_reason,
      reviewed_at = now()
  WHERE id = p_tx;

  UPDATE public.profiles
  SET wallet_usd = wallet_usd + v_amount,
      updated_at = now()
  WHERE id = v_user;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    'reject_withdrawal',
    'transactions',
    p_tx,
    jsonb_build_object(
      'user_id',         v_user,
      'amount_usd',      v_amount,
      'previous_status', v_status,
      'reason',          v_reason
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Registration kill switch in handle_new_user(), request_withdrawal_atomic
--    atomic lock + GUC reset, and support_remove_message_attachment active admin
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg_setting text;
BEGIN
  SELECT value INTO v_reg_setting
  FROM public.platform_settings
  WHERE key = 'newUserRegistration';

  IF lower(trim(coalesce(v_reg_setting, 'true'))) = 'false'
     AND lower(trim(coalesce(NEW.raw_app_meta_data ->> 'created_by_admin', 'false'))) <> 'true' THEN
    RAISE EXCEPTION 'New user registrations are currently paused';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, referral_code, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    coalesce(
      nullif(NEW.raw_user_meta_data ->> 'full_name', ''),
      nullif(NEW.raw_user_meta_data ->> 'name', ''),
      'User'
    ),
    coalesce(
      nullif(NEW.raw_user_meta_data ->> 'referral_code', ''),
      'U' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
    ),
    coalesce(
      nullif(NEW.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(NEW.raw_user_meta_data ->> 'picture', '')
    )
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

COMMENT ON FUNCTION public.handle_new_user() IS
  'Provisions a profiles row for every new auth user (email or OAuth). Enforces platform_settings.newUserRegistration kill switch unless created_by_admin = true in raw_app_meta_data.';

CREATE OR REPLACE FUNCTION public.request_withdrawal_atomic(
  p_user uuid,
  p_amount numeric,
  p_method text DEFAULT NULL::text,
  p_account_number text DEFAULT NULL::text,
  p_account_name text DEFAULT NULL::text,
  p_note text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance  numeric;
  v_tx       uuid;
  v_caller   uuid := auth.uid();
  v_status   text;
  v_disabled boolean;
BEGIN
  IF v_caller IS NULL OR v_caller <> p_user THEN
    RAISE EXCEPTION 'You can only withdraw from your own account';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  SELECT status, withdrawals_disabled, wallet_usd
  INTO v_status, v_disabled, v_balance
  FROM public.profiles
  WHERE id = p_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;
  IF coalesce(v_disabled, false) THEN
    RAISE EXCEPTION 'Withdrawals are disabled for this account';
  END IF;
  IF coalesce(v_balance, 0) < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  PERFORM set_config('taskscare.bypass_profile_guard', 'on', true);

  UPDATE public.profiles
  SET wallet_usd = wallet_usd - p_amount,
      updated_at = now()
  WHERE id = p_user;

  PERFORM set_config('taskscare.bypass_profile_guard', 'off', true);

  INSERT INTO public.transactions (user_id, type, amount_usd, status, description, meta)
  VALUES (
    p_user,
    'withdrawal',
    p_amount,
    'pending',
    coalesce('Withdrawal via ' || nullif(p_method, '') || ' to ' || nullif(p_account_number, ''), 'Withdrawal request'),
    jsonb_build_object(
      'method',         p_method,
      'account_number', p_account_number,
      'account_name',   p_account_name,
      'note',           p_note
    )
  )
  RETURNING id INTO v_tx;

  RETURN v_tx;
END;
$$;

REVOKE ALL ON FUNCTION public.request_withdrawal_atomic(uuid, numeric, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_withdrawal_atomic(uuid, numeric, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.support_remove_message_attachment(p_message uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_path   text;
  v_author uuid;
  v_body   text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT m.attachment_path, m.author_id, m.body
  INTO v_path, v_author, v_body
  FROM public.support_messages m
  WHERE m.id = p_message;

  IF v_path IS NULL OR length(trim(v_path)) = 0 THEN
    RAISE EXCEPTION 'No attachment on this message';
  END IF;

  IF v_author IS DISTINCT FROM v_uid AND NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Only the uploader or an admin can remove this attachment';
  END IF;

  UPDATE public.support_messages
  SET
    attachment_path = NULL,
    attachment_name = NULL,
    attachment_mime = NULL,
    attachment_size = NULL,
    body = CASE
      WHEN trim(coalesce(v_body, '')) = '(attachment)' THEN 'Attachment removed.'
      ELSE v_body
    END
  WHERE id = p_message;

  DELETE FROM storage.objects o
  WHERE o.bucket_id = 'support-attachments'
    AND o.name = v_path;
END;
$$;

REVOKE ALL ON FUNCTION public.support_remove_message_attachment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_remove_message_attachment(uuid) TO authenticated;
