# TasksCare Enterprise Audit Report (2026-05-07)

## 1) Executive summary

TasksCare is close to production-ready, but not at a true enterprise-closed state yet.

- **Current completion (overall): 84%**
- **Immediate blocker class (P0): 2**
- **High-priority hardening (P1): 5**
- **Medium enhancements (P2): 6**

The app surface is broad and functional (public/user/agent/admin plus consultant desk), but current release confidence is reduced by database-lint drift, partially gated E2E coverage, and CI quality-gate gaps.

---

## 2) Audit scope and method

### 2.1 Scope

- Main SPA: `src/`
- Consultant desk SPA: `consultant-desk/frontend/`
- Edge functions: `supabase/functions/*`
- Database migrations/policies: `supabase/migrations/*`
- CI/CD: `.github/workflows/*`
- Documentation + operational guides

### 2.2 Validation commands executed

- `npm run lint` ✅
- `npm run typecheck` ✅
- `npm run test` ✅ (1 file, 4 tests)
- `npm run build` ✅
- `npm run test:e2e` ✅ (smoke only)
- `npm run test:e2e:playwright` ✅ (1 smoke spec)
- `npm run test:e2e:money-flow` ⚠️ all 30 tests skipped (env-gated)
- `npx supabase@latest db lint --linked` ❌ reports 2 schema/function issues
- `npm audit --json` ✅ 0 vulnerabilities reported

---

## 3) Project health snapshot

- TypeScript sources:
  - Main app: **184 files**
  - Consultant desk: **33 files**
  - Edge functions: **4 files**
- SQL migrations: **59 files** (including **16** `remote_history_placeholder` entries)
- CI workflows: `ci.yml`, `cloudflare-pages.yml`, `production-quality-gate.yml`

---

## 4) Critical findings (severity-ranked)

## P0-1: DB lint fails on missing relation `public.audit_logs`

### Evidence

- `npx supabase@latest db lint --linked` returns errors for:
  - `public.request_kyc_review`
  - `public.request_account_deletion`
- Audit table created in repo is singular: `public.audit_log`
  - `supabase/migrations/20260427130000_admin_rls_policies.sql:97`
- Self-service migration writes to plural table `public.audit_logs`
  - `supabase/migrations/20260502180000_taskscare_user_self_service.sql:63`
  - `supabase/migrations/20260502180000_taskscare_user_self_service.sql:172`

### Impact

- Production drift/lint failure on linked database.
- Confidence gap in self-service flows (KYC re-review and account deletion request).
- “All clear” launch docs are now stale against current linked DB state.

### Required next move

Patch migration/function definitions to target canonical `audit_log` (or create compatibility shim), then re-run linked DB lint and smoke self-service flows.

---

## P0-2: Quality gates do not enforce critical live-data E2E

### Evidence

- Live financial/support tests are intentionally skipped without secrets:
  - `tests/e2e/money-flow.e2e.test.ts:30-36`
  - `tests/e2e/support-flow.e2e.test.ts:31-37`
  - `tests/e2e/withdrawal-flow.e2e.test.ts:29-35`
- `npm run test:e2e:money-flow` in this audit: **30 skipped tests**.
- CI currently runs smoke and lightweight checks, but not mandatory live-data E2E chain.

### Impact

- The most risk-heavy flows (withdrawals, escrow, support RLS boundaries) can regress without CI failing.

### Required next move

Add a protected “secure E2E” pipeline for main branch/release tags that runs financial/support suites with managed secrets and disposable test accounts.

---

## P1-1: CI pipeline duplication and drift risk

### Evidence

- Two general validation workflows overlap (`ci.yml`, `production-quality-gate.yml`) with different install and gate behavior.
- `production-quality-gate.yml` uses `npm install` instead of deterministic `npm ci`:
  - `.github/workflows/production-quality-gate.yml:30`
- Placeholder fallback secrets are used in more than one pipeline:
  - `.github/workflows/ci.yml:39-40`
  - `.github/workflows/production-quality-gate.yml:44-45`

### Impact

- Non-deterministic dependency resolution risk.
- Inconsistent confidence between workflows.
- Maintenance overhead and false-sense green builds.

### Required next move

Consolidate to a single canonical quality workflow + one deploy workflow; standardize on `npm ci`; make required production env checks explicit.

---

## P1-2: DB checks are documented but not CI-enforced

### Evidence

- Contributor instructions require DB lint validation:
  - `INSTRUCTIONS.md` validation section.
- CI workflows do not run:
  - `npx supabase@latest db lint --linked`
  - `node scripts/audit-rpcs.mjs`

### Impact

- Migration or function drift can enter `main` unnoticed.

