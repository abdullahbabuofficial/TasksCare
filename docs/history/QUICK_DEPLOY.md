# 🚀 Quick Deploy Guide - Resend OTP

## Prerequisites
- ✅ Resend API Key: `your_resend_api_key`
- ✅ Supabase Project: `zrkulovinrubcegrnxwv`
- ✅ Edge function code: `/supabase/functions/make-server-83992acc/index.tsx`

---

## Fastest Deployment (2 minutes)

### Option 1: Via Supabase Dashboard (No CLI Required)

1. **Open Supabase Functions:**
   ```
   https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv/functions
   ```

2. **Create New Function:**
   - Click "Deploy new function" or "Create function"
   - Name: `make-server-83992acc`

3. **Copy Code:**
   - Open `/supabase/functions/make-server-83992acc/index.tsx`
   - Select all (Cmd/Ctrl + A)
   - Copy (Cmd/Ctrl + C)
   - Paste into Supabase editor

4. **Deploy:**
   - Click "Deploy function" button

5. **Add API Key:**
   - Go to: https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv/settings/functions
   - Click "Edge Function Secrets"
   - Add new secret:
     - Name: `RESEND_API_KEY`
     - Value: `your_resend_api_key`
   - Save

6. **Test:**
   ```bash
   ./TEST_OTP.sh
   ```

---

### Option 2: Via Supabase CLI (3 minutes)

```bash
# 1. Install CLI (if not installed)
npm install -g supabase

# 2. Login
supabase login

# 3. Link project
supabase link --project-ref zrkulovinrubcegrnxwv

# 4. Set API key and (production) CORS for all sites that host the app
supabase secrets set RESEND_API_KEY=your_resend_api_key
supabase secrets set CORS_ALLOWED_ORIGINS="https://www.taskscare.com,https://taskscare.com,http://localhost:5173"
# Add https://tasks.care,https://www.tasks.care,https://taskscare.app,https://www.taskscare.app if those hostnames are used
# optional: only if you need a different from-address than the default
# supabase secrets set EMAIL_FROM="TaskCare <noreply@taskscare.com>"

# 5. Deploy function (from repo root)
cd /path/to/this/project
supabase functions deploy make-server-83992acc

# 6. Test
./TEST_OTP.sh
```

---

## ✅ Verification Steps

After deployment:

```bash
# 1. Quick health check
curl https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/health

# Should return: {"status":"ok"}

# 2. Run full test suite
./TEST_OTP.sh

# 3. Test in browser
# - Go to Register page
# - Fill form and submit
# - Check email for OTP
# - Verify code works
```

---

## 🐛 Common Issues

| Problem | Solution |
|---------|----------|
| "Function not found" | Wait 30 seconds after deploy, try again |
| "Email service not configured" | Check RESEND_API_KEY is set in secrets |
| Email not arriving | Check spam folder, verify Resend dashboard |
| Health check fails | Function not deployed or wrong URL |

---

## 📊 What Gets Deployed

- **3 API Endpoints:**
  - `POST /auth/send-otp` - Send OTP email
  - `POST /auth/verify-otp` - Verify OTP code
  - `POST /auth/resend-otp` - Resend with rate limiting

- **Features:**
  - ✅ 6-digit OTP generation
  - ✅ 10-minute expiration
  - ✅ Max 5 verification attempts
  - ✅ 60-second resend cooldown
  - ✅ Branded email template
  - ✅ KV storage for OTPs

---

## 🎯 Post-Deployment

1. **Test the integration:**
   ```bash
   ./TEST_OTP.sh
   ```

2. **Update Supabase TODO Dashboard:**
   - Admin → More → Supabase Integration
   - Mark "auth-1-1: Create /signup endpoint" as in-progress
   - Mark "auth-1-2: Implement login flow" as in-progress

3. **Test frontend flows:**
   - Registration with OTP
   - Login with OTP
   - Forgot Password with OTP

4. **Production prep:**
   - Regenerate Resend API key for production
   - Verify domain in Resend dashboard
   - Update sender email address

---

## 🔗 Quick Links

- **Supabase Functions:** https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv/functions
- **Supabase Secrets:** https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv/settings/functions
- **Resend Dashboard:** https://resend.com/overview
- **Resend API Keys:** https://resend.com/api-keys
- **Resend Logs:** https://resend.com/logs

---

**Time to deploy:** ~2-3 minutes  
**Difficulty:** ⭐⭐☆☆☆ (Easy)

Ready? Start with Option 1 above! 🚀
