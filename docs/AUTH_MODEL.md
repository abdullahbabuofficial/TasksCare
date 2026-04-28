# Auth Model

## Decision Status

- Status: Accepted
- Date: 2026-04-28
- Decision: Use browser anon client + Postgres RLS with `public.profiles.role` and `public.is_admin()` for admin authorization.
- Rejected alternative: Browser calls routed through a service-role admin API for routine admin CRUD.

Rationale:
- Keeps authorization centralized in SQL policies and reduces backend duplication.
- Avoids exposing privileged server patterns to normal dashboard reads/writes.
- Preserves a clear boundary where service-role is used only in trusted server contexts.

## Overview

TasksCare uses **Supabase Auth** for authentication and **Row Level Security (RLS)** for authorization. Admin privilege is determined by a `role` column in the `public.profiles` table — no JWT custom claims or separate auth roles are required.

---

## Role Hierarchy

| Role    | Description                                  |
| ------- | -------------------------------------------- |
| `user`  | Default role for all new sign-ups            |
| `agent` | Task poster / campaign manager               |
| `admin` | Platform administrator — full moderation access |

---

## How `is_admin()` Works

A stable, security-definer Postgres function reads the calling user's profile row:

```sql
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
    and role = 'admin'
  );
$$;
```

- `security definer` means the function runs as its owner (postgres), so it can always read `profiles` even if the caller's own RLS policy would block them.
- `stable` allows Postgres to cache the result within a single query, keeping RLS overhead low.
- All admin RLS policies call `public.is_admin()` in their `using` / `with check` expressions.

---

## Promoting a User to Admin

Connect to your Supabase project's SQL editor (or use `supabase db` CLI) and run:

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin@example.com';
```

> **Note:** The change takes effect on the user's next request — no token refresh or re-login is required because `is_admin()` reads the database at query time.

---

## How Admin Pages Should Call Supabase

Admin pages use the **same anon/browser client** as regular users. RLS policies handle authorization transparently.

```ts
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

const supabase = getSupabaseBrowserClient();

// Fetch all profiles — succeeds only if the logged-in user has role='admin'
const { data, error } = await supabase.from('profiles').select('*');
```

No special headers, tokens, or client configuration are needed. If the user is not an admin, PostgREST returns an empty result set (not an error), because the RLS policy simply filters them out.

### Tables with admin policies

| Table              | Admin can…                                  |
| ------------------ | ------------------------------------------- |
| `profiles`         | SELECT all, UPDATE all                      |
| `tasks`            | SELECT all, UPDATE all, DELETE              |
| `task_submissions` | SELECT all, UPDATE (approve / reject)       |
| `transactions`     | SELECT all, INSERT (wallet adjustments)     |
| `referrals`        | SELECT all                                  |
| `notifications`    | INSERT (send system notifications)          |
| `announcements`    | Full access (INSERT, UPDATE, DELETE, SELECT)|
| `audit_log`        | SELECT all, INSERT                          |

---

## Service-Role Usage

The **service-role key** bypasses RLS entirely and should only be used in:

- **Server-side Edge Functions** that need unrestricted database access (e.g., scheduled jobs, webhook handlers, trigger emulation).
- **Database migrations** and seed scripts run via the Supabase CLI.

Never expose the service-role key to the browser or include it in client-side code.

```ts
// Edge Function only — never in browser code
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!, // server-side only
);
```

---

## Additional Admin Tables

### `announcements`

Platform-wide banners/messages. Admins manage all rows; authenticated users can read rows where `active = true`.

### `audit_log`

Immutable log of admin actions (approvals, rejections, wallet adjustments, etc.). Only admins can read or insert. Edge Functions may also write to this table using the service-role client.

**Suggested fields to log:**

```ts
await supabase.from('audit_log').insert({
  actor_id: adminUserId,
  action: 'submission.approved',
  target_table: 'task_submissions',
  target_id: submissionId,
  details: { reward_usd: 1.5 },
});
```
