# Production Readiness Plan — EarnTask Pro / TaskCare

**Date:** 2026-04-27
**Owner (TBA):** _assign before kickoff_
**Plan source:** Re-read of `FINAL_STATUS_REPORT.md`, `AUDIT_COMPLETE_SUMMARY.md`, `IMPROVEMENTS_SUMMARY.md`, `OTP_IMPLEMENTATION_SUMMARY.md`, `QUICK_DEPLOY.md`, `RESEND_OTP_SETUP.md`, `UI_RESPONSIVENESS_REPORT.md`, `docs/PROJECT_AUDIT_2026.md`, `docs/FRONTEND_UI_AUDIT_2026-04-27.md`, `docs/BACKEND_CHECKLIST.md`, `docs/EDGE_ARCHITECTURE.md`, `src/app/components/AuditTracker.tsx` (45-item TODOS array), and a fresh source-side audit of `src/`, `supabase/`, configs, and CI.

This plan is the **single live tracker** for getting EarnTask Pro from "polished demo + partial backend" to "production-ready". Every concrete work item has a corresponding entry in the in-app task tracker (TaskList) — IDs are referenced inline as `T#NN` so you can look them up directly.

---

## 1. Where the project actually stands today

### Working
- Vite 6 + React 18 + TS 5.8 (strict) app boots, builds, lints, typechecks clean.
- 48 page files across auth/user/agent/admin — broad screen coverage, polished UI, responsive (per `UI_RESPONSIVENESS_REPORT.md`).
- Supabase project provisioned (`zrkulovinrubcegrnxwv`); core schema migration covers `profiles`, `tasks`, `task_submissions`, `transactions`, `referrals`, `notifications` with baseline RLS for owned rows.
- `auth.users → public.profiles` trigger exists in migration `20260427120100`.
- Hono edge function `make-server-83992acc` provides `/auth/send-otp`, `/auth/verify-otp`, `/auth/resend-otp` via Resend.
- Real `supabase.auth.signInWithPassword`, session restore, logout. Onboarding now creates a real Supabase account at the end of KYCForm.
- 45-item UI audit (AuditTracker) was previously closed out per `AUDIT_COMPLETE_SUMMARY.md`.
- CI runs lint + test + typecheck + build + e2e on every PR.

### Not working / not finished
- **27 page files still import `mockData`** (verified by source grep): every admin page except KYC/Currency/Settings/Roles/Fraud/Announcements/Broadcast (which use other local state), most agent pages, and the user home/wallet/earnings/withdraw/referral/profile/activity/leaderboard.
- **5 pages do preview-only uploads** via `FileReader`: `KYCForm.tsx`, `TaskDetails.tsx`, `AgentUpgrade.tsx`, `AgentSettings.tsx`, `AgentDeposit.tsx`. None of these uploads actually persist anywhere.
- **2 pages still simulate submits** with `new Promise(...)`: `UserWithdraw.tsx`, `CreateTask.tsx`.
- **No router**: `react-router` is in `package.json` but imported nowhere. App.tsx still switches on `activeTab`. No deep links.
- **Demo-only shell ships in dev**: `AuditTracker`, `RoleSwitcher`, `Skip to Demo`, `SupabaseTODODashboard`. They're flag-gated but the gate is `import.meta.env.DEV || VITE_ENABLE_DEMO_TOOLS=="true"` — confirm they don't ship to prod.
- **Password reset is incomplete**: forgot-password sends an OTP but there is no screen to verify and set a new password.
- **No admin RLS policies** — admin reads/writes have no PostgREST path today; the entire admin surface (20 pages) is currently unbacked. Decide JWT-claim policies vs. service-role edge proxy.
- **OTP edge function** has three real holes: CORS falls back to `*` if env var missing; OTPs stored plaintext in KV; rate limit only on resend (not initial send).
- **Test coverage**: 1 unit test (`money.test.ts`) + 1 Playwright smoke for ~25k LOC.
- **Hardcoded fallbacks in `src/lib/supabase/config.ts`** ship the prod project ID + anon JWT as defaults — fine in dev, dangerous in prod (silently uses wrong project if env vars missing).
- **~12 unused dependencies** in `package.json` (entire MUI/emotion stack, react-slick, react-dnd, canvas-confetti, etc.).
- **No Storage buckets configured** for KYC, proofs, avatars, or deposit proofs.
- **No money-safety primitives**: ledger constraints, double-spend guard, idempotency keys are all missing.
- **No observability**: no Sentry, no log shipping, no error monitoring.
- **No legal pages**: no Privacy Policy, ToS, or cookies disclosure.

---

## 2. Phased plan

Each phase has a clear deliverable and tests-of-completion. Tasks are tracked individually — IDs in brackets are TaskList items.

### Phase 0 — Pre-flight cleanup (1 day)
> Goal: stop bleeding, set the surface up so later work is safe.

