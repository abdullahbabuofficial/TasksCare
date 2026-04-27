# Edge Functions vs database API

- **Hono app** in `supabase/functions/make-server-83992acc/` handles **email OTP** and KV-backed verification. Configure **`CORS_ALLOWED_ORIGINS`** (comma-separated) instead of open `*` in production.
- **Business CRUD** (tasks, wallet, submissions) is intended to use **PostgREST** via `@supabase/supabase-js` with **RLS** on `public.*` tables (see migrations), not a second REST layer in the same function unless you add routes intentionally.
- **Idempotency** and **double-spend** protection for money movements should live in the database (constraints, row locks, or a dedicated `ledger` with serializable transactions), not only in the client.
