# TasksCare Consultant Desk (frontend)

Standalone Vite + React + TypeScript SPA used by **consultants** to handle
live-chat support and tickets. This app is **deliberately separate** from
the main TasksCare worker/agent/admin SPA in `../../src/`.

## What's inside

- **Auth** — Supabase email/password sign-in, gated by `profiles.role` =
  `consultant` (admins are also allowed in for escalation).
- **Inbox** — three filters (Mine / Unassigned / All) with realtime updates
  via Supabase Realtime on `support_tickets`.
- **Ticket detail** — chat thread, internal-note toggle, status changer,
  claim ticket, customer info sidebar. Live updates via Realtime on
  `support_messages` for the open ticket.
- **Deep links** — open a specific ticket with **`?ticket=<uuid>`** (synced when you click a row; shareable URL for handoffs).
- **No service-role key in the browser**: writes go through RLS policies
  and three SECURITY DEFINER RPCs (`create_support_ticket`,
  `consultant_assign_ticket`, `consultant_set_ticket_status`).

## Local development

```bash
# from repo root
npm run consultant:install
cp consultant-desk/frontend/.env.example consultant-desk/frontend/.env.local
npm run consultant:dev
# desk runs on http://localhost:5182
```

**Dev sign-in:** from repo root run **`npm run seed:test-accounts:auto`** if `.env` has `SUPABASE_ACCESS_TOKEN` (Management API fetches `service_role`, does not store it), or **`npm run seed:test-accounts`** with `SUPABASE_SERVICE_ROLE_KEY` set. Then use **`test@consultant.com`** / **`Test@1234`**. Admins from the same seed (`test@admin.com`, etc.) can also open this desk.

The dev fallback in `src/lib/env.ts` points at the same Supabase project
the main app uses (`zrkulovinrubcegrnxwv`). For any production build you
**must** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the
deploy environment (the build will throw if they're missing).

## Build / typecheck

```bash
npm run consultant:typecheck
npm run consultant:build
# output → consultant-desk/frontend/dist
```

## Deploy (Cloudflare Pages)

```bash
# uses scripts/pages-load-env.sh just like the public/admin deploys
npm run cf:pages:deploy:consultant
```

Cloudflare project name defaults to `taskscare-consultant` and can be
overridden with `CLOUDFLARE_PAGES_PROJECT_CONSULTANT`.

Suggested production hostname: **`support.taskscare.com`**.

## Security checklist

- Anon key only in the browser bundle.
- RLS enforces ticket visibility per role (see
  `supabase/migrations/20260502203300_taskscare_support_system.sql` and
  `..._support_fixes.sql`).
- Internal notes (`support_messages.internal = true`) are excluded by the
  user SELECT policy, so users never see consultant-only notes.
- Ticket assignment and status changes use SECURITY DEFINER RPCs that
  re-check `profiles.role = 'consultant'` server-side.

## Folder map

```text
src/
├── api/          # Supabase queries + RPC wrappers (tickets, messages, profiles)
├── auth/         # Session provider + login page
├── components/   # Desk shell, badges, chat bubble/composer, sidebar, etc.
├── lib/          # Supabase client, env loader, cn() helper, date format
├── pages/        # InboxPage, TicketPage
├── styles/       # Tailwind 4 entry + design tokens
├── types/        # SupportTicket, SupportMessage, ProfileLite
├── App.tsx       # Auth gate → DeskShell → Inbox + TicketPage
└── main.tsx
```
