# Auth Model

## Decision Status

- Status: Accepted
- Date: 2026-04-29
- Decision: Use Supabase Auth, browser anon client access, PostgreSQL RLS, guarded RPCs, and trusted Supabase Edge endpoints for privileged server work.

## Overview

TasksCare uses Supabase Auth for identity and `public.profiles` for product roles and account state.

The app keeps `role = 'user' | 'agent' | 'admin'` for routing and compatibility:

- `user`: normal earning account.
- `agent`: upgraded user with campaign/business capabilities.
- `admin`: platform operator.

Agent is not a separate account family. Agent is a User lifecycle upgrade with extra capabilities.

The locked Super Admin is configured in `platform_settings.superAdminEmail`. Super Admin is still stored as `role='admin'`, with extra protections enforced by database functions/triggers and admin UI rules.

## Authorization Layers

TasksCare uses several layers together:

1. Supabase Auth session identifies the caller.
2. RLS policies restrict table access.
3. `public.is_admin()` checks admin access from `public.profiles`.
4. `public.is_super_admin()` checks the locked Super Admin email.
5. Guarded RPCs perform sensitive workflows such as wallet adjustment and user access changes.
6. Database triggers block direct bypass of protected profile/platform settings fields.
7. Supabase Edge endpoints use the service-role key only on trusted server paths.

## Admin Check

`public.is_admin()` is a stable security-definer SQL function that returns true when the authenticated user's profile has `role='admin'`.

Admin pages use the same browser Supabase client as normal users. RLS and RPC guards enforce access. Do not add service-role keys to browser code.

## Super Admin

`platform_settings.superAdminEmail` stores the locked Super Admin email.

Only the Super Admin can update protected role/capability templates and Super Admin-only settings. Normal Admins must not be able to suspend, restrict, demote, or edit the Super Admin profile.

## Per-User Restrictions

Restrictions live on `profiles`, not in the role template screen:

- `status = 'suspended'`: cannot remain logged in.
- `withdrawals_disabled = true`: cannot submit withdrawals.
- `tasks_disabled = true`: cannot start tasks or submit proofs.
- `access_restriction_note`: operator note.
- `access_restricted_at`: timestamp.
- `access_restricted_by`: admin actor id.

Frontend checks improve UX, but backend policies and RPCs must reject restricted actions too.

## OTP And Registration

Public registration uses custom OTP email verification through the Edge function.

- OTP codes are HMAC-hashed before KV storage.
- `OTP_HMAC_SECRET` is required in deployed Edge environments.
- Verified registration OTP creates a short-lived marker.
- Account creation uses the confirmed-registration Edge endpoint after OTP verification.
- Registration no longer depends on a second Supabase confirmation email.

## Service Role

The service-role key bypasses RLS. Use it only in trusted server contexts:

- Supabase Edge Functions.
- Database migration or maintenance scripts.
- Explicit operator tooling that never ships to the browser.

Never expose service-role, Supabase access tokens, Cloudflare tokens, or Resend keys in frontend code or documentation.
