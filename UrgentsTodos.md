# Urgent Todos — TasksCare Financial + Task Integrity

Date: 2026-04-29
Scope: Users, agents, tasks, submissions, deposits, withdrawals, wallet balances, and audit safety.

## Running chat topics

- Audit user and agent task flows
- Audit balance and wallet safety
- Fix P0 task submission role mismatch
- Fix P0 wallet mutation integrity
- Fix P0 duplicate approval and double-credit risk
- Fix withdrawal overdraw risk
- Fix agent task budget enforcement

## P0 — Must fix immediately

### 1. User task submission role bug

Status: In progress

Problem:
- User task submission logic incorrectly blocks users and only allows agent/admin in one path.

Required result:
- Normal users can submit proof for open tasks.
- Agents/admins cannot submit as workers unless explicitly allowed by product rules.
- Suspended or task-disabled users are blocked.

### 2. Submission approval must be atomic

Status: In progress

Problem:
- Wallet credit, submission approval, transaction insert, and slot update must happen in one database transaction.

Required result:
- `approve_submission` checks pending state.
- It prevents duplicate approval.
- It inserts an earning transaction.
- It credits the user wallet exactly once.
- It records reviewed time.

### 3. Agent task budget enforcement

Status: In progress

Problem:
- Agents can create tasks without guaranteed wallet coverage.

Required result:
- Agent/admin task creation must be handled by DB RPC.
- The RPC checks wallet balance.
- The RPC reserves total campaign budget.
- The task is created only if funds are available.

### 4. Withdrawal lock

Status: In progress

Problem:
- Withdrawal requests can be created without immediately reserving/deducting balance.

Required result:
- Withdrawal RPC deducts balance immediately when request is created.
- Rejection refunds balance.
- Approval only marks payout approved.

### 5. Deposit approval safety

Status: In progress

Problem:
- Fallback read-modify-write wallet update creates race risk.

Required result:
- Deposit approval uses DB RPC only.
- Duplicate approval is impossible.
- Wallet credit and transaction approval are atomic.

## P1 — After P0

- Add Playwright E2E coverage for user submit task → agent/admin approve → balance credited.
- Add E2E coverage for withdrawal request → reject refund → approve no double deduction.
- Add E2E coverage for agent create task with insufficient balance.
- Add admin audit logs for all financial operations.

## P2 — Hardening

- Add ledger reconciliation query.
- Add dashboard alert for profile wallet mismatch vs transaction ledger.
- Add database constraints for positive amounts and non-negative balances.
- Add rate limits for proof submission and withdrawal creation.

## Completion checklist

- [ ] P0 code changes committed
- [ ] P0 database migration committed
- [ ] Migration applied to Supabase production project
- [ ] Typecheck passes
- [ ] Build passes
- [ ] User task submission manually verified
- [ ] Approval credits wallet exactly once
- [ ] Withdrawal cannot overdraw
- [ ] Agent cannot create unfunded campaign
- [ ] Deposit approval cannot double credit
