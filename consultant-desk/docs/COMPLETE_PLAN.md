# Consultant desk — complete plan (separate frontend)

This document defines how TasksCare adds a **consultant** role, **tickets + live chat**, and a **brand-new frontend** that does not mix with the existing public/user/agent/admin SPA.

---

## 1. Goals

| Goal | Detail |
|------|--------|
| **User support** | Authenticated users open tickets, send messages, see history; optional realtime updates. |
| **Consultant operations** | Consultants see queues, claim/assign tickets, reply, add internal notes, change status. |
| **Isolation** | Consultant UI lives only under `consultant-desk/frontend/` (or future split repo), **not** in `src/app/`. |
| **Security** | RLS-first; consultants never use the service role in the browser; admins retain escalation paths. |

---

## 2. Target folder layout (repository)

Everything under **`consultant-desk/`** is the consultant product boundary.

```text
consultant-desk/
  README.md
  docs/
    COMPLETE_PLAN.md          # This file
  frontend/                   # NEW Vite app (scaffold when implementation starts)
    index.html
    package.json              # Own deps; may use npm workspaces or standalone
    vite.config.ts
    src/
      main.tsx
      App.tsx
      lib/
        supabaseClient.ts     # anon key only; same project URL as main app
      routes/                 # Login, Inbox, Ticket detail, Settings
      components/               # Chat thread, queue list, composer — desk-only UI
    public/
```

**Main app** (`src/` at repo root): only **end-user** support surfaces (e.g. replace stub “Live Chat” in `UserHelp` with real ticket + thread). **No** consultant pages there.

**Supabase** (repo root, unchanged location):

```text
supabase/migrations/          # New migration(s): support tables + RLS + consultant role
supabase/functions/           # Optional: notify on new message (email/push)
```

Optional later (if duplication hurts):

```text
packages/support-db-types/    # Shared generated types — NOT shared React components
```

---

## 3. Current codebase context (baseline)

- **Roles today** (see `src/lib/roles.ts` / `profiles.role`): `user` | `agent` | `admin`. **Consultant does not exist** yet.
- **Public contact**: `contact_messages` + `submit_contact_message` RPC — admin-only read; not a full ticket thread.
- **User help**: “Live Chat” is a **toast stub**, not realtime chat.
- **Deploy pattern**: Cloudflare Pages — `taskscare-frontend` (public), `taskscare-admin` (admin). Consultant desk should get a **third Pages project** (e.g. `taskscare-consultant` or deploy target `support.taskscare.com`).

---

## 4. Data model (Supabase / Postgres)

### 4.1 Roles and identity

**Option A — Fastest:** extend `profiles.role` with `'consultant'` (check constraint migration) and branch RLS with `auth.uid()` role checks.

**Option B — Stricter separation:** keep coarse roles and add `support_staff` (`user_id`, `active`, `tier`, …); policies reference this table.

**Recommendation:** start with **Option A** for speed; move to **Option B** if consultants must exist without touching `profiles.role` semantics.

### 4.2 Tables (MVP)

**`support_tickets`**

- `id` (uuid, PK)
- `user_id` (uuid, FK → `auth.users` / `profiles`)
- `subject` (text)
- `category` (text, optional enum in DB)
- `priority` (text or enum: `low` | `normal` | `high` | `urgent`)
- `status` (enum: `open` | `pending_user` | `pending_staff` | `resolved` | `closed`)
- `source` (enum: `app` | `web` | `contact_form`)
- `assignee_id` (uuid, nullable, FK → profiles — consultant)
- `created_at`, `updated_at`, `last_message_at` (timestamptz)
- Optional: `first_response_at` for SLA metrics

**`support_messages`**

- `id` (uuid, PK)
- `ticket_id` (uuid, FK → `support_tickets` ON DELETE CASCADE)
- `author_id` (uuid)
- `author_role` (enum: `user` | `consultant` | `system`)
- `body` (text)
- `internal` (boolean, default false) — **consultant-only** when true
- `created_at` (timestamptz)
- Optional: `attachments` (jsonb array of storage paths)

**Indexes:** `(ticket_id, created_at)`, `(assignee_id, status)`, `(user_id, updated_at DESC)`.

### 4.3 Linking public contact form (optional phase)

- On `submit_contact_message` success, optionally create a **`support_tickets`** row (source `contact_form`) and first **user** message — or keep `contact_messages` and add `ticket_id` FK for merge. Pick one path to avoid two competing inboxes.

### 4.4 Realtime

- Enable **Supabase Realtime** for `support_messages` (and optionally `support_tickets` for status/assignee).
- **RLS** must filter so subscribers only receive rows they are allowed to see.

---

## 5. Row Level Security (outline)

