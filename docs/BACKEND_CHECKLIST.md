# Backend implementation checklist

Use this together with the in-app [`SupabaseTODODashboard`](../src/app/components/SupabaseTODODashboard.tsx) for detailed UI tasks.

## Done in repo

| Item | Location |
|------|----------|
| Initial Postgres schema (profiles, tasks, submissions, transactions, referrals, notifications) | [`supabase/migrations/20260427120000_init_earntask_core.sql`](../supabase/migrations/20260427120000_init_earntask_core.sql) |
| `auth.users` → `profiles` trigger | [`supabase/migrations/20260427120100_auth_user_profile.sql`](../supabase/migrations/20260427120100_auth_user_profile.sql) |
| Email OTP Edge routes | [`supabase/functions/make-server-83992acc/index.tsx`](../supabase/functions/make-server-83992acc/index.tsx) — configure `CORS_ALLOWED_ORIGINS` for production |
| Supabase client + remote reads (optional) | [`src/lib/api/`](../src/lib/api/) — enable with `VITE_USE_SUPABASE_DATA=true` |

## Architecture note (PostgREST vs Edge)

- **Default:** CRUD on tables via Supabase client + **RLS**; Storage for proofs/avatars; Realtime if needed.
- **Edge Functions:** Keep OTP, webhooks, Resend, and any logic that must not be exposed in PostgREST. See [`docs/PROJECT_AUDIT_2026.md`](PROJECT_AUDIT_2026.md).

## You still need to

1. **New project / clone:** apply migrations (`supabase db push`, MCP `apply_migration`, or run SQL from `supabase/migrations/`). Confirm tables exist before turning on `VITE_USE_SUPABASE_DATA=true`.
2. **Edge secrets:** set `RESEND_API_KEY` (and production `CORS_ALLOWED_ORIGINS` if not using default dev CORS) in the Supabase Dashboard for the OTP function.
3. Wire **Supabase Auth** (or your IdP) so `profiles` rows exist for real users; optional OTP can remain custom until you unify on magic link.
4. Replace remaining `mockData` usage page-by-page; **User / Tasks** already reads remote tasks when the env flag is on.