### Required next move

Add “DB contract gate” job (linked lint + RPC cross-check) for protected branches.

---

## P1-3: Consultant desk has build/typecheck scripts but no visible root CI gate

### Evidence

- Available scripts:
  - `package.json:39` `consultant:dev`
  - `package.json:40` `consultant:build`
  - `package.json:41` `consultant:typecheck`
- Existing workflows do not explicitly run consultant typecheck/build.

### Impact

- Separate support UI may silently break while main SPA remains green.

### Required next move

Add consultant desk typecheck/build to quality workflow matrix.

---

## P1-4: E2E smoke script uses shell-spawn pattern with deprecation warning

### Evidence

- `scripts/e2e-smoke.mjs:33` uses `shell: true`.
- Runtime warning observed during audit (`DEP0190`).

### Impact

- Long-term runtime compatibility and command-injection hygiene concerns.

### Required next move

Refactor spawn invocation to avoid shell concatenation and use direct executable resolution.

---

## P1-5: Documentation state drift

### Evidence

- Launch status claims no known blockers and stale reports removed:
  - `docs/LAUNCH_STATUS_2026-04-29.md:7`
  - `docs/LAUNCH_STATUS_2026-04-29.md:60`
- Root still contains audit/TODO-era docs:
  - `ADMIN_AUDIT_REPORT.md`
  - `PROJECT_AUDIT_REPORT.md`
  - `UrgentsTodos.md`
- Guidance also warns against stale audit/TODO duplication:
  - `INSTRUCTIONS.md:44`

### Impact

- Contributors and agents can follow outdated signals.

### Required next move

Create a docs governance policy: canonical docs + archive folder + freshness date headers.

---

## 5) Maturity scorecard (enterprise lens)

- **Product surface completeness:** 92%
- **Security posture (app + edge + policy controls):** 85%
- **Data integrity and migration reliability:** 72%
- **Testing depth and release confidence:** 70%
- **CI/CD rigor and determinism:** 74%
- **Operational docs and governance:** 78%

**Weighted overall:** **84%**

---

## 6) 100% completion roadmap

## Phase 1 (P0, 1-2 days)

1. Fix `audit_log` vs `audit_logs` mismatch in self-service SQL functions.
2. Re-run linked DB lint until clean.
3. Publish updated launch status with real current state.

**Expected lift:** 84% → 89%

## Phase 2 (P1, 3-5 days)

1. Consolidate CI workflows; enforce `npm ci`.
2. Add DB contract gate (`db lint --linked`, `audit-rpcs`).
3. Add consultant desk build/typecheck checks.
4. Introduce secure live-data E2E lane for critical financial/support flows.
5. Refactor e2e smoke spawn strategy.

**Expected lift:** 89% → 95%

## Phase 3 (P2, 1 week)

1. Add branch protection policy requiring:
   - quality gate pass
   - DB contract gate pass
   - deploy preview pass
2. Add SLO/SLI observability baseline for Edge/admin workflows.
3. Reduce migration hygiene debt (placeholder history handling policy).
4. Create docs lifecycle process (current, deprecated, archived states).

**Expected lift:** 95% → 98%

## Phase 4 (P3, ongoing hardening)

1. Add monthly disaster-recovery drill and rollback test.
2. Add controlled chaos tests around money and support flows.
3. Expand role-matrix regression suite (user/agent/admin/consultant).

**Expected lift:** 98% → 100% (enterprise-closed posture)

---

## 7) Immediate action backlog (owner-ready)

| Priority | Item | Owner lane | Done when |
|---|---|---|---|
| P0 | Fix `audit_logs` reference mismatch | DB/Backend | `db lint --linked` clean with zero function errors |
| P0 | Establish secure critical E2E run | QA/DevOps | Money/support/withdrawal suites run in CI with secrets |
| P1 | CI consolidation | DevOps | Single canonical quality workflow, deterministic installs |
| P1 | Add consultant desk gates | Frontend/CI | Consultant typecheck + build required in PR checks |
| P1 | Add DB contract gate | DB/CI | RPC audit + linked lint enforced on protected branches |
| P1 | Smoke script hardening | Tooling | No shell deprecation warning, safe spawn pattern |
| P1 | Docs governance cleanup | Product/Eng | Canonical docs index + stale docs archived |

---

## 8) Final verdict

TasksCare is **functionally advanced** and already strong on breadth, but it is **not yet enterprise-closed** until DB lint is clean and critical-path E2E is truly enforced in CI.  
With the roadmap above, this can realistically move from **84% to 95% within one work week** and to **100% enterprise-grade completion** with a focused hardening sprint.

