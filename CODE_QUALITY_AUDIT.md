# Code Quality Audit — EarnTask Pro / TaskCare

**Date:** 2026-04-27
**Scope:** Quick scan (5–10 min). Stack, security, source quality, tests, lint, types, dependency hygiene, and cross-check against the project's own status docs.
**Reviewer note:** Findings are based on a sampled read of the repo (configs, edge function, migrations, AppContext, OTP routes, ~6 source files) plus running `tsc -b`, `eslint .`, and `vitest run`. Not exhaustive.

---

## TL;DR

The project is in roughly the shape its own `FINAL_STATUS_REPORT.md` claims: a polished UI demo with Supabase scaffolding and an OTP edge function, but real persistence, routing, and admin paths are unfinished. Build hygiene is decent (TypeScript strict, lint clean, CI in place), but two things stand out as worth fixing soon: a **large pile of unused heavy dependencies** (entire MUI + emotion stack, react-router, react-slick, react-dnd, canvas-confetti, etc. are listed but never imported in `src/`) and an **OTP edge function with weakened CORS defaults, plaintext OTPs in KV, and rate-limiting only on `resend`**. Test coverage is essentially one unit-test file for ~25k lines of TS.

| Area | Grade | One-line |
|---|---|---|
| Stack & tooling | B+ | Vite 6 + React 18 + TS 5.8 strict + Tailwind 4 — modern, clean configs. |
| Type safety | B− | Strict mode on, but ESLint disables `no-explicit-any`/`no-unused-vars`; `: any` is sprinkled across nav/admin components. |
| Lint / typecheck | A− | `npx tsc -b` and `npx eslint .` both pass with zero output. |
| Tests | D | One unit test (`src/lib/money.test.ts`) and one Playwright smoke. ~25k LOC otherwise untested. |
| Security (auth/edge) | C+ | OTP plaintext in KV, no rate-limit on first send, CORS falls back to `*` if env var missing. RLS exists for owned rows; no admin policies (relies on service-role). |
| Dependency hygiene | C− | ~12 dependencies listed in `package.json` aren't imported anywhere in `src/`. |
| Repo hygiene | C | 8 status/summary `.md` files at repo root; `SupabaseTODODashboard.tsx` is 1,733 lines. |
| CI | B | Lint + test + typecheck + build + e2e wired in `.github/workflows/ci.yml`. |

---

## 1. Stack snapshot

- **Frontend:** Vite 6.3.5, React 18.3.1, TypeScript 5.8.3 (`strict: true`, `noFallthroughCasesInSwitch`), Tailwind 4.1.12 via `@tailwindcss/vite`, Radix UI primitives, lucide-react icons, recharts, motion, sonner, react-hook-form.
- **Backend:** Supabase (`@supabase/supabase-js` 2.49.8). One Hono edge function (`supabase/functions/make-server-83992acc`) on Deno for OTP send/verify/resend via Resend.
- **DB:** 2 SQL migrations defining `profiles`, `tasks`, `task_submissions`, `transactions`, `referrals`, `notifications` plus baseline RLS. ~194 lines total.
- **Tests:** Vitest 3.1.1 + jsdom 26 for unit, Playwright 1.52 for e2e, plus a hand-rolled smoke at `scripts/e2e-smoke.mjs`.
- **Source size:** ~25,921 LOC of `.ts/.tsx` in `src/`. 48 page files under `src/app/pages/{auth,user,agent,admin}` (20 of them admin).

---

## 2. What's good

