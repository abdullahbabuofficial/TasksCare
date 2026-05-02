# Consultant desk (separate product)

This directory is the **home for the consultant support product**:
realtime live chat and ticket handling for end users. It is
**intentionally not part** of the main TasksCare Vite app (`../src/`).
No shared routes, no shared SPA bundle.

## Contents

| Path | Purpose |
|------|---------|
| [`docs/COMPLETE_PLAN.md`](./docs/COMPLETE_PLAN.md) | Full architecture, database, phases, deployment, and security plan |
| [`frontend/`](./frontend/) | Standalone Vite SPA — installed, builds clean, ready to deploy |

## Backend pieces (live in the root `supabase/` tree, not here)

| Migration | Adds |
|-----------|------|
| `20260502203300_taskscare_support_system.sql` | `support_tickets`, `support_messages`, indexes, base RLS, Realtime publication |
| `20260502204000_taskscare_support_fixes.sql` | Adds `'consultant'` to `profiles.role` check, fixes user message RLS to hide `internal` notes, adds `last_message_at` trigger and the three SECURITY DEFINER RPCs |

Both migrations are applied on the production Supabase project
`zrkulovinrubcegrnxwv`.

## Quick commands (run from repo root)

```bash
# Install desk deps
npm run consultant:install

# Local dev (http://localhost:5182)
npm run consultant:dev

# Production build
npm run consultant:build

# Deploy to Cloudflare Pages (project: taskscare-consultant)
npm run cf:pages:deploy:consultant
```

## Principle

- **Same Supabase project** as the main app (auth + Postgres + Realtime).
- **Different origin** (e.g. `support.taskscare.com`) and **different
  Cloudflare Pages project** (`taskscare-consultant`).
- **No imports** between `consultant-desk/frontend/src/*` and the main
  `src/app/*` tree. They share at most types in concept; no React code.
