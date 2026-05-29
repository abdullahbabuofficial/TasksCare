# TasksCare Tasks Frontend And Backend Audit

Date: 2026-05-29

Scope: task-facing user pages, agent campaign/task pages, admin task/submission pages, shared task API modules, task-related Supabase schema/RLS/RPCs, and live read-only Supabase checks for project `zrkulovinrubcegrnxwv`.

No production writes were performed during this audit.

## Route And Surface Map

| Role | Main route/tab | Primary files |
|---|---|---|
| User | `/tasks`, `/tasks/view` | `src/app/pages/user/UserTasks.tsx`, `src/app/pages/user/TaskDetails.tsx`, `src/app/components/TaskCard.tsx`, `src/app/components/FilterDrawer.tsx` |
| Agent | `/tasks`, `/tasks/new`, `/reviews`, `/wallet`, `/reports` | `src/app/pages/agent/AgentTaskList.tsx`, `CreateTask.tsx`, `AgentReviews.tsx`, `AgentHome.tsx`, `AgentWallet.tsx`, `AgentReports.tsx` |
| Admin | `/tasks`, `/tasks/new`, `/submissions`, `/reports`, `/agents` | `src/app/pages/admin/AdminTasks.tsx`, `AdminSubmissions.tsx`, `AdminReports.tsx`, `AdminAgents.tsx` |
| Shared API | Supabase fetch/mutation layer | `src/lib/api/remoteData.ts`, `src/lib/api/safeTaskApi.ts`, `src/lib/api/mutationApi.ts`, `src/lib/api/mappers.ts`, `src/lib/models.ts` |
| Backend | Task tables/RPCs/RLS | `public.tasks`, `public.task_submissions`, `create_task_atomic`, `submit_task_proof_atomic`, `approve_submission`, `agent_approve_submission`, `agent_reject_submission`, `approve_task_publish`, `reject_task_review`, `archive_task` |

## Live Backend Snapshot

Read-only Supabase checks confirmed:

| Check | Result |
|---|---|
| Task/submission tables exist | `profiles`, `tasks`, `task_submissions`, `transactions` are present |
| Task RPCs exist live | All canonical task RPCs listed above exist |
| Current task statuses | `available = 5`, `expired = 4`, `pending_review = 1` |
| Current submission statuses | `approved = 10` |
| Dead tasks still marked available | `3` available tasks have `expires_at < now()` |
| Full tasks still marked available | `2` available tasks have `slots_available <= 0` |
| Bad slot/economic rows | `0` bad slot ranges, `0` non-positive rewards/slot counts |
| Duplicate task/user submission groups | `0` |
| Orphan submissions | `0` |
| Storage buckets | `avatars` is public; `task-proofs` exists and is private |

## Critical Findings

### TASK-AUDIT-01 - Workers can see stale or full tasks

Severity: P0

Evidence:
- User task fetch in `src/lib/api/remoteData.ts:141-150` filters only `status = "available"`.
- `submit_task_proof_atomic` rejects expired/no-slot tasks in `supabase/migrations/20260502150000_taskscare_task_review_queue.sql:238-250`.
- Live DB currently has `3` expired-but-available tasks and `2` no-slot-but-available tasks.

Impact: workers can open a task that appears available, upload proof, and then receive backend rejection like "Task has expired" or "Task has no remaining slots". This creates trust and support issues.

Fix tasks:
- [ ] Add a canonical worker-visible task RPC or view that requires `status = 'available'`, `slots_available > 0`, and `(expires_at is null or expires_at > now())`.
- [ ] Change `listTasksRemote()` user scope to call that RPC/view instead of direct `.from("tasks")`.
- [ ] Schedule or explicitly run `auto_expire_tasks()` through Supabase cron/Edge/admin maintenance.
- [ ] Add a migration/maintenance script to close currently stale `available` rows safely and refund unspent agent escrow where needed.

### TASK-AUDIT-02 - Proof screenshots are uploaded to the public avatar bucket

Severity: P0

Evidence:
- `submitTaskProofRemote` uses `AVATAR_STORAGE_BUCKET = "avatars"` in `src/lib/api/mutationApi.ts:515`.
- Proof files are uploaded to `${userId}/proofs/...` and converted with `getPublicUrl()` in `src/lib/api/mutationApi.ts:550-560`.
- Live storage check shows `avatars` is public and `task-proofs` is private.

