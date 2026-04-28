# TasksCare TODO Tracker (Audit to Completion)

Last updated: 2026-04-28

Purpose: one live tracker to move the project from demo-ready to production-ready with real Supabase-backed flows.

## Status Legend

- [ ] Not started
- [~] In progress
- [x] Completed
- Priority: P0 (critical), P1 (high), P2 (medium), P3 (nice-to-have)

## 1) P0 Launch Blockers

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| L-01 | [x] | P0 | Remove demo/internal tools from production shell (AuditTracker, RoleSwitcher, Skip to Demo, Supabase TODO screen) | PRODUCTION_READINESS_PLAN.md, FRONTEND_UI_AUDIT_2026-04-27.md |
| L-02 | [x] | P0 | Decide and implement admin auth model (JWT claims RLS vs service-role edge admin API) | PRODUCTION_READINESS_PLAN.md (T#23) |
| L-03 | [~] | P0 | Replace all page-level mock data usage in user/agent/admin workflows with real Supabase reads/writes | FRONTEND_UI_AUDIT_2026-04-27.md, PROJECT_AUDIT_2026.md |
| L-04 | [ ] | P0 | Replace preview-only file uploads (KYC/proofs/avatar/deposit) with Supabase Storage + RLS + signed URLs | FRONTEND_UI_AUDIT_2026-04-27.md, PRODUCTION_READINESS_PLAN.md |
| L-05 | [ ] | P0 | Replace simulated submits using Promise delays with real persisted requests | FRONTEND_UI_AUDIT_2026-04-27.md |
| L-06 | [~] | P0 | Implement router-based navigation with deep links + guarded routes + 404 | PRODUCTION_READINESS_PLAN.md (T#21), FRONTEND_UI_AUDIT_2026-04-27.md |
| L-07 | [ ] | P0 | Add money safety guards (idempotency keys, transaction locking, append-only ledger) before live deposits/withdrawals | PRODUCTION_READINESS_PLAN.md (T#43) |
| L-08 | [ ] | P0 | Finish CI hard gates: lint + typecheck + unit + e2e + build passing on main | .github/workflows/ci.yml |

## 2) P1 Security and Auth Hardening

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| S-01 | [ ] | P1 | Harden OTP edge function CORS to explicit production origins only | PRODUCTION_READINESS_PLAN.md (T#18) |
| S-02 | [ ] | P1 | Hash OTP codes in storage (HMAC) and avoid plaintext OTP persistence | PRODUCTION_READINESS_PLAN.md (T#18) |
| S-03 | [ ] | P1 | Add rate limiting on initial send-otp path (not only resend) | PRODUCTION_READINESS_PLAN.md (T#18) |
| S-04 | [ ] | P1 | Complete forgot-password flow including verify + set new password end-to-end | PRODUCTION_READINESS_PLAN.md (T#19) |
| S-05 | [ ] | P1 | Verify onboarding creates and links profile reliably for all roles | PRODUCTION_READINESS_PLAN.md (T#20) |

## 3) P1 Core Product Integration

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| C-01 | [ ] | P1 | Tasks lifecycle (create, claim/start, submit, review, approve/reject) persisted in DB | PRODUCTION_READINESS_PLAN.md (T#27, T#28) |
| C-02 | [ ] | P1 | Wallet and transactions from real ledger-backed rows (no static summaries) | PRODUCTION_READINESS_PLAN.md (T#29) |
| C-03 | [ ] | P1 | Withdrawals and deposits fully persisted with admin review actions | PRODUCTION_READINESS_PLAN.md (T#30, T#31) |
| C-04 | [ ] | P1 | Referrals and commissions from live DB tables and triggers | PRODUCTION_READINESS_PLAN.md (T#32) |
| C-05 | [ ] | P1 | Notification events persisted and synced (dropdown/page/realtime) | PRODUCTION_READINESS_PLAN.md (T#33) |
| C-06 | [ ] | P1 | KYC admin review with real document assets and signed URLs | PRODUCTION_READINESS_PLAN.md (T#34) |
| C-07 | [ ] | P1 | Announcements and broadcast persisted and deliverable | PRODUCTION_READINESS_PLAN.md (T#35) |

## 4) P2 Quality and UX Completion

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| Q-01 | [ ] | P2 | Resolve all 45 AuditTracker issues and keep tracker state aligned | src/app/components/AuditTracker.tsx |
| Q-02 | [ ] | P2 | Break down oversized Supabase TODO dashboard into maintainable modules | CODE_QUALITY_AUDIT.md |
| Q-03 | [ ] | P2 | Remove remaining dead/non-functional action buttons across admin and agent pages | FRONTEND_UI_AUDIT_2026-04-27.md |
| Q-04 | [ ] | P2 | Convert uncontrolled settings forms to controlled + persisted save/reset behavior | FRONTEND_UI_AUDIT_2026-04-27.md |
| Q-05 | [ ] | P2 | Remove duplicated nav configuration between desktop and mobile sidebars | src/app/components/AuditTracker.tsx (issue #37) |

## 5) P2 Test Coverage Expansion

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| T-01 | [ ] | P2 | Add unit tests for AppContext auth state machine and role onboarding | PRODUCTION_READINESS_PLAN.md (T#49) |
| T-02 | [ ] | P2 | Add OTP edge unit/integration tests (send, verify, resend, abuse controls) | PRODUCTION_READINESS_PLAN.md (T#50) |
| T-03 | [ ] | P2 | Add RLS policy tests (pgTAP) for user, agent, admin data boundaries | PRODUCTION_READINESS_PLAN.md (T#51) |
| T-04 | [ ] | P2 | Add full Playwright happy paths across auth, task flow, wallet, admin moderation | PRODUCTION_READINESS_PLAN.md (T#52) |

## 6) P1/P2 Release Operations

| ID | Status | Priority | Task | Source / Evidence |
|---|---|---|---|---|
| R-01 | [ ] | P1 | Confirm production env vars and Supabase edge secrets in hosting | AGENTS.md, README.md |
| R-02 | [ ] | P1 | Verify email domain (SPF, DKIM, DMARC) and delivery monitoring | PRODUCTION_READINESS_PLAN.md (T#54) |
| R-03 | [ ] | P2 | Add observability (Sentry + edge logs dashboards) | PRODUCTION_READINESS_PLAN.md (T#45) |
| R-04 | [ ] | P2 | Create backup/restore and incident-response runbooks | PRODUCTION_READINESS_PLAN.md (T#56, T#57) |
| R-05 | [ ] | P1 | Publish Privacy Policy, Terms, Cookies pages and link in app shell | PRODUCTION_READINESS_PLAN.md (T#58) |

## Suggested Execution Order

1. L-02 admin auth model decision
2. L-06 router migration
3. L-01 remove demo/internal tools from production shell
4. L-03 and L-04 replace mock data and upload placeholders with real backend + storage
5. C-01 through C-07 core flows
6. L-07 money safety safeguards
7. T-01 through T-04 testing gates
8. R-01 through R-05 release operations and legal

## Completion Gate (Ready to Deploy)

Mark project deploy-ready only when all are true:

- [ ] All P0 tasks complete
- [ ] CI passes on main for lint, typecheck, unit tests, build, and smoke/e2e
- [ ] No page in src/app/pages depends on mock data for core user journeys
- [ ] No preview-only upload flow remains for production paths
- [ ] Money movement paths (deposit/withdraw/adjustment) are ledger-safe and race-safe
- [ ] Legal, monitoring, and incident runbooks are in place
