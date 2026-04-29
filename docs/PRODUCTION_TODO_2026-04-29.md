# TasksCare Production TODO — 2026-04-29

## Completed in this pass

- Cloudflare Pages public deploy target corrected to the existing domain-bound project: `taskscare-frontend`.
- Cloudflare Pages admin deploy target confirmed as `taskscare-admin`.
- Live custom domains verified:
  - `https://taskscare.com`
  - `https://www.taskscare.com`
  - `https://tasks.care`
  - `https://admin.taskscare.com`
- Supabase Edge CORS allowlist updated for production, preview, and local dev origins:
  - `https://taskscare.com`
  - `https://www.taskscare.com`
  - `https://tasks.care`
  - `https://admin.taskscare.com`
  - `https://taskscare-frontend.pages.dev`
  - `https://taskscare-admin.pages.dev`
  - `http://127.0.0.1:5180`
  - `http://localhost:5180`
  - `http://127.0.0.1:5181`
  - `http://localhost:5181`
  - `http://127.0.0.1:5173`
  - `http://localhost:5173`
- Registration/login rapid-click route race fixed:
  - Auth navigation now updates URL and state together.
  - Sign-in/sign-up navigation buttons are single-fire during route transition.
- Auth page brightness/split background fixed:
  - Login, signup, OTP, forgot/reset password, role selection, and onboarding use the shared `auth-screen` shell.
- Supabase Edge secret presence checked:
  - `RESEND_API_KEY` exists.
  - `SUPABASE_SERVICE_ROLE_KEY` exists.
  - `CORS_ALLOWED_ORIGINS` exists.
- DB lint repair applied:
  - `public.public_leaderboard` no longer has ambiguous `total_earnings` references.
  - `supabase db lint --linked` passes with no schema errors.
- Admin test account created and verified:
  - Email: `Test@admin.com`
  - DB profile role: `admin`
- Live admin post-login routes verified on the assigned domain and immutable Pages preview:
  - `/app/admin/users`
  - `/app/admin/tasks`
  - `/app/admin/reports`
  - `/app/admin/system-logs`
  - `/app/admin/settings`
- Public auth routes verified:
  - `/sign-in`
  - `/sign-up`
  - `/forgot-password`
- Supabase Edge Function redeployed and normalized for Supabase path prefixes:
  - `/functions/v1/make-server-83992acc/health` returns 200.
  - `/auth/send-otp`, `/auth/resend-otp`, and `/auth/verify-otp` return JSON with CORS headers.
  - Invalid resend email now returns 400 instead of a generic 500.
- Admin clean URLs implemented and verified:
  - `https://admin.taskscare.com/users`
  - `https://admin.taskscare.com/tasks`
  - `https://admin.taskscare.com/agents`
  - `https://admin.taskscare.com/reports`
  - `https://admin.taskscare.com/system-logs`
  - Legacy `/app/admin/task` canonicalizes to `/tasks`.
- Admin preview host detection fixed for `*.taskscare-admin.pages.dev`.
- Admin Users detail dialog now exposes loaded profile metadata:
  - KYC status, document URL, selfie URL, rejection reason
  - phone, address
  - referral code
  - referrer name/email when available
  - direct-signup fallback

## Blocking / high priority

- Resolve migration history drift.
  - Remote migration history contains migrations not present locally:
    - `20260426220626`
    - `20260426233106`
    - `20260426233111`
    - `20260427075408`
    - `20260427075429`
    - `20260427082438`
    - `20260428213932`
    - `20260428213955`
  - Local migrations not shown as applied remotely:
    - `20260427120000_init_earntask_core.sql`
    - `20260427120100_auth_user_profile.sql`
    - `20260427130000_admin_rls_policies.sql`
    - `20260427143000_dashboard_rpc_helpers.sql`
    - `20260427160000_admin_analytics_rpc.sql`
    - `20260428000000_production_completion.sql`
    - `20260428010000_agent_upgrade_requests.sql`
    - `20260429120000_storage_avatars.sql`
    - `20260429131000_storage_avatars_proof_size.sql`
    - `20260429140000_ensure_avatars_bucket_idempotent.sql`
    - `20260429153000_fix_public_leaderboard_ambiguity.sql`
  - Before a full `db push`, reconcile whether the remote-only migrations already contain equivalent schema.

## Admin frontend/API checks

- Confirmed through live admin pages:
  - `profiles`
  - `tasks`
  - `task_submissions`
  - `transactions`
  - `announcements`
  - `admin_daily_stats`
  - `admin_audit_logs`
- Still needs mutation-specific QA before enabling real operator workflows:
  - `adjust_wallet_admin`
  - `broadcast_notification`
  - `platform_settings`
  - `agent_upgrade_requests`
  - Confirm admin mutations are protected by `public.is_admin()`.

## Public registration checks

- Re-test full public registration on `https://taskscare.com` with a real reachable test email.
- Confirm initial OTP send succeeds.
- Confirm resend OTP succeeds after cooldown.
- Confirm onboarding creates:
  - Supabase Auth user
  - `profiles` row
  - selected role
  - optional KYC fields

## UI checks

- Re-run live mobile screenshots for:
  - `/sign-in`
  - `/sign-up`
  - `/verify`
  - `/choose-role`
  - `/onboarding`
  - `https://admin.taskscare.com/sign-in`
- Re-run rapid-click tests on auth navigation after every deploy.