Impact: task proof screenshots can contain usernames, dashboards, emails, or account details. Storing them under a public bucket is a privacy risk.

Fix tasks:
- [ ] Switch proof uploads to the private `task-proofs` bucket.
- [ ] Store object paths, not permanent public URLs, in `task_submissions`.
- [ ] Add a signed URL RPC/API for admins and owning agents.
- [ ] Backfill/migrate existing proof objects out of `avatars/proofs` where possible, then invalidate old public URLs.
- [ ] Add storage RLS/policies tests for worker upload, admin read, owning-agent read, and non-owner denial.

### TASK-AUDIT-03 - Task RLS exposes every task row to any authenticated account

Severity: P1

Evidence:
- Live policy `tasks_select_published` has `using (auth.role() = 'authenticated')`.
- The policy name says published, but the predicate does not restrict by task status, expiry, slots, creator, or role.

Impact: frontend filtering hides most non-worker rows, but RLS is the real security boundary. Any authenticated user can directly query pending-review, paused, expired, and rejected task rows.

Fix tasks:
- [ ] Replace task SELECT RLS with: public worker rows only when active/open, creator can read own rows, admin can read all.
- [ ] Add regression SQL checks proving a normal worker cannot read pending-review/rejected/paused/expired rows.
- [ ] Keep admin/agent queries working through role-aware policies or SECURITY DEFINER read RPCs.

### TASK-AUDIT-04 - Direct task updates/deletes bypass lifecycle RPC semantics

Severity: P1

Evidence:
- `updateTaskStatusRemote` directly updates `tasks.status` in `src/lib/api/mutationApi.ts:96-105`.
- `deleteTaskRemote` directly deletes from `tasks` in `src/lib/api/mutationApi.ts:108-111`.
- `AdminTasks` bulk approve/pause/reject uses direct status/delete paths in `src/app/pages/admin/AdminTasks.tsx:148-160`.
- `AgentTaskList` pause/delete/edit paths call direct table mutations in `src/app/pages/agent/AgentTaskList.tsx:47-64`.
- `safeTaskApi` still has a non-atomic direct insert fallback in `src/lib/api/safeTaskApi.ts:48-83`.

Impact: task creation/publish/archive/reject flows are supposed to be audited and escrow-safe. Direct updates and deletes can miss audit logs, refunds, approval rules, or expected user-facing errors.

Fix tasks:
- [ ] Remove the `create_task_atomic` direct-insert fallback from production code.
- [ ] Replace direct delete with `archive_task` or an audited admin reject/archive RPC.
- [ ] Replace generic status update with role-specific audited RPCs: `agent_pause_task`, `agent_resume_task`, `admin_pause_task`, `admin_resume_task`.
- [ ] Hide or disable agent delete when RLS will reject it; present archive/cancel semantics instead.
- [ ] Add tests that direct table mutation attempts fail for normal users and non-owner agents.

## High Priority Findings

### TASK-AUDIT-05 - Admin and agent submission review pages fetch incomplete rows

Severity: P1

Evidence:
- `fetchSubmissionsForAgent` joins task title but not submitter profile in `src/lib/api/mutationApi.ts:728-737`.
- `fetchSubmissionsForAdmin` selects only `*` in `src/lib/api/mutationApi.ts:740-748`.
- `mapSubmissionRow` falls back to `"Task"`, `"User"`, and raw `created_by` when joins are absent in `src/lib/api/mappers.ts:381-389`.

Impact: admin and agent review pages can show generic user/task labels, weak agent names, and lower-quality fraud/review context. It also makes search by user/task unreliable when the helper fetch wins over context fallback.

Fix tasks:
- [ ] Replace both helpers with one joined query/RPC returning task title, task creator profile, submitter profile, reward, proof path, note, status, and timestamps.
- [ ] Update `AgentReviews` and `AdminSubmissions` to show loading/error/empty states instead of silently returning `[]` on fetch errors.
- [ ] Add search coverage for joined submitter name and task title.

### TASK-AUDIT-06 - User task state is conflated between task rows and submission rows

Severity: P1

Evidence:
- `UserTasks` counts `in_progress`, `submitted`, and `approved` from `tasks.status` in `src/app/pages/user/UserTasks.tsx:44-60`.
- Live task statuses are only `available`, `expired`, and `pending_review`.
- User submissions have their own statuses: `pending`, `approved`, `rejected`, `flagged`.