Policies must be explicit; below is behavioral intent — exact SQL belongs in migrations.

| Actor | `support_tickets` | `support_messages` |
|-------|---------------------|----------------------|
| **Ticket owner (user)** | `SELECT` own rows; `INSERT` create ticket (or via RPC); `UPDATE` limited fields if any | `SELECT` where `ticket_id` owned; `INSERT` non-internal messages |
| **Consultant** | `SELECT` tickets in allowed set (e.g. assigned to self **or** unassigned pool per product rules); `UPDATE` assignee, status | `SELECT` all messages on visible tickets; `INSERT` reply; `INSERT` internal=true |
| **Admin** | Full read; optional full update | Full read/write |
| **Anonymous** | No access | No access |

Use **SECURITY DEFINER RPCs** sparingly for atomic actions: “create ticket + first message”, “assign to me”, “close ticket”.

---

## 6. Consultant frontend (new app only)

### 6.1 Tech stack (aligned with org)

- **Vite + React + TypeScript** (same as main app for hiring/tooling consistency).
- **Supabase JS** client with **anon key** only.
- **React Router** (or equivalent) for `/login`, `/inbox`, `/tickets/:id`.
- Styling: **new design system** under `consultant-desk/frontend/` — do not import main app CSS bundles.

### 6.2 Core screens (MVP)

1. **Login** — Supabase email/password or magic link (match org policy).
2. **Inbox** — tabs: Unassigned / Mine / All (if policy allows); sort by `last_message_at`.
3. **Ticket detail** — message thread, composer, internal note toggle, status + assign self.
4. **User sidebar (read-only)** — profile snippet, link-outs to admin tools **only if** consultant JWT allows (or hide).

### 6.3 Phase 2+ features

- Canned responses, tags, SLA display, file uploads (Storage bucket with RLS), transfer ticket, after-hours banner, metrics dashboard (admin or consultant lead).

---

## 7. Main app changes (user-only; still root `src/`)

- **UserHelp** (or dedicated Support route): real **create ticket** + **message list** + Realtime subscription — **no** consultant UI.
- Optional: deep link “Open support” from push notifications using `ticket_id`.

These changes **do not** add files under `consultant-desk/` to the main bundle; they only call the same tables/RPCs as the customer.

---

## 8. Deployment and environments

| Piece | Suggested setup |
|-------|------------------|
| **Hostname** | e.g. `https://support.taskscare.com` (DNS + Cloudflare Pages custom domain) |
| **Build** | `cd consultant-desk/frontend && npm run build` (after scaffold) |
| **CI** | Separate job or workflow file: build consultant app, deploy to **third** Pages project |
| **Env vars** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — same project as main app; **no** service role |

Mirror patterns from `scripts/cloudflare-pages-deploy.sh` / `with-pages-env.sh` for the new project name (e.g. `CLOUDFLARE_PAGES_PROJECT_CONSULTANT`).

---

## 9. Security checklist

- [ ] No service role key in consultant (or main) client bundles.
- [ ] RLS tested for: user A cannot read user B’s tickets; consultant cannot read arbitrary profiles beyond policy.
- [ ] `internal` messages never returned to user clients (queries + RLS).
- [ ] Rate limits on ticket/message creation (RPC or Edge Function) to prevent abuse.
- [ ] Storage bucket policies if attachments are added.

---

## 10. Implementation phases

| Phase | Deliverable |
|-------|-------------|
| **0** | This plan + empty `consultant-desk/frontend/` reserved (done when scaffold lands). |
| **1** | Migration: `support_tickets`, `support_messages`, indexes, RLS, `consultant` role (or `support_staff`), Realtime publication. |
| **2** | RPCs: create ticket + first message, post message, assign, update status. |
| **3** | Scaffold `consultant-desk/frontend` Vite app: auth shell + inbox + ticket view (happy path). |
| **4** | Main app: replace stub live chat with real user ticket UI + Realtime. |
| **5** | Cloudflare Pages project + deploy script + DNS. |
| **6** | Optional: contact form → ticket bridge; admin escalation UI; metrics. |

---

## 11. Explicit non-goals (for v1)

- Embedding the consultant app inside the main SPA **as routes** — **out of scope** (violates separation).
- Sharing React page components between main app and consultant app — **out of scope**; shared **types** only if needed.
- Replacing a full enterprise CRM (Zendesk/Intercom) — **out of scope** unless product later chooses a vendor.

---

## 12. Documentation maintenance

When the consultant app is scaffolded, add to `consultant-desk/frontend/README.md`: local `npm run dev`, env vars, and deploy command. Update root `INSTRUCTIONS.md` **Canonical Files** / **Production Surfaces** table with the new hostname and Pages project name once live.
