# TasksCare Task System Repair Tracker

Date: 2026-05-29

Source audit: `docs/TASKS_FRONTEND_BACKEND_AUDIT_2026-05-29.md`

## Coordination Rules

- Main rollout owns this tracker and final integration.
- Worker agents must not edit this tracker directly.
- Workers must keep file ownership disjoint and must not revert unrelated changes.
- Every finished task needs code references, validation notes, and any remaining blocker.

## Agent Assignments

| Agent | Owner | Scope | Files / Areas | Status |
|---|---|---|---|---|
| Agent A (Banach) | Backend and RLS | Harden task visibility and private proof storage policies | `supabase/migrations/**` | Patch returned |
| Agent B (Plato) | Proof API and review data | Move proof uploads toward private storage and fix joined submission fetch/signing | `src/lib/api/mutationApi.ts`, `src/lib/api/mappers.ts` | Patch returned |
| Agent C (Boyle) | Worker/agent UX | Fix worker task visibility/status UX and agent finance labels without touching storage SQL | `src/lib/api/remoteData.ts`, `src/app/pages/user/**`, `src/app/pages/agent/AgentHome.tsx`, `src/app/pages/agent/AgentWallet.tsx`, `src/app/pages/agent/AgentReports.tsx` | Patch returned |
| Main | Integration | Tracker, review, conflict resolution, validation, final report | all touched files after worker return | In Progress |

## Priority Backlog

### P0 - Worker Cannot See Broken Tasks

- [x] Backend/RLS ensures normal workers only see open tasks: `available`, `slots_available > 0`, not expired.
- [x] Frontend user task query also filters out expired/full tasks.
- [ ] Current live stale/full task rows have a safe remediation plan before production mutation.

### P0 - Proof Screenshots Must Not Be Public

- [x] Proof uploads use private `task-proofs` bucket, not public `avatars`.
- [x] Submission rows store private proof object paths for new uploads.
- [x] Admins and owning agents can view proofs via signed URLs.
- [ ] Non-owners cannot read proof objects.

### P1 - Submission Review Data Must Be Complete

- [x] Agent review list fetches task title and worker profile.
- [x] Admin submission list fetches task title and worker profile.
- [ ] Fetch errors are visible instead of silently looking empty.

### P1 - Task Lifecycle Mutations Must Be Audited

- [x] Remove production direct-create fallback from `safeTaskApi`.
- [ ] Replace direct status/delete mutations with audited RPCs or honest disabled UI.
- [ ] Add follow-up RPC tasks where backend work is too large for this pass.

### P1 - Worker Task State Must Match Backend Reality

- [x] User task page separates available tasks from user submissions.
- [x] In-progress/completed counts come from submissions, not task row statuses.
- [x] Local-only Start Task is either removed or converted into persisted attempts.

### P1 - Agent Finance Labels Must Match Escrow

- [x] Agent wallet/home separates available wallet, locked unspent campaign budget, spent payouts, and refunded budget.
- [x] Reports use raw dates/approved submissions or explicitly mark estimates.

## Integration Checklist

- [x] Review Agent A patch.
- [x] Review Agent B patch.
- [x] Review Agent C patch.
- [x] Resolve conflicts and align contracts.
- [x] Run `npm run typecheck`.
- [x] Run `npm run lint`.
- [x] Run `npm run test`.
- [x] Run `npm run build`.
- [x] Run `node scripts/audit-rpcs.mjs`.
- [x] If migrations changed, run or document `npx supabase@latest db lint --linked`.

## Current Notes

- Live read-only audit found `3` expired tasks and `2` no-slot tasks still marked `available`.
- Live storage check found `avatars` public and `task-proofs` private.
- No production data mutations are approved in this tracker yet.
- Main integration removed the unsafe direct-create fallback from `src/lib/api/safeTaskApi.ts`; task creation now requires `create_task_atomic`.
- Main integration removed the unsafe direct-submit fallback from `src/lib/api/mutationApi.ts`; proof submission now requires `submit_task_proof_atomic`.
- Main integration added review profile SELECT policy support and refreshed the task filter drawer statuses for the new user task tabs.
- Validation passed locally: `typecheck`, `lint`, `test`, `build`, `node scripts/audit-rpcs.mjs`.
- `npm run test:e2e:money-flow` launched but skipped all live E2E cases because `SUPABASE_SERVICE_ROLE_KEY` and `VITE_SUPABASE_ANON_KEY` are not present in this shell.
- `npx supabase@latest db lint --linked` could not run from the shell because `SUPABASE_ACCESS_TOKEN` is not present locally. Supabase MCP project discovery confirmed `TaskCare` project `zrkulovinrubcegrnxwv`; MCP advisors still report pre-existing live lints including the old `tasks_select_published` policy until this new migration is deployed.