Impact: "In Progress" and "Completed" on the worker tasks page can be permanently wrong because completion belongs to `task_submissions`, not `tasks`.

Fix tasks:
- [ ] Split worker task data into "available tasks" and "my submissions".
- [ ] Rename worker task tabs to real lifecycle states: Available, Submitted, Approved, Rejected.
- [ ] Derive completed/in-review counts from `task_submissions`.
- [ ] Add a "My submitted tasks" view or section so workers can find pending proofs after submission.

### TASK-AUDIT-07 - Start Task is local-only and not recoverable

Severity: P1

Evidence:
- `TaskDetails` uses local `taskStatus: "view" | "started"` only in `src/app/pages/user/TaskDetails.tsx:62-68`.
- `handleStartTask` only sets local state and toasts in `src/app/pages/user/TaskDetails.tsx:136-142`.

Impact: refreshing, navigating away, or opening the same task elsewhere loses the started state. There is no reservation, timeout, or "continue task" behavior.

Fix tasks:
- [ ] Decide product behavior: either remove "Start Task" and let users submit proof directly, or add a persisted `task_attempts`/`start_task` flow.
- [ ] If adding attempts, include timeout, per-user active-attempt limits, and UX for "continue" or "discard".
- [ ] Keep slot decrement on approval unless product intentionally reserves slots at start.

### TASK-AUDIT-08 - Agent wallet and task analytics use the wrong budget model

Severity: P1

Evidence:
- `AgentWallet` calls `rewardUSD * (totalSlots - slotsAvailable)` "locked" and subtracts it from `user.walletUSD` in `src/app/pages/agent/AgentWallet.tsx:16-27`.
- `AgentHome` uses the same filled-slot math for budget used/locked in `src/app/pages/agent/AgentHome.tsx:27-38` and `src/app/pages/agent/AgentHome.tsx:74-83`.
- Backend escrow reserves budget at task creation, then approvals consume slots. `slotsAvailable` is the unfilled remainder, not the amount locked/spent label by itself.

Impact: agent wallet can understate available funds or show negative/incorrect locked balance. "Spent", "locked", and "allocated" are mixed together.

Fix tasks:
- [ ] Define agent wallet cards as: Available wallet, Locked unspent campaign budget, Spent/approved payouts, Refunded.
- [ ] Compute locked unspent from open/pending task remainder or from transaction metadata (`task_budget_reserved` minus refunds/approved payouts).
- [ ] Use approved submission/earning transactions for spent/payout totals.
- [ ] Add a reconciliation helper/RPC for agent campaign finance so all agent pages use the same numbers.

## Medium Priority Findings

### TASK-AUDIT-09 - Admin task filters miss real statuses

Severity: P2

Evidence:
- `AdminTasks` has tabs for `pending_review`, `available`, `paused`, and `expired`.
- The filter dropdown includes `pending`, not `pending_review`, in `src/app/pages/admin/AdminTasks.tsx:458-466`.
- `StatusBadge` supports `rejected`, but `AdminTasks` has no rejected tab/filter.

Impact: admins can approve/reject pending tasks in the tab, but filtering by pending status will not find them. Rejected tasks are hard to inspect.

Fix tasks:
- [ ] Replace `pending` filter value with `pending_review`.
- [ ] Add `rejected` to task filters and admin tabs or archived view.
- [ ] Normalize labels through one task-status map used by `StatusBadge`, `AdminTasks`, `AgentTaskList`, and `FilterDrawer`.

### TASK-AUDIT-10 - Reports use presentation data that does not match task events

Severity: P2

Evidence:
- `AgentReports` builds daily spent from `transaction.date?.startsWith(dateStr)` in `src/app/pages/agent/AgentReports.tsx:30-39`, but mapped transaction dates are localized display strings.
- `AgentReports` counts "completed" by task creation date, not approved submission date, in `src/app/pages/agent/AgentReports.tsx:38`.
- `AdminReports` task revenue distribution sums reward per task, not approved payout or reserved/spent amount, in `src/app/pages/admin/AdminReports.tsx:104-118`.

Impact: charts can show zeros or misleading task performance even when live submissions exist.

Fix tasks:
- [ ] Keep raw ISO timestamps in `Transaction` and `Submission` models for charting.
- [ ] Build report metrics from approved submissions and transaction metadata, not display strings.
- [ ] Add backend aggregate RPCs for admin/agent task analytics rather than deriving all reporting from limited context arrays.

