# Edge Architecture

TasksCare uses one Supabase Edge Function app at:

```text
supabase/functions/make-server-83992acc/
```

The function is a Deno/Hono app. It handles trusted server workflows that should not run directly in browser code.

## Current Responsibilities

- Health endpoint.
- OTP send, resend, and verify.
- Confirmed registration after OTP verification.
- Password-reset OTP purpose handling.
- Super Admin-only disposable/operator user creation.
- Protected admin broadcast delivery.
- Resend email delivery for OTP and broadcast email.
- KV-backed short-lived OTP and verification markers.

Business CRUD should generally stay in Supabase PostgREST plus RLS unless it needs service-role access, provider secrets, or transactional server-only behavior.

## Required Edge Secrets

| Secret | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Trusted server database/auth operations |
| `RESEND_API_KEY` | OTP and broadcast email delivery |
| `OTP_HMAC_SECRET` | HMAC hashing for OTP codes |
| `EMAIL_FROM` | Verified sender identity |
| `CORS_ALLOWED_ORIGINS` | Explicit frontend origins |
| `MANAGEMENT_API_TOKEN` | Optional Supabase Management API token for Super Admin secret rotation |

`CORS_ALLOWED_ORIGINS` must include production domains, Cloudflare Pages preview domains, and local QA origins that call the Edge function.

In deployed Edge environments, missing CORS configuration fails closed.

## Security Rules

- Never store plaintext OTP codes.
- Never expose service-role credentials to the browser.
- Validate admin or Super Admin access before privileged operations.
- Return secret presence and metadata only; never return secret values to Admin Settings.
- Use exact audience filters for broadcast.
- Audit privileged admin actions.
- Keep push/SMS broadcast provider-gated until credentials, templates, subscriptions, unsubscribe/compliance behavior, and delivery logs exist.

## Deployment

Deploy the function with:

```bash
npm run edge:deploy
```

After deploy, smoke-test:

- `/health`
- `/auth/send-otp`
- `/auth/resend-otp`
- `/auth/verify-otp`
- `/auth/register-confirmed`
- `/admin/broadcast` with an authenticated admin session