- **T#14** Drop ~12 unused deps + add a real top-level `README.md`.
- **T#15** Make `src/lib/supabase/config.ts` fail-closed in production (no hardcoded prod project fallback).
- **T#16** Re-enable `@typescript-eslint/no-explicit-any` and `no-unused-vars` at warn; clean up the `icon: any` cases.
- **T#17** Move 7 historical status .md files into `docs/history/`.

**Exit criteria:** lockfile shrunk; prod build refuses to start without env vars; lint config no longer hides `any`; root contains README.md + ATTRIBUTIONS.md only.

### Phase 1 — Auth completion (3–5 days)
> Goal: real, complete auth + reset + KYC persistence.

- **T#18** Harden OTP edge function: fail-closed CORS, HMAC-hash OTPs in KV, rate limit `/auth/send-otp`.
- **T#19** Build the missing password-reset completion screen and wire `auth.updateUser({ password })`.
- **T#20** Verify `handle_new_user` trigger end-to-end against the real KYCForm signup path; integration test on a Supabase branch.

**Exit criteria:** OTP function passes adversarial tests (origin spoof, KV read, send spam); user can complete forgot-password flow to a fresh login; signup reliably creates a profile with the right metadata.

### Phase 2 — Routing + shell hardening (3–5 days)
> Goal: real URLs, real auth gating, no demo bleed-through.

- **T#21** Migrate `activeTab` → `react-router` with deep links and a 404 route. *(blocked by T#14)*
- **T#22** Strip demo-only shell (AuditTracker, RoleSwitcher, Skip to Demo, SupabaseTODODashboard) from production build. *(blocked by T#21)*
- **T#23** **Decide** admin auth model: JWT custom claim + admin-aware RLS, OR a service-role `admin-api` edge function. Document in `docs/AUTH_MODEL.md`. **This unblocks most of Phase 3 — do it first in this phase.**
- **T#24** Remove mockData fallbacks from AppContext when remote-data is on. *(blocked by T#20)*

**Exit criteria:** every page is reachable by URL and survives a refresh; production bundle contains no demo-only files; admin auth model decided + skeleton implemented; AppContext returns a loading/error state instead of a mock user.

### Phase 3 — Core data integration (2–4 weeks, biggest block)
> Goal: every page reads/writes real data; no `mockData` imports remain in `src/app/pages/*` (mock files allowed for tests/dev only).

Storage foundation:
- **T#25** Create Supabase Storage buckets + RLS (`kyc`, `task-proofs`, `avatars`, `deposit-proofs`).
- **T#26** Replace 5 `FileReader` uploads with real Storage uploads. *(blocked by T#25)*