### TASK-AUDIT-11 - Frontend and database task type/status contracts are loose

Severity: P2

Evidence:
- Database has `tasks_difficulty_check`, but no task status check constraint in live constraints.
- Frontend normalizes unknown task statuses back to `available` in `src/lib/api/mappers.ts:170-178`.
- Frontend has a broader `TaskStatus` union than the actual task table lifecycle in `src/app/components/StatusBadge.tsx:4-12`.

Impact: a bad status row can silently become available in the UI, which is risky for a money-flow product.

Fix tasks:
- [ ] Add a `tasks_status_check` constraint for canonical statuses.
- [ ] Change `normalizeStatus` to surface unknown statuses as an error/unknown badge instead of converting to available.
- [ ] Add type-level constants generated from one shared status list.

### TASK-AUDIT-12 - Stale demo/docs still describe old task APIs

Severity: P2

Evidence:
- `src/app/components/SupabaseTODODashboard.tsx` still references old `/make-server-83992acc/tasks` endpoint-style TODOs.
- `supabase/migrations/20260502190000_taskscare_marketing.sql` text says `submit_task_proof_atomic` decrements slots, while the current money flow decrements on approval.

Impact: future work can follow outdated docs and reintroduce old API assumptions.

Fix tasks:
- [ ] Update or remove task-related stale demo checklist entries.
- [ ] Correct marketing/docs wording around escrow, submission, and approval timing.
- [ ] Keep one canonical task lifecycle document linked from `INSTRUCTIONS.md`.

## Implementation Checklist

### Phase 1 - Stop worker-facing broken tasks and proof privacy risk

- [ ] Create private proof upload API using `task-proofs`.
- [ ] Replace public proof URLs with signed URLs for admin/owning-agent review.
- [ ] Create worker-visible task RPC/view with expiry/slot/submission exclusions.
- [ ] Change user task fetch to the new RPC/view.
- [ ] Add `auto_expire_tasks` schedule or admin maintenance action.
- [ ] Patch current live stale/full available tasks safely.

### Phase 2 - Make lifecycle actions audited and consistent

- [ ] Remove production fallback direct insert from `safeTaskApi`.
- [ ] Add audited pause/resume/archive RPCs for admin and agent.
- [ ] Replace `updateTaskStatusRemote` and `deleteTaskRemote` call sites.
- [ ] Fix AdminTasks bulk actions to call lifecycle RPCs.
- [ ] Add RLS hardening migration for task SELECT/UPDATE.

### Phase 3 - Repair review and worker task UX

- [ ] Create joined submission read RPC for admin/agent review lists.
- [ ] Update `AdminSubmissions` and `AgentReviews` to use joined data and real error states.
- [ ] Rebuild `UserTasks` around available tasks plus my submissions.
- [ ] Decide and implement persistent task attempt/start behavior or remove local-only start.

### Phase 4 - Repair analytics and labels

- [ ] Add campaign finance aggregate RPC for agent wallet/home/reports.
- [ ] Add admin task analytics aggregate RPC.
- [ ] Normalize task status filter/label maps across user, agent, and admin pages.
- [ ] Update stale docs/demo task references.

### Phase 5 - Regression coverage

- [ ] Unit test mappers for unknown statuses and joined submission rows.
- [ ] Component smoke tests for UserTasks, TaskDetails, AgentReviews, AgentWallet, AdminTasks, AdminSubmissions.
- [ ] Live E2E: task create -> pending review -> approve publish -> worker submit -> agent/admin approve -> wallet/slot/report update.
- [ ] Live E2E: expired/no-slot tasks do not appear to workers.
- [ ] Live E2E: non-owner cannot read private proof signed URL.
- [ ] SQL checks for RLS task visibility by role.

## Validation Run During Audit

Commands run:

```bash
npm run typecheck
node scripts/audit-rpcs.mjs
```

Results:

- `npm run typecheck`: passed.
- `node scripts/audit-rpcs.mjs`: passed, `35/35` RPCs found locally.

Not run in this audit:

- `npm run lint`
- `npm run test`
- `npm run build`
- `npm run test:e2e`
- `npx supabase@latest db lint --linked`

Those should be run after code/migration implementation, especially because the highest-priority fixes touch RLS, Storage, and task lifecycle behavior.
