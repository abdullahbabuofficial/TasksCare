# TasksCare Public Frontend — Consolidated 6-Agent E2E Audit Report

- **Branch:** `fix/public-frontend-e2e-audit` (branched from `main` @ `2bcf257`)
- **Date:** 2026-12-20
- **Scope:** Public marketing site (`/`, `/about`, `/contact`, `/terms`, `/privacy`, `/blogs`, `/blogs/:slug`, unknown routes), public auth & onboarding flows (`/sign-in`, `/sign-up`, `/forgot-password`, `/verify`, `/choose-role`, `/onboarding`, `/ref/:code`), shared UI primitives, CSS tokens, SEO/CWV assets, and core `App.tsx` shell overlap/routing.
- **Method:** 6 parallel specialist agents (5 read-only static + 1 live Chromium Playwright probe covering 13 routes × 7 viewports = 91 checks before catching the live `/choose-role` infinite-loop hang, followed by targeted live reproduction).

> **Note on running Agent 5 session:** Agent 5 (`Live E2E Investigator`) froze at `3:56AM` on a Chromium renderer spinning at **102.5% CPU / 7.2 GB RAM** while visiting `/choose-role`. That process was killed and reproduced in 4.1s — confirming a **real P0 infinite render/history loop** (`E-01` below). All 91 completed matrix checks were recovered from `audit-results.json`.

---

## 1. Consolidated Severity Summary (Deduplicated by Root Cause)

| Severity | Count | Key Categories |
|---|---:|---|
| **P0 — Blocker** | **16** | Infinite loop on `/choose-role` & `/onboarding`, startup `URIError` crash on `/ref/%...` & `/blogs/%...`, sticky header broken by `overflow-x: hidden`, `InputOTP` / prize-grid / `KYCForm` overflow on `320px`, `DarkModeToggle` overlapping `SupportLauncher` FAB, swallowed blog fetch errors, non-atomic onboarding, `kyc-documents` `getPublicUrl()`, placeholder WhatsApp/social links, dead "Keep me signed in", KYC Skip / Register / Google OAuth races, non-semantic `PostCard`, unlabeled `DarkModeButton`, WCAG AA token/gradient failures, 2.11 MB PNG hero, 1.48 MB public bundle preload, broken form `label`/ARIA |
| **P1 — Major** | **22** | Missing `viewport-fit=cover`/safe areas, 62–80% mobile auth hero, `<16px` inputs triggering iOS auto-zoom, `h-screen`/`100vh` & modal scroll clipping, `16×16px` icon controls, undersized UI primitives & header targets, missing `<form>` tags, OTP StrictMode/cross-button races, `RoleSelection` dead zones, `SiteHeader`/`SiteFooter`/CTA non-semantic links & modifier-click bug, missing 404 & soft-404 blog slug, markdown protocol-relative bypass & raw tables, OAuth redirect/referral loss, broken AuthFlow Back/Forward & reload loss, `BASE_URL` ignored, unguarded `response.json()` & timeouts, raw error leaks, hardcoded/conflicting SLA/privacy claims, `AppContext` non-admin RPC leak & listener churn, skip-link/landmarks/`aria-current`/`aria-expanded`/focus/heading/`aria-live`/`prefers-reduced-motion`, canonical/origin split & `BlogPosting` SEO, broken `SearchAction` `?q=`, `UploadProof` keyboard-hidden input, Tailwind v4 `cursor: pointer`, `tabular-nums` on OTP countdown |
| **P2 — Polish** | **13** | Orphan grids, hero `isolate` & invalid `hsl(var(--primary)/0.15)` glow, `Sheet`/auth card `p-8` padding, `SiteFooter` `768px` crush & email mismatch, `PaymentMethodIcon` clipped badge & invalid `aria-label`, `PublicBlog` pagination/alignment/`gap-0`/`Share` errors, `PublicAbout`/`PublicContact` polish, `ConfirmDialog` & primitive `forwardRef`/`type="button"`/`transition-all`, FAQ clipped ring, `Splash` skip & `MotionConfig`, `robots.txt`/`sitemap.xml`/`_headers`, duplicate oversized PNGs, `isNavigating` stuck flag |
| **Raw Agent Counts** | 130+ | A1 Layout: 22 · A2 Mobile: 22 · A3 Buttons: 37 · A4 States: 23 · A5 Live E2E: 91 checks + loop repro · A6 A11y/SEO/CWV: 26 |