- **Strict TypeScript across `src/`** with `tsc -b` passing cleanly. Path alias `@/*` set up.
- **Lint is clean** — `npx eslint .` returns zero output.
- **CI workflow exists** (`.github/workflows/ci.yml`) and runs `npm ci → lint → test → typecheck → build → test:e2e` on push/PR to `main`/`master`.
- **`.env` correctly gitignored.** The committed `.env.example` documents required vars; the local `.env` only contains the public Supabase URL and anon JWT (which is intended to be public when paired with RLS).
- **AppContext auth wiring** uses a proper `isActive` cleanup flag and unsubscribes from `onAuthStateChange` — no leaked subscription. Logout uses `try/finally` to always reset local state even if `signOut()` throws.
- **RLS is enabled on every public table** in the core migration (`profiles`, `tasks`, `task_submissions`, `transactions`, `referrals`, `notifications`) with sensible "own rows" policies.
- **OTP storage has expiry + max-attempts.** 10-minute TTL, 5-attempt cap, deletion on success/expiry/lockout — good defensive shape.

---

## 3. Issues worth fixing

### 3.1 Dependency bloat — ~12 unused packages

Grepping `src/` for each `package.json` dependency: these are listed but never imported anywhere in the application source.

| Package | Imports in `src/` |
|---|---|
| `@mui/material` | 0 |
| `@mui/icons-material` | 0 |
| `@emotion/react` | 0 |
| `@emotion/styled` | 0 |
| `@popperjs/core` | 0 |
| `react-popper` | 0 |
| `react-slick` | 0 |
| `react-dnd` | 0 |
| `react-dnd-html5-backend` | 0 |
| `react-responsive-masonry` | 0 |
| `canvas-confetti` | 0 |
| `react-router` (7.13.0) | 0 |

The MUI + emotion block alone is hundreds of KB of installed weight. The `react-router` line is especially telling — it lines up exactly with the status doc's claim that "`App.tsx` still uses `activeTab` instead of a router." The dependency was added but never wired in.

**Action:** `npm uninstall` the 12 above unless any are queued for an imminent feature. If the team plans to migrate from `activeTab` to react-router, do that as a tracked task rather than leaving the dep dangling.

### 3.2 OTP edge function — three small but real issues

`supabase/functions/make-server-83992acc/index.tsx`:

1. **CORS defaults to `*` when `CORS_ALLOWED_ORIGINS` is unset** (line 13–29). A misconfigured deploy with no env var becomes a wide-open OTP API. Fail closed instead — return an empty origin (or refuse to start) when the env var is missing in production.
2. **OTPs stored in plaintext** in the KV store (line 126–132). For a 6-digit code with a 10-min TTL this is low-impact, but storing an HMAC-SHA256 of the code (with a per-deploy secret) costs nothing and removes the "KV dump = active codes" risk.
3. **Rate limiting only on `/auth/resend-otp`** (line 229), not on `/auth/send-otp` (line 106). An attacker can call `send-otp` repeatedly with arbitrary emails — burning Resend quota and email-bombing victims. Apply the same per-email + per-IP throttle to `send-otp`.

Smaller nit: the email regex `^[^\s@]+@[^\s@]+\.[^\s@]+$` accepts plenty of garbage. If you care about deliverability before paying Resend, use a stricter check or just trust Resend's bounce.

### 3.3 RLS — no admin policies, schema relies on service role

`init_earntask_core.sql` enables RLS on all six tables but only writes "own row" policies. The migration's own comment notes:

> Profiles: users read/update self; admins (role in JWT custom claim) need service role or separate admin policy

Today the entire admin surface (`src/app/pages/admin/*` — 20 pages) has no path to read/write through PostgREST. Either add admin policies keyed on a JWT custom claim (`auth.jwt() ->> 'role' = 'admin'`) or commit to routing all admin actions through a service-role edge function — and document which.

### 3.4 Test coverage is essentially zero

- 1 unit test file: `src/lib/money.test.ts`
- 1 Playwright spec: `e2e/smoke.spec.ts`
- ~25,000 lines of `.ts/.tsx` otherwise untested

The CI runs them, but there is nothing to fail. Even minimal coverage on the auth state machine in `AppContext.tsx` (339 lines, drives every protected route) and the OTP edge function's verify/expiry/lockout branches would catch the kinds of regressions that are easy to ship in this codebase.

(Note: `vitest run` failed in this audit's sandbox with `Cannot find module '@rollup/rollup-linux-arm64-gnu'` — that's an arm64 platform issue, not a code defect. CI runs ubuntu-latest x64, so it should pass there.)

### 3.5 ESLint config silences the things that need policing

`eslint.config.mjs` lines 35–36:

```js
"@typescript-eslint/no-explicit-any": "off",
"@typescript-eslint/no-unused-vars": "off",
```

Combined with `: any` showing up in 15+ component prop types (mostly `icon: any` for lucide icons — fix with `LucideIcon` from `lucide-react`), this means `any` is invisible to CI. Re-enable both rules at `warn` and clean up the easy ones; the `icon: any` cases are 5-minute fixes.

### 3.6 Repo hygiene

- **Eight status/summary files at repo root**: `ATTRIBUTIONS.md`, `AUDIT_COMPLETE_SUMMARY.md`, `FINAL_STATUS_REPORT.md`, `IMPROVEMENTS_SUMMARY.md`, `OTP_IMPLEMENTATION_SUMMARY.md`, `QUICK_DEPLOY.md`, `RESEND_OTP_SETUP.md`, `UI_RESPONSIVENESS_REPORT.md`. Some overlap with `docs/`. Move historical summaries into `docs/history/` and keep root for `README.md` (currently absent) + maybe `ATTRIBUTIONS.md`.
- **`SupabaseTODODashboard.tsx` is 1,733 lines.** Split by section or move to `docs/`.
- Several tracked artifacts look like build outputs that should probably stay out of git: `.deploy-edge-payload.json`, `mcp-deploy-payload.json`, `edge-deploy-for-mcp.json`, `edge-mcp-args.json` (the last is gitignored, but the first three are not). Worth a `.gitignore` review.
- No top-level `README.md` — `package.json` is named `@figma/my-make-file`, which is the only "what is this project" surface a new contributor sees first.

### 3.7 `AppContext.tsx` — small smell

The auth `useEffect` declares `[isDemoMode]` as its dep array and re-creates the entire Supabase subscription whenever demo mode toggles. The cleanup unsubscribes correctly, but this means demo-mode toggling momentarily tears down auth listening. Either pull `isDemoMode` out of the closure (use a ref) or split the effect — one for the subscription (deps `[]`), one for the demo-mode-dependent decisions.

---

## 4. Cross-check vs. existing status docs

The repo already contains `FINAL_STATUS_REPORT.md`, `AUDIT_COMPLETE_SUMMARY.md`, and `docs/PROJECT_AUDIT_2026.md`. They are **honest and accurate** — claims like "29 page files still import mock data," "App.tsx still uses `activeTab` instead of a router," and "OTP verifies codes but does not complete a real signup/session flow by itself" all match what I saw. No inflated claims found. Use those docs for the functional/feature roadmap; this one is purely about code quality.

---

## 5. Suggested priority order

1. **Drop unused deps** (15 min) — pure win, shrinks lockfile and install time.
2. **Harden OTP edge function** (1–2 hr) — fail-closed CORS, hash codes in KV, rate-limit `send-otp`.
3. **Decide admin auth model** (design call, then ~1 day) — admin RLS policies vs. service-role edge proxy. Pick one and document.
4. **Re-enable `no-explicit-any` at warn + add a real `README.md`** (30 min).
5. **Add tests for the auth state machine and OTP verify branches** (half day) — biggest coverage-per-effort win.
6. **Migrate to react-router or remove the dep** — tracked work item; matches the existing status doc's "not production-ready" item.

---

*Generated by a 5–10 minute scan. Did not exhaustively audit all 48 page files, all 20 admin pages, the 1,733-line dashboard component, or Playwright/CI behavior under load. For deeper passes, run this report's items as separate focused audits.*
