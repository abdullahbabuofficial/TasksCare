# Referral System — End-to-End Audit

**Date:** 2026-04-30  
**Auditor:** AI Agent (Cursor)  
**Scope:** Full referral lifecycle from link generation → signup attribution → commission payout → admin management

---

## 1. System Architecture Overview

```
User visits /ref/<code>
       │
       ▼
localStorage stores referrer code
       │
       ▼
User signs up (Register → OTP → /auth/register-confirmed)
       │
       ▼
Edge Function inserts profile with referred_by
AND inserts referrals rows (L1 for direct referrer, L2/L3 for ancestors)
       │
       ▼
Admin approves task submission
       │
       ▼
User wallet credited + commission transaction created for referrer(s) at L1/L2/L3
       │
       ▼
UserReferral page reads referral_network() RPC + commission transactions
       │
       ▼
AdminReferrals page shows stats + manages commission % + top referrers
```

### Tables involved
| Table | Purpose |
|---|---|
| `profiles` | `referral_code` (unique, URL-safe), `referred_by uuid` (FK to profiles) |
| `referrals` | One row per referral relationship: `user_id`, `referrer_id`, `level` (1–3) |
| `transactions` | type=`commission` rows credit referrers after payout events |
| `platform_settings` | `referral_level1_pct`, `referral_level2_pct`, `referral_level3_pct` |

### RPCs
| RPC | What it does |
|---|---|
| `referral_network(root_referrer uuid)` | Returns 3-level tree with derived commissions (security definer) |
| `public_leaderboard(limit_count int)` | Includes `total_referrals` for each user |

---

## 2. Critical Bugs — System is Broken End-to-End

These bugs mean **zero referral attributions are recorded today**.

---

### BUG-01 (CRITICAL) — Referral link uses `user.id` instead of `referral_code`

**File:** `src/app/pages/user/UserReferral.tsx:22`

```tsx
// WRONG — exposes raw UUID, cannot resolve to a profile on the signup page
const referralLink = `${getRuntimePublicOrigin()}/ref/${user.id}`;
```

**Fix:**
```tsx
// Use the human-friendly, opaque referral code
const referralLink = user.referralCode
  ? `${getRuntimePublicOrigin()}/ref/${user.referralCode}`
  : "";
const hasReferralLink = !!user.referralCode;
```

`user.referralCode` is populated by `mapProfileToUser` from `profiles.referral_code` (format: `U<10 hex chars>`), which is already set by the edge function on registration.

---

### BUG-02 (CRITICAL) — No `/ref/:code` route exists in the SPA

**File:** `src/app/App.tsx`

There is no route that matches `/ref/...`. When a user clicks a referral link they land on the splash/home screen and the referral source is permanently lost.

**Fix:** Add a route handler that reads the code from the URL, persists it to `localStorage`, then redirects to the register page:

```tsx
// In App.tsx, before AuthFlow renders, add this effect:
useEffect(() => {
  const match = window.location.pathname.match(/^\/ref\/([A-Z0-9]{10,})$/i);
  if (match) {
    localStorage.setItem("pending_referral_code", match[1]);
    // Redirect to sign-up preserving the code for display
    window.history.replaceState({}, "", "/sign-up?ref=" + match[1]);
  }
}, []);
```

---

### BUG-03 (CRITICAL) — Registration never passes `referredBy` to the edge function

**Files:** `src/app/pages/auth/Register.tsx`, `supabase/functions/make-server-83992acc/index.ts`

`Register.tsx` never reads `localStorage.pending_referral_code` or the `?ref=` URL param and never sends it to `/auth/register-confirmed`.

The `/auth/register-confirmed` endpoint destructures the request body but has no `referredBy` field:

```ts
// Current (missing referredBy)
const { email, password, fullName, role, phone, address, kycNidUrl, kycSelfieUrl, metadata } 
  = await c.req.json();
```

**Fix — Register.tsx:** Read and pass the referral code:
```tsx
const pendingRef = localStorage.getItem("pending_referral_code") ?? 
                   new URLSearchParams(window.location.search).get("ref") ?? 
                   undefined;
// In the POST body:
referredBy: pendingRef,
```

**Fix — Edge function `/auth/register-confirmed`:**
```ts
const { email, password, fullName, role, phone, address, kycNidUrl, kycSelfieUrl, 
        metadata, referredBy } = await c.req.json();

// After creating the profile:
if (typeof referredBy === "string" && referredBy.trim()) {
  const { data: referrerProfile } = await admin
    .from("profiles")
    .select("id, referred_by")
    .eq("referral_code", referredBy.trim())
    .single();

  if (referrerProfile) {
    // Set referred_by on the new profile
    await admin.from("profiles")
      .update({ referred_by: referrerProfile.id })
      .eq("id", authData.user.id);

    // Insert L1 referral row
    const rows: Array<{ user_id: string; referrer_id: string; level: number }> = [
      { user_id: authData.user.id, referrer_id: referrerProfile.id, level: 1 },
    ];

    // Look up referrer's referrer for L2
    if (referrerProfile.referred_by) {
      rows.push({ user_id: authData.user.id, referrer_id: referrerProfile.referred_by, level: 2 });

      // Look up L3
      const { data: l2Profile } = await admin
        .from("profiles")
        .select("referred_by")
        .eq("id", referrerProfile.referred_by)
        .single();
      if (l2Profile?.referred_by) {
        rows.push({ user_id: authData.user.id, referrer_id: l2Profile.referred_by, level: 3 });
      }
    }

    await admin.from("referrals").insert(rows);
    // Clear pending referral after successful signup
  }
}
// After successful registration, clear localStorage in client:
// localStorage.removeItem("pending_referral_code");
```

---

### BUG-04 (CRITICAL) — Commission is never paid when a submission is approved

**File:** `src/lib/api/mutationApi.ts:166`

`approveSubmissionRemote` only updates the submission status. It does NOT:
1. Credit the user's wallet
2. Create an `earning` transaction for the user
3. Look up the referrer chain
4. Create `commission` transactions for L1/L2/L3 referrers

```ts
// Current — only changes status, no money moves
export async function approveSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("task_submissions")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", submissionId);
  if (error) throw new Error(error.message);
}
```

**Fix:** Create a new Postgres function `approve_submission` (security definer, admin-only) that atomically:
1. Updates submission status
2. Credits user wallet
3. Inserts `earning` transaction
4. Reads `referral_level*_pct` from `platform_settings`
5. For each referral row where `user_id = submitter`, inserts a `commission` transaction and credits the referrer wallet

```sql
create or replace function public.approve_submission(p_submission_id uuid, p_admin_id uuid default auth.uid())
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub    record;
  v_l1_pct numeric;
  v_l2_pct numeric;
  v_l3_pct numeric;
  v_ref    record;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  -- Fetch submission
  select * into v_sub from public.task_submissions where id = p_submission_id;
  if not found then raise exception 'Submission not found'; end if;
  if v_sub.status <> 'pending' then raise exception 'Submission is not pending'; end if;

  -- Update submission
  update public.task_submissions
  set status = 'approved', reviewed_at = now()
  where id = p_submission_id;

  -- Credit user wallet
  update public.profiles
  set wallet_usd = wallet_usd + v_sub.reward_usd, updated_at = now()
  where id = v_sub.user_id;

  -- Earning transaction
  insert into public.transactions (user_id, type, amount_usd, status, description)
  values (v_sub.user_id, 'earning', v_sub.reward_usd, 'completed',
          'Task submission approved');

  -- Read commission rates from platform_settings
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level1_pct'), 20) into v_l1_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level2_pct'), 5)  into v_l2_pct;
  select coalesce((select value::numeric from public.platform_settings where key = 'referral_level3_pct'), 2)  into v_l3_pct;

  -- Pay commissions to referrers
  for v_ref in
    select r.referrer_id, r.level
    from public.referrals r
    where r.user_id = v_sub.user_id and r.level between 1 and 3
  loop
    declare
      v_commission numeric;
    begin
      v_commission := case v_ref.level
        when 1 then v_sub.reward_usd * (v_l1_pct / 100)
        when 2 then v_sub.reward_usd * (v_l2_pct / 100)
        when 3 then v_sub.reward_usd * (v_l3_pct / 100)
        else 0
      end;

      if v_commission > 0 then
        update public.profiles
        set wallet_usd = wallet_usd + v_commission, updated_at = now()
        where id = v_ref.referrer_id;

        insert into public.transactions (user_id, type, amount_usd, status, description)
        values (v_ref.referrer_id, 'commission', v_commission, 'completed',
                format('L%s referral commission', v_ref.level));
      end if;
    end;
  end loop;

  -- Audit
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (p_admin_id, 'approve_submission', 'task_submissions', p_submission_id,
          jsonb_build_object('user_id', v_sub.user_id, 'reward_usd', v_sub.reward_usd));
end;
$$;
```

Update `approveSubmissionRemote` in `mutationApi.ts`:
```ts
export async function approveSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_submission", { p_submission_id: submissionId });
  if (error) throw new Error(error.message);
}
```

---

## 3. High-Priority Bugs — Incorrect Behaviour

---

### BUG-05 (HIGH) — `referral_network` RPC hardcodes commission rates

**File:** `supabase/migrations/20260427143000_dashboard_rpc_helpers.sql:71-75`

The displayed `commissions_earned` in `UserReferral` is calculated using hardcoded 0.20/0.05/0.02, **regardless of what the admin sets** in `platform_settings`.

```sql
-- Current (hardcoded)
case tree.level
  when 1 then coalesce(earnings.earnings_from_user, 0) * 0.20
  when 2 then coalesce(earnings.earnings_from_user, 0) * 0.05
  when 3 then coalesce(earnings.earnings_from_user, 0) * 0.02
```

**Fix:** Replace the `case` block with:
```sql
-- Read rates dynamically
coalesce(earnings.earnings_from_user, 0) *
  case tree.level
    when 1 then coalesce((select value::numeric / 100 from public.platform_settings where key = 'referral_level1_pct'), 0.20)
    when 2 then coalesce((select value::numeric / 100 from public.platform_settings where key = 'referral_level2_pct'), 0.05)
    when 3 then coalesce((select value::numeric / 100 from public.platform_settings where key = 'referral_level3_pct'), 0.02)
    else 0
  end as commissions_earned
```

Create a new migration file `20260430100000_fix_referral_network_dynamic_rates.sql`.

---

### BUG-06 (HIGH) — Admin sees only their own referral network

**File:** `src/app/contexts/AppContext.tsx` + `src/lib/api/remoteData.ts:171-181`

`fetchReferralsRemote()` always calls `referral_network(userId)` with the **logged-in user's** ID. When the admin views `AdminReferrals`, they only see referrals where they personally are the root referrer, not platform-wide stats.

```ts
// Current
const { data, error } = await sb.rpc("referral_network", { root_referrer: userId });
```

**Fix option A (recommended):** Add a separate `admin_referral_stats` RPC that does `select * from public.referrals` (bypassing user scoping) and returns aggregate stats for `AdminReferrals.tsx`.

**Fix option B (quick):** Add an `is_admin` branch in `fetchReferralsRemote` that queries the `referrals` table directly:
```ts
if (scope === "admin") {
  const { data, error } = await sb.from("referrals").select("*").limit(1000);
  // map and return
}
```

Note: this requires an admin SELECT policy on `referrals` (currently missing — only `referrals_select_own` exists).

---

### BUG-07 (HIGH) — Admin "Referral Settings" toggles are purely local state

**File:** `src/app/pages/admin/AdminReferrals.tsx:24-29`

```tsx
const [switchSettings, setSwitchSettings] = useState({
  enableReferral: true, enableLevel2: true, enableLevel3: true, fraudDetection: true,
});
```