Domain CRUD (most are blocked on T#23 admin model and T#26 storage):
- **T#27** Tasks: agent CRUD + persisted lifecycle.
- **T#28** Submissions: submit / review / approve flow, wallet credit inside DB transaction.
- **T#29** Wallet + transactions: real ledger reads, dynamic summaries.
- **T#30** Withdrawals: persisted requests + admin review (blocked by T#43 money safety).
- **T#31** Deposits: persisted with proof storage.
- **T#32** Referrals: live tree + commission credit on approved earnings.
- **T#33** Notifications: persist in DB + Supabase Realtime; server-side hooks write notifications on key events.
- **T#34** KYC review (admin) wired to storage bucket + signed URLs.
- **T#35** Announcements + Broadcast (table + admin CRUD; Resend-backed for broadcast).
- **T#36** Currency settings persisted; live rate replaces `DEFAULT_USD_TO_BDT`.
- **T#37** Role/access matrix backed by DB (or dropped if pure RLS handles it).
- **T#38** Wallet adjust (admin) with required reason + audit row.
- **T#39** System logs / `audit_log` table populated from key admin actions.
- **T#40** Fraud alerts table + rules + admin investigate/ban/dismiss.
- **T#41** All settings pages (admin/agent/user) persisted; remaining uncontrolled inputs converted.

Sweep:
- **T#42** Resolve any remaining items from `AuditTracker.tsx`'s 45-issue TODOS that aren't already covered above. Cross-check each one off. *(blocked by all of T#27–T#41)*

**Exit criteria:** `grep -rln "mockData" src/app/pages | wc -l == 0`; `grep -rln "FileReader" src/app/pages | wc -l == 0`; `grep -rln "new Promise(" src/app/pages | wc -l == 0`; AuditTracker built-in counter shows 45/45 done; the in-app `SupabaseTODODashboard` checklist also reflects this state.

### Phase 4 — Production hardening (1–2 weeks)
> Goal: safe, observable, performant.

- **T#43** Money safety in DB: idempotency keys, row-level locks on debit, serializable wallet transfers, ledger append-only entries, negative-balance check.
- **T#44** Rate limiting + bot protection (Turnstile/hCaptcha on auth pages, sliding-window per-IP throttle on edge). *(blocked by T#18)*
- **T#45** Observability: Sentry SDK + sourcemaps; structured edge logs to Logtail/Axiom; dashboards for OTP rate, edge errors, transaction volume.
- **T#46** ErrorBoundary at App + per-route; offline / network-error states across remote-data pages.
- **T#47** Code-split admin pages (`React.lazy`) so user/agent users don't pay for them.
- **T#48** Accessibility audit (axe-core / Lighthouse); document residual findings.

**Exit criteria:** simulated wallet race produces zero negative balances; Sentry receives a forced error from prod; admin chunk doesn't ship in user/agent route bundles.

### Phase 5 — Tests (1–2 weeks, can overlap Phase 4)
> Goal: regressions become loud.

- **T#49** Unit tests for `AppContext` auth state machine (≥85% branch coverage). *(blocked by T#24)*
- **T#50** Unit/integration tests for OTP edge function. *(blocked by T#18)*
- **T#51** RLS policy tests with pgTAP on a Supabase branch. *(blocked by T#23)*
- **T#52** E2E happy paths in Playwright: register→OTP→KYC→home; task submit→approve→wallet credit; withdrawal request→admin approve; admin moderate user. *(blocked by T#28, T#30, T#33)*

**Exit criteria:** CI fails on any policy regression, OTP regression, or auth-state-machine regression.

### Phase 6 — Launch prep (3–5 days)
> Goal: ship.

- **T#53** Vercel prod env vars finalized + Supabase Edge secrets set.
- **T#54** Resend domain verification (DKIM/SPF/DMARC) + `EMAIL_FROM` + delivery webhooks.
- **T#55** `CORS_ALLOWED_ORIGINS` finalized to exact production origins. *(blocked by T#18)*
- **T#56** DB backup + point-in-time-recovery runbook (`docs/runbooks/backup-restore.md`).
- **T#57** Incident response runbook (`docs/runbooks/incident-response.md`).
- **T#58** Privacy Policy + Terms of Service + Cookies pages, linked from footer + signup consent.
- **T#59** Final pre-launch QA: cross-browser, real email, real DB, all critical paths; sign-off. *(blocked by T#42 + T#49–T#58)*

**Exit criteria:** sign-off checklist complete, runbooks committed, legal pages live.

---

## 3. Critical path (shortest sequence to launch)

```
T#14 → T#15 → T#21 → T#22 → T#23 → T#25 → T#26 → T#27 → T#28 → T#42 → T#59
                                  ↘ T#43 → T#30 ↗
```

Anything not on this chain (observability, code-split, a11y, runbooks, legal) can be parallelized once owners exist. The two longest items are **T#23 (admin auth model decision)** and **T#42 (Phase 3 sweep)** — start T#23 immediately.

---

## 4. Definition of done

This plan inherits the three-tier definition from `docs/PROJECT_AUDIT_2026.md` and pins concrete acceptance:

- **Demo-complete (already true):** all 48 pages render, local flows navigable, frontend builds.
- **MVP launch-ready:** Phases 0–3 complete + T#43 (money safety) + T#46 (error boundaries) + T#52 (E2E happy paths) + T#53/54/55/58 (env, Resend, CORS, legal).
- **Production-ready:** all of MVP + Phases 4–5 complete + T#56/57 (runbooks) + T#59 sign-off.

---

## 5. Risks & open questions

1. **Admin auth model (T#23)** drives almost every Phase 3 task. A wrong choice forces rework across 20 admin pages. **Spike for half a day, write `docs/AUTH_MODEL.md` first.**
2. **Money safety (T#43)** must land before any real withdrawal/deposit/wallet-adjust flow goes live. Without it, a single race can drain a wallet to negative.
3. **Resend domain verification (T#54)** is gated on DNS access for `taskscare.com` — confirm who owns the zone before Phase 6.
4. **Vitest in CI on arm64** — local audit found `Cannot find module '@rollup/rollup-linux-arm64-gnu'`. CI is x64 so it should be fine, but confirm CI's last green run.
5. **Demo-tools gate**: `appConfig.ts` enables demo tools whenever `import.meta.env.DEV` is true. Vercel preview builds can sometimes inherit `NODE_ENV=development` settings — verify the production bundle does not include `AuditTracker` etc.
6. **Two pages won't have real backends in MVP** even after Phase 3 unless explicitly listed: confirm Leaderboard, Help, AdminMore, AdminReports are MVP-scope or punted.

---

## 6. How to use this plan

- The 46 numbered tasks (T#14–T#59) are live in the in-app task tracker. Open the tracker to see who owns what, current status, and dependency chains. Status updates there propagate here implicitly.
- When a task completes, mark it in the tracker. The blocked tasks below it will become claimable automatically.
- When you discover a new requirement, add a new task with the right `[P#]` prefix and link it from the relevant phase section above.
- For any task that touches the AuditTracker's 45-item TODOS (especially T#42), tick the in-app checkbox so the historical audit and the new tracker stay aligned.

---

*This plan was generated by a re-read of every status doc and a fresh source-side scan on 2026-04-27. It supersedes the older `IMPROVEMENTS_SUMMARY.md` "READY FOR PRODUCTION" framing — that document only described UI polish, not backend completeness.*
