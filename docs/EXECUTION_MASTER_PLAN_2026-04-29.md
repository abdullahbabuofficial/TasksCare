# TasksCare Execution Master Plan

Date: 2026-04-29
Owner: TasksCare
Repository: abdullahbabuofficial/TasksCare

## Running chat topics

- GitHub repository review for TasksCare
- Architecture cleanup plan
- UI/UX improvement plan
- Full end-to-end test coverage plan
- Deployment and release readiness plan
- Multi-agent execution workflow

## Current execution goal

Make TasksCare production-stable by fixing architecture issues, completing feature gaps, validating every role-based workflow, improving UI/UX consistency, strengthening security, and confirming deployment readiness.

## Execution principles

1. Do not rewrite the whole project in one risky change.
2. Ship small pull requests with clear validation.
3. Every feature must have a matching test path.
4. Every production deployment must pass lint, typecheck, unit tests, build, E2E smoke tests, and Supabase checks.
5. Do not expose secrets in source code.
6. Keep public and admin surfaces separated and verified.

## Phase 1: Stabilization and audit

### Tasks

- Run `npm run lint`.
- Run `npm run typecheck`.
- Run `npm run test`.
- Run `npm run build`.
- Run `npm run test:e2e`.
- Run `npm run test:e2e:playwright`.
- Run `npx supabase@latest db lint --linked`.
- Review GitHub Actions status.
- Review Supabase auth, RLS, Edge Functions, migrations, storage, and logs.
- Review Cloudflare Pages public and admin deployment configuration.

### Done when

- All failures are recorded as GitHub issues.
- No unknown critical failure remains undocumented.
- Release blockers are labeled `P0`.

## Phase 2: Architecture cleanup

### Tasks

- Split oversized `src/app/App.tsx` into dedicated route, shell, and role-rendering modules.
- Split `src/app/contexts/AppContext.tsx` into focused providers:
  - Auth provider
  - Session/profile provider
  - Notification provider
  - Remote data provider
  - UI state provider
- Introduce route definition maps for user, agent, and admin flows.
- Move feature-specific code toward a feature-based structure.
- Keep shared UI primitives in a stable shared/components layer.
- Add import-boundary rules after structure stabilizes.

### Done when

- `App.tsx` becomes a thin composition entry.
- Context re-renders are reduced.
- Navigation behavior stays unchanged.
- Existing tests still pass.

## Phase 3: Feature completeness

### User workflows

- Registration
- OTP verification
- KYC submission
- Login/logout/session restore
- Browse tasks
- Submit task proof
- Wallet view
- Withdrawal request
- Referral view
- Notifications
- Profile update
- Leaderboard
- Help/activity/blog views

### Agent workflows

- Upgrade request
- Agent dashboard
- Deposit flow
- Create task/campaign
- Task list
- Submission review
- Wallet
- Reports
- Settings/profile/blog views

### Admin workflows

- Admin login on admin subdomain
- Users
- Agents
- Tasks
- Submissions
- KYC review
- Deposits
- Withdrawals
- Transactions
- Referrals
- Fraud
- Announcements
- Broadcast
- Currency
- Permissions
- Reports
- System logs
- Blog posts
- Settings

### Done when

- Each workflow has a manual QA checklist.
- Each critical workflow has E2E coverage.
- Permission boundaries are verified by role.

## Phase 4: UI/UX improvement

### Tasks

- Add clear empty states for task, wallet, referral, submission, notification, and admin tables.
- Add role-specific onboarding progress states.
- Improve status chips for KYC, task, submission, deposit, withdrawal, and account state.
- Improve admin dashboard scannability.
- Verify mobile layouts for all user and agent pages.
- Verify desktop layouts for all admin pages.
- Add accessible labels to icon-only buttons and inputs.
- Confirm keyboard navigation for dialogs, menus, and forms.

### Done when

- Mobile, tablet, and desktop layouts are manually checked.
- Important actions have clear loading, success, error, and empty states.

## Phase 5: Test expansion

### Tasks

- Add role-based Playwright smoke tests.
- Add auth route tests for public and admin domains.
- Add tests for KYC and task submission forms.
- Add admin moderation tests using seeded/staged data.
- Add API/service unit tests around Supabase mappers and mutation helpers.
- Add regression tests for routing aliases.
- Add CI artifacts for Playwright traces/screenshots on failure.

### Done when

- Lint passes.
- Typecheck passes.
- Unit tests pass.
- Build passes.
- E2E smoke passes.
- E2E Playwright passes on staging.

## Phase 6: Security and production readiness

### Tasks

- Confirm no real `.env` files or secrets are committed.
- Confirm Supabase service role key only exists in server/secret configuration.
- Review RLS on every public table.
- Review Edge Function auth requirements.
- Review CORS allowlist.
- Review admin/super-admin guardrails.
- Review rate limits for OTP, auth, task submission, and admin actions.
- Review audit logging for sensitive admin actions.

### Done when

- No high-risk secret exposure exists.
- RLS and admin access rules are verified.
- Sensitive actions are logged.

## Phase 7: Deployment

### Tasks

- Verify GitHub Actions deployment workflow.
- Verify Cloudflare Pages environment variables.
- Verify public domain `https://taskscare.com`.
- Verify alias `https://www.taskscare.com`.
- Verify alternate public domain `https://tasks.care`.
- Verify admin domain `https://admin.taskscare.com`.
- Verify Supabase Edge Function deployment.
- Verify Supabase Auth redirect URLs.
- Run post-deploy smoke tests.

### Done when

- Public and admin sites load correctly.
- Sign-in/sign-up/verify/admin sign-in routes work.
- No release blocker remains open.

## Multi-agent execution model

### Agent roles

- Audit Agent: runs checks and records failures.
- Architecture Agent: splits App and contexts.
- Feature Agent: completes user, agent, and admin flows.
- UI/UX Agent: improves states, responsiveness, accessibility.
- QA Agent: writes and runs E2E/regression tests.
- Security Agent: checks secrets, RLS, CORS, and permissions.
- Deployment Agent: verifies GitHub Actions, Cloudflare Pages, and Supabase deployment.
- Review Agent: reviews diffs, mismatches, and acceptance criteria before merge.

### Workflow

1. Create issue.
2. Create focused branch.
3. Implement smallest safe change.
4. Run validation.
5. Open PR.
6. Review.
7. Merge only after quality gates pass.
8. Deploy staging/preview.
9. Run E2E.
10. Deploy production only after sign-off.

## Immediate next actions

- Create GitHub issues for each phase.
- Start with architecture split because it reduces future risk.
- Add E2E smoke coverage before deep feature work.
- Verify secrets and deployment settings before production deploy.