These are **never persisted** to `platform_settings` and **never read** from there on mount. Toggling "Disable Referral Program" has zero effect.

**Fix:**
1. In `useEffect`, load these from `platform_settings` alongside commission percentages.
2. In `handleSave`, upsert all 4 toggle keys alongside the commission rates.
3. In `fetchReferralsRemote` / commission payout code, read `referral_enabled` before processing.

---

### BUG-08 (HIGH) — `UserReferral.tsx` L2/L3 filter is overly complex and can miss nodes

**File:** `src/app/pages/user/UserReferral.tsx:34-40`

```tsx
// Current: rebuilds the tree client-side using referrerId chaining
const l2Referrals = referrals.filter(
  (r) => l1Referrals.some((l1) => l1.userId === r.referrerId) && r.level === 2
);
```

The `referral_network` RPC already returns the correct `level` field directly from the database. The client-side filter is redundant and brittle — it will miss nodes if the tree depth exceeds client-visible rows.

**Fix:**
```tsx
const l1Referrals = referrals.filter((r) => r.level === 1);
const l2Referrals = referrals.filter((r) => r.level === 2);
const l3Referrals = referrals.filter((r) => r.level === 3);
```

---

## 4. Medium-Priority Issues

---

### ISS-01 (MEDIUM) — No self-referral prevention

**Table:** `public.referrals`

There is no constraint preventing a user from referring themselves (creating a circular reference or self-entry). The `referral_network` RPC has no guard either.

**Fix:** Add a check constraint and/or function-level guard:
```sql
alter table public.referrals
  add constraint referrals_no_self_referral check (user_id <> referrer_id);
```

In the edge function referral insertion code:
```ts
if (referrerProfile.id === authData.user.id) {
  // Skip silently — self-referral attempt
}
```

---

### ISS-02 (MEDIUM) — No referral admin RLS policy for direct table access

**Migration:** `20260427120000_init_earntask_core.sql:155-157`

```sql
create policy "referrals_select_own"
  on public.referrals for select
  using (auth.uid() = user_id or auth.uid() = referrer_id);
```

Admins cannot run direct `select * from referrals` queries via the Supabase client — they must go through the security-definer RPC. This blocks the admin scoped-query fix for BUG-06.

**Fix:** Add:
```sql
create policy "referrals_select_admin"
  on public.referrals for select
  using (public.is_admin());
```

---

### ISS-03 (MEDIUM) — `navigator.clipboard.writeText` has no fallback

**File:** `src/app/pages/user/UserReferral.tsx:47-49`

The Clipboard API is unavailable over HTTP or in older browsers/webviews.

**Fix:**
```ts
const handleCopy = async () => {
  try {
    await navigator.clipboard.writeText(referralLink);
    toast.success("Referral link copied!");
  } catch {
    // Fallback: create a temporary textarea
    const ta = document.createElement("textarea");
    ta.value = referralLink;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    toast.success("Referral link copied!");
  }
};
```

---

### ISS-04 (MEDIUM) — Referral link does not persist across browser sessions if user doesn't sign up immediately

**Flow:** User opens `/ref/UABC123`, code stored in `localStorage`, user closes tab. Code survives localStorage but only as long as the user returns in same browser.

**Fix (MVP):** Keep current `localStorage` approach but also store as a session cookie with a 7-day expiry, or append `?ref=` to the `/sign-up` page URL so it's visible in the address bar.

---

### ISS-05 (MEDIUM) — `UserReferral.tsx` shows two separate "earnings" metrics that may confuse users

- **"Network Earnings"** (`totalNetworkEarnings`): sum of `earningsFromUser` from the RPC — what the **referred users** earned from tasks (basis for commission calc)
- **"My Commission"** (`totalCommission`): actual commission money **you received** from `transactions`

The labels are not clear enough. A user may expect "Network Earnings" to mean their own income from the network.

**Fix:** Rename to:
- "Network Volume" (what your referrals earned — the base for your commission)
- "My Commission" stays

---

## 5. Low-Priority / Polish Issues

---

### ISS-06 (LOW) — Commission rate display in `UserReferral` is hardcoded

**File:** `src/app/pages/user/UserReferral.tsx:61-63`

```tsx
<span className="font-semibold">20%</span> on direct invites · 
<span className="font-semibold">5%</span> on L2 · 
<span className="font-semibold">2%</span> on L3
```

These are hardcoded regardless of `platform_settings`. If an admin changes the rates, the user-facing banner shows wrong numbers.

**Fix:** Load commission settings from `platform_settings` (they're readable by all authenticated users) and display them dynamically.

---

### ISS-07 (LOW) — No empty-state message on "Commission History" tab when DB is working

When there are genuinely no commissions (new user), the empty state correctly shows "No commissions earned yet". This is fine — no code change needed here. ✅

---

### ISS-08 (LOW) — `referral_code` not shown to users anywhere except as part of the link

Users might want to share the code via text (WhatsApp, etc.) without a hyperlink. Consider adding a short code display line beneath the link input.

---

### ISS-09 (LOW) — Top Referrers in AdminReferrals uses `referrals.length` from scoped context

As noted in BUG-06, the `referrals` array is scoped to the logged-in user. Until BUG-06 is fixed, the top referrers table will only show entries from the admin's own network, not platform-wide.

---

## 6. Security Findings

| # | Severity | Finding | Location |
|---|---|---|---|
| S-01 | HIGH | No duplicate referral guard — a referral_code could be applied multiple times for the same user_id if the upsert races | Edge function `/auth/register-confirmed` |
| S-02 | MEDIUM | `referral_code` uniqueness is only a DB constraint; no app-level retry if constraint fails | Edge function, no retry logic |
| S-03 | MEDIUM | `referrals_select_own` policy doesn't let admin view the whole table directly (blocks audit tooling) | `init_earntask_core.sql` |
| S-04 | LOW | Referral link in QR code uses `user.id` (UUID) — should use opaque `referral_code` | `UserReferral.tsx` |

---

## 7. End-to-End Test Checklist

Run these checks after all fixes are applied:

### Happy Path
- [ ] Alice registers normally. Confirm `profiles.referral_code` is set (format `U<10 chars>`).
- [ ] Alice opens UserReferral page. Confirm link is `…/ref/U<10 chars>`, not a UUID.
- [ ] Bob visits Alice's link. Confirm `localStorage.pending_referral_code` is set.
- [ ] Bob registers. Confirm:
  - `profiles.referred_by = Alice.id`
  - `referrals` has row `(user_id=Bob, referrer_id=Alice, level=1)`
- [ ] Carol visits Bob's link and registers. Confirm:
  - `referrals` row `(user_id=Carol, referrer_id=Bob, level=1)`
  - `referrals` row `(user_id=Carol, referrer_id=Alice, level=2)`
- [ ] Alice's UserReferral page shows Bob in L1, Carol in L2.
- [ ] Admin approves Carol's task submission ($1.00 reward). Confirm:
  - Carol wallet += $1.00, `transactions` type=`earning` amount=1.00
  - Bob wallet += $0.20, `transactions` type=`commission` amount=0.20 (L1 20%)
  - Alice wallet += $0.05, `transactions` type=`commission` amount=0.05 (L2 5%)
- [ ] Alice's "My Commission" shows $0.05.
- [ ] Bob's "My Commission" shows $0.20.
- [ ] Admin changes L1 rate to 15%, saves. Re-approves another submission. Confirm new commission = $0.15 (not old $0.20).

### Edge Cases
- [ ] Self-referral attempt (Alice uses her own link to register another account) — should silently skip referral insertion.
- [ ] Expired/invalid referral code in URL — should silently ignore and register normally.
- [ ] User visits referral link, waits 30 min, registers — `localStorage` should still have the code.
- [ ] Copy button works over HTTP (not HTTPS) — fallback execCommand.
- [ ] QR code renders correctly and encodes the `referral_code`-based URL.

### Admin Panel
- [ ] AdminReferrals shows platform-wide referral count (not just admin's network).
- [ ] Commission % changes + Save persists to `platform_settings`.
- [ ] Toggle "Disable Referral Program" persists and is read on next page load.

---

## 8. Priority Fix Order

| Priority | Bug | Effort | Impact |
|---|---|---|---|
| 1 | BUG-03: Edge function ignores `referredBy` | Medium | Blocks all referral attribution |
| 2 | BUG-02: No `/ref/:code` route | Small | Blocks link capture |
| 3 | BUG-01: Link uses `user.id` not `referral_code` | Tiny | Wrong URLs in production |
| 4 | BUG-04: Commissions never paid | Large | Core money flow broken |
| 5 | BUG-05: RPC hardcodes rates | Small | Admin rate changes ignored |
| 6 | BUG-06: Admin sees own network only | Medium | Admin reporting wrong |
| 7 | BUG-07: Toggles not persisted | Small | Admin settings cosmetic only |
| 8 | BUG-08: Redundant L2/L3 filter | Tiny | Cleanup |
| 9 | ISS-01: No self-referral guard | Small | Fraud vector |
| 10 | ISS-02: No admin RLS on referrals | Small | Blocks admin queries |

---

## 9. Files to Change (Summary)

| File | Changes Required |
|---|---|
| `src/app/pages/user/UserReferral.tsx` | BUG-01 (use referralCode), BUG-08 (simplify L2/L3 filter), ISS-03 (clipboard fallback), ISS-06 (dynamic rates) |
| `src/app/App.tsx` | BUG-02 (add /ref/:code handler) |
| `src/app/pages/auth/Register.tsx` | BUG-03 (read & pass referredBy) |
| `supabase/functions/make-server-83992acc/index.ts` | BUG-03 (accept referredBy, insert referrals rows) |
| `src/lib/api/mutationApi.ts` | BUG-04 (call approve_submission RPC) |
| `src/app/pages/admin/AdminReferrals.tsx` | BUG-06, BUG-07 (platform-wide query + persist toggles) |
| `supabase/migrations/20260430100000_fix_referral_dynamic_rates.sql` | BUG-05 + ISS-01 + ISS-02 (new migration) |
| New migration `20260430110000_approve_submission_rpc.sql` | BUG-04 (approve_submission PL/pgSQL function) |

---

## 10. Remediation applied (2026-04-30 follow-up)

Root cause for “referred user never appears”: after `/auth/register-confirmed` correctly set `profiles.referred_by`, `referral_code`, and `referrals` rows, **`completeSupabaseOnboarding` performed a browser JWT `profiles` upsert** that could overwrite or default referral-related columns and interact badly with `guard_profile_sensitive_updates`.

| Change | Purpose |
|---|---|
| `src/lib/api/auth.ts` | Replaced post-signup **upsert** with a narrow **`update` only for KYC URLs / phone / address** so referral fields from the edge function are preserved. |
| `src/lib/referralCode.ts` | Single place to normalize invite input (uppercase opaque codes; lowercase UUID for legacy `/ref/:uuid` links). |
| `src/app/pages/auth/Register.tsx` | Visible **Invite code** field; merge priority: manual → `?ref=` → `pending_referral_code`. |
| `src/app/App.tsx` | `/ref/:path` capture accepts opaque codes and UUIDs; stores normalized value in `localStorage`. |
| `supabase/functions/make-server-83992acc/index.ts` | Referrer lookup: **case-insensitive opaque code** + **legacy UUID** fallback; use `maybeSingle`; **surface insert/update errors** to logs. |
| `supabase/migrations/20260430130000_grant_referral_network_execute.sql` | **`GRANT EXECUTE`** on `referral_network(uuid)` to `authenticated` if RPC was denied. |

**Deploy note:** Redeploy the Edge Function after pulling `make-server-83992acc` changes. Apply new migrations (`db push` / migrate) so the GRANT is live.