---

## 2. Live Browser Matrix (Recovered from Agent 5 + Repro)

| Route | Final Path | Title | `h1` | Heading Issues | Canonical | `og:url` | Small Targets (`320` / `375` / `1280`) | Notable Issues |
|---|---|---|---:|---|---|---|---:|---|
| `/` | `/` | `TasksCare — Work Smart…` | 1 | `h2 -> h4 ("Product")` | `origin/` | `origin/` | 23 / 23 / 15 | 2.11 MB `auth-hero.jpg` + 405 KB `vendor-charts` preloaded; logo fetched twice (193 KB) |
| `/about` | `/about` | `About TasksCare…` | 1 | `h2 -> h4 ("Product")` | `origin/about` | `origin/about` | 26 / 26 / 15 | Tight `320px` `৳3.2 Cr+` stat card |
| `/contact` | `/contact` | `Contact TasksCare…` | 1 | `h2 -> h4 ("Product")` | `origin/contact` | `origin/contact` | 24 / 24 / 17 | Dummy `wa.me/8801XXXXXXXXX` |
| `/terms` | `/terms` | `Terms of Service…` | 1 | `h2 -> h4 ("Product")` | `origin/terms` | `origin/terms` | 22 / 22 / 15 | Unlinked `info@taskscare.com` / Contact text |
| `/privacy` | `/privacy` | `Privacy Policy…` | 1 | `h2 -> h4 ("Product")` | `origin/privacy` | `origin/privacy` | 22 / 22 / 15 | Conflicting 48h vs 90d deletion SLA |
| `/blogs` | `/blogs` | `Blog — TasksCare` | 1 | `h2 -> h4 ("Product")` | `origin/blogs` | `origin/blogs` | 25 / 25 / 15 | Non-semantic `<Card onClick>`, ignores `?q=`, no `.catch()` |
| `/blogs/how-taskscare-works` | `/blogs/how-taskscare-works` | `How TasksCare Works…` | **2** | `h2 -> h4 ("Product")` | `/blogs` (wrong) | `/blogs` (wrong) | 27 / 27 / 15 | Double `h1`, stale OG/canonical, `prose-sm` dead |
| `/blogs/does-not-exist` | `/blogs/does-not-exist` | `Blog — TasksCare` | 1 | `h2 -> h4 ("Product")` | `/blogs` | `/blogs` | 25 / 25 / 15 | Soft-404 silently shows post list |
| `/nonexistent-route` | `/` | `Welcome · TasksCare` | **0** | — | `origin/` | `https://taskscare.com/` | 0 / 0 / 0 | Rewrites to `/`, plays 2.5s Splash |
| `/sign-in` | `/sign-in` | `Sign in · TasksCare` | 1 | — | `origin/sign-in` | `https://taskscare.com/` | 4 / 4 / 4 | `auth-hero.jpg` (2.11 MB PNG) rendered on `375px` mobile; no ThemeToggle |
| `/sign-up` | `/sign-up` | `Create account · TasksCare` | 1 | — | `origin/sign-up` | `https://taskscare.com/` | 4 / 4 / 4 | `inviteCode` `14px` auto-zoom; unlinked Terms/Privacy; wipes form on advance |
| `/forgot-password` | `/forgot-password` | `Sign in · TasksCare` (wrong) | 1 | — | `/sign-in` (wrong) | `https://taskscare.com/` | 3 / 3 / 0 | No `<form>`, meta stuck on `/sign-in` |
| `/verify` | `/verify` | `Verify email · TasksCare` | 1 | — | `origin/verify` | `https://taskscare.com/` | 4 / 4 / 0 | OTP overflows `320px`/`375px` cards; green "Ready to resend" when `!hasTarget` |
| `/choose-role` | **HANG** | — | — | — | — | — | — | **P0 infinite `replaceState`↔`setAuthStep` loop** (102.5% CPU, 7.2 GB RAM) |
| `/onboarding` | **Same bug class** | — | — | — | — | — | — | Shares `Effect 1` ↔ `Effect 2` ↔ `Effect 4` loop + `KYCForm` `320px` overflow |
| `/ref/%E0%A4%A` | **CRASH** | Error | 0 | — | — | — | — | Unguarded `decodeURIComponent` at module load (`App.tsx:100`) / Vite middleware |

---

## 3. Deduplicated P0 Blockers

| ID | Cross-Refs | Root Cause & Exact File:Line | Fix |
|---|---|---|---|
| **P0-01** | `E-01` (live repro) | **Infinite render/history loop on `/choose-role` & `/onboarding`:** `src/app/App.tsx:376-458` — `Effect 1` reads `window.location.pathname` and calls `setAuthStep()`, `Effect 2` redirects unverified `role-select`/`kyc` to `register` (`replaceState` `/sign-up`), `Effect 4` runs in the same commit with stale `authStep` and calls `replaceState` back to `/choose-role`, ping-ponging forever at 100% CPU / 7+ GB RAM. | Unify auth URL synchronization into one deterministic effect/state machine using a ref to track intent, remove stale `replaceState` fight, guard unverified routes *before* rendering. |
| **P0-02** | `S-01` | **Unguarded `decodeURIComponent` crash:** `src/app/App.tsx:100` (module load!) and `src/app/pages/public/PublicBlog.tsx:42`. | Add `safeDecodeURIComponent()` helper in `src/lib/siteConfig.ts`; reuse `normalizeReferralCodeInput()`. |
| **P0-03** | `L-01` | **Broken sticky `SiteHeader`:** `src/styles/theme.css:296-301` sets `overflow-x: hidden` on `html, body, #root`, computing `overflow-y: auto` and detaching `position: sticky`. | Replace `overflow-x: hidden` with `overflow-x: clip` and fix real overflowing elements; add `scroll-padding-top: 5rem`. |
| **P0-04** | `L-02`, `M-01` | **`InputOTP` overflows `320px`/`375px`/`390px` cards:** `OTPVerification.tsx:163,189`, `PasswordResetVerify.tsx:192,212`, `ui/input-otp.tsx:53` (`~296px` row inside `222px` card). | Responsive card padding `p-5 sm:p-8` + responsive OTP slots (`h-11 w-9 min-w-0 sm:w-10`) & tight gaps. |
| **P0-05** | `L-03`, `M-10` | **Prize milestones 3-col grid overflows `320px`/`375px`/`390px`:** `PublicHome.tsx:369-384` (`"Smartphone"` overflows `48px` inner width). | `grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3` with compact horizontal row on mobile + `min-w-0`. |
| **P0-06** | `L-04`, `M-03` | **`KYCForm` action buttons overflow `320px` card:** `KYCForm.tsx:94,257-276` (`~249–256px` buttons inside `222px` card). | `p-5 sm:p-8` on card + `flex-col-reverse gap-3 sm:flex-row` buttons (`h-11`). |
| **P0-07** | `M-02`, `B-08`, `A-04` | **`DarkModeToggle` overlaps `SupportLauncher` FAB (`32×28px` mobile, `24×28px` desktop) & lacks `aria-label`:** `App.tsx:971-1003`, `SupportLauncher.tsx:51-56`. | Stack vertically with clear separation (`bottom-[calc(8.25rem+env(safe-area-inset-bottom))] right-4 md:bottom-[5.25rem] md:right-6`), `size-11`, and reuse accessible `ThemeToggleButton`. |
| **P0-08** | `S-02`, `B-15`, `A-20` | **`PublicBlog` swallows fetch rejections:** `PublicBlog.tsx:369-376` has no `.catch()`, masking errors as `"No blog posts published yet."` with zero Retry. | Add `loadError` state, `try/catch`, human-readable error card + Retry button. |
| **P0-09** | `S-03`, `B-04` | **Non-atomic onboarding & KYC Skip double-submit race:** `KYCForm.tsx:257-267` toasts success *before* `onComplete()` resolves and bypasses `isSubmitting`; `src/lib/api/auth.ts:85-166` leaves users stranded if Storage upload fails after `/auth/register-confirmed`. | Shared `inFlightRef` + `isSubmitting` guard; await `onComplete` before success toast; commit account creation cleanly so post-auth upload errors are recoverable instead of stranding the user. |
| **P0-10** | `S-04` | **Private `kyc-documents` bucket stored via `getPublicUrl()`:** `src/lib/api/auth.ts:134,138`, `mutationApi.ts:1195`, `AdminKYCReview.tsx:82-83`. | Store object paths for private bucket (and/or helper returning signed URLs safely with backward-compat for legacy URLs; documented clearly as residual backend migration item if DB policies need updating). |
| **P0-11** | `B-01`, `B-02`, `S-10`, `A-18` | **Placeholder WhatsApp (`wa.me/8801XXXXXXXXX`) & bare social root URLs (`facebook.com`, etc.):** `PublicContact.tsx:236`, `SiteFooter.tsx:70-74`, `index.html:59-64`. | Centralize in `siteConfig.ts`; omit unconfigured WhatsApp/social links instead of shipping dead placeholders. |
| **P0-12** | `B-03`, `S-14` | **Dead "Keep me signed in" checkbox:** `Login.tsx:33,214-219`, `supabaseClient.ts:10`. | Wire real `localStorage` vs `sessionStorage` adapter in `supabaseClient.ts` driven by `rememberMe`. |
| **P0-13** | `B-05`, `B-06`, `S-14` | **`Register` wipes form & skips double-submit; `GoogleSignInButton` locks forever on error/bfcache:** `Register.tsx:104-134`, `GoogleSignInButton.tsx:39-68`. | Preserve draft on advancing to `/verify`, add `hasSubmittedRef`/loading; wrap Google sign-in in `try/catch` + `inFlightRef` + `pageshow` bfcache reset + `Loader2`/`aria-busy`. |
| **P0-14** | `B-07`, `A-03`, `S-16` | **`PostCard` is a non-semantic clickable `<div>`:** `PublicBlog.tsx:52-87`. | Semantic `<a href="/blogs/...">` with modifier-key-safe SPA handler and `focus-visible` ring. |
| **P0-15** | `A-01`, `A-02` | **WCAG 2.1 AA contrast failures in Light & Dark tokens + gradients:** `theme.css`, `PublicHome.tsx`, `AuthLayout.tsx`, `Splash.tsx`, `SiteFooter.tsx`, `paymentMethods.ts`. | Darken light `--primary`/`--secondary`/`--success`/`--warning`/`--destructive`/`--info`/`--muted-foreground`/`--input`, darken dark `--primary` (or `--primary-foreground`) & lighten `--input`, fix prize banner & scrim stops. |
| **P0-16** | `A-05`, `A-06`, `A-07` | **2.11 MB misnamed PNG hero, 1.48 MB preloaded JS/CSS (Recharts on `/`), & broken form `label`/ARIA:** `public/auth-hero.jpg`, `App.tsx`, `KYCForm.tsx`, `OTPVerification.tsx`, `UploadProof.tsx`. | Optimize hero to WebP/JPEG + real `1200×630` `og-image.jpg`; lazy-split `AuthenticatedApp` from `App.tsx`; wire `id`/`htmlFor`/`aria-invalid`/`aria-describedby`/`aria-label`. |

*(Consolidated P1 & P2 findings are mapped 1-to-1 to implementation tasks in `docs/PUBLIC_FRONTEND_PLAN.md`.)*

---

## 4. Verified Passing Baselines

- Zero occurrences of `alert()`, `confirm()`, `prompt()`, or `href="#"` in public/auth code.
- Outer horizontal gutters `>= 16px` (`px-4`) held across all marketing/auth views at `320px`.
- Zero JS media-query render forks on public/auth routes (CSS breakpoints only).
- `BrandLogo` sets explicit `width={1132} height={258}`, `decoding="async"`, `object-contain`.
- All 6 blog slugs in `public/sitemap.xml` match seeded migration `20260502190000_taskscare_marketing.sql`.
- Direct `/verify` visit without draft does NOT fire an unwanted OTP email (verified safe; only the green `"Ready to resend"` badge is misleading).
- `SiteHeader` already includes a `ThemeToggle` (fixed to use `resolvedTheme` + dynamic label).
