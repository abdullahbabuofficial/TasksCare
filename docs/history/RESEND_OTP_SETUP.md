# Resend OTP Integration Setup Guide

## Supabase Auth (URL configuration) — `taskscare.com`

In [Authentication → URL Configuration](https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv/auth/url-configuration) set:

- **Site URL:** `https://www.taskscare.com` (Vercel production serves this; apex may 307-redirect to `www` unless you change domain settings)
- **Redirect URLs** (add each): `https://www.taskscare.com/**`, `https://taskscare.com/**`, `http://localhost:5173/**`, `http://127.0.0.1:5173/**`

## Overview
Email OTP (One-Time Password) functionality has been integrated using Resend.com API for TaskCare authentication flows.

## What's Implemented

### Backend Edge Functions (3 endpoints)

1. **POST `/make-server-83992acc/auth/send-otp`**
   - Sends initial OTP email
   - 6-digit random code
   - 10-minute expiration
   - Stores in Supabase KV

2. **POST `/make-server-83992acc/auth/verify-otp`**
   - Verifies OTP code
   - Max 5 attempts
   - Returns attempts remaining
   - Auto-deletes on success

3. **POST `/make-server-83992acc/auth/resend-otp`**
   - Resends OTP with rate limiting
   - 60-second cooldown
   - Prevents spam

### Frontend Integration

- **OTPVerification.tsx** - Auto-sends OTP on mount, real-time verification
- **ForgotPassword.tsx** - Password reset flow with OTP

## Deployment Steps

Repo source of truth: `supabase/functions/make-server-83992acc/index.tsx` plus `kv_store.tsx`. Regenerate a deploy payload with `node scripts/write-edge-mcp-args.mjs` if you use the Supabase MCP `deploy_edge_function` tool.

### Option 1: Supabase MCP (Cursor)

With the **user-supabase** MCP authenticated, call **`deploy_edge_function`** with `name` `make-server-83992acc`, `entrypoint_path` `index.tsx`, `verify_jwt` `true`, and `files` for `index.tsx` + `kv_store.tsx` (see script above).

### Option 2: Supabase Dashboard

1. Go to **Edge Functions** for your project.
2. Deploy or update slug **`make-server-83992acc`** using the files under `supabase/functions/make-server-83992acc/`.
3. **Secrets** (Supabase → Edge Functions → **Secrets**): `RESEND_API_KEY` (from [Resend](https://resend.com/api-keys)); `EMAIL_FROM` optional (default `TaskCare <noreply@taskscare.com>` for verified `taskscare.com`). Set **`CORS_ALLOWED_ORIGINS`** to every public web origin that calls the OTP API. Main production (Vercel serves at `www`):  
   `https://www.taskscare.com,https://taskscare.com,http://localhost:5173`  
   (If you also serve from tasks.care / taskscare.app, add those `https` origins; www variants too.)  
   (CLI: `npx supabase@latest login` then `npx supabase@latest link --project-ref <ref>`, then `npx supabase@latest secrets set CORS_ALLOWED_ORIGINS='...'`.)

### Option 3: Supabase CLI

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set RESEND_API_KEY=your_resend_api_key
supabase functions deploy make-server-83992acc --project-ref YOUR_PROJECT_REF
```

## Testing the Integration

### 1. Test Health Endpoint
```bash
curl https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/health
# Expected: {"status":"ok"}
```

### 2. Test Send OTP
```bash
curl -X POST https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/auth/send-otp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0" \
  -d '{"email":"your-email@example.com","purpose":"verification"}'

# Expected: {"success":true,"message":"OTP sent successfully","expiresIn":600}
```

### 3. Test Verify OTP
```bash
curl -X POST https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/auth/verify-otp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0" \
  -d '{"email":"your-email@example.com","otp":"123456","purpose":"verification"}'

# Expected: {"success":true,"message":"OTP verified successfully","email":"your-email@example.com"}
```

## Email Template

The OTP emails include:
- ✅ Branded TaskCare header with gradient
- ✅ Large 6-digit code display
- ✅ 10-minute expiration notice
- ✅ Professional styling (mobile-responsive)
- ✅ Different messaging for verification vs password reset

## Security Features

1. **Rate Limiting**
   - 60-second cooldown between resends
   - Prevents spam/abuse

2. **Attempt Limiting**
   - Max 5 verification attempts
   - Requires new OTP after limit

3. **Expiration**
   - OTPs expire after 10 minutes
   - Auto-cleanup on expiration

4. **Storage**
   - OTPs stored in Supabase KV (encrypted)
   - Deleted after successful verification

## Frontend Usage

### Send OTP (Auto on page load)
```tsx
<OTPVerification 
  email="user@example.com" 
  purpose="verification"
  onVerified={() => console.log("Verified!")}
  onBack={() => console.log("Back")}
/>
```

### Password Reset
```tsx
<ForgotPassword 
  onBack={() => console.log("Back")}
  onSent={() => console.log("OTP sent")}
/>
```

## Configuration

### Resend API Key
- **Development**: use a Resend test key; rotate for production
- **Production**: Generate new key at https://resend.com/api-keys

### Email Sender
- **Default** (verifiable in Resend on `taskscare.com`): `TaskCare <noreply@taskscare.com>` — override with secret `EMAIL_FROM` if you use another verified address.
- **Note**: Configure domain verification in Resend dashboard for production

### Customization Points
- OTP length: Currently 6 digits (line 23 in index.tsx)
- Expiration: Currently 10 minutes (line 63 in index.tsx)
- Cooldown: Currently 60 seconds (line 180 in index.tsx)
- Max attempts: Currently 5 (line 143 in index.tsx)

## Production Checklist

- [ ] Deploy edge function to Supabase
- [ ] Add RESEND_API_KEY to Supabase secrets
- [ ] Verify domain in Resend dashboard
- [ ] Update email sender from address
- [ ] Test with real email addresses
- [ ] Regenerate Resend API key
- [ ] Monitor email delivery logs
- [ ] Set up error alerting

## Troubleshooting

### "Requested function was not found"
- Function not deployed yet - follow deployment steps above

### "Email service not configured"
- RESEND_API_KEY environment variable not set

### "Failed to send email"
- Check Resend API key is valid
- Verify domain in Resend dashboard for production use
- Check Resend API logs: https://resend.com/logs

### "OTP not found or expired"
- OTP expired (10 minutes)
- User needs to request new OTP

### Rate limit errors
- Wait 60 seconds between resend attempts
- Normal behavior for spam prevention

## Next Steps

1. Deploy the edge function using Option 1 or 2 above
2. Test the health endpoint
3. Test sending OTP to a real email
4. Verify the OTP code
5. Test the frontend integration
6. Configure production domain in Resend

## Support

- Resend Docs: https://resend.com/docs
- Supabase Edge Functions: https://supabase.com/docs/guides/functions
- TaskCare Project: https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv
