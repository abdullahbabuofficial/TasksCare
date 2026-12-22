# TasksCare Public Frontend — Master Remediation & Enhancement Plan

- **Branch:** `fix/public-frontend-e2e-audit`
- **Source Audit:** [reports/public-frontend-audit.md](../reports/public-frontend-audit.md)
- **Constraint:** Strict disjoint file ownership per wave. No two parallel agents edit the same file. Existing unstaged edit in `mobile/android/gradle/wrapper/gradle-wrapper.properties` must remain untouched.

---

## Wave Execution Order & Gates

```text
Wave 0 (Foundations & Tokens)      → gate: typecheck, lint, test
  ↓
Wave A (P0 Blockers, Shell & Pages) → gate: typecheck, lint, test
  ↓
Wave B (Auth & Onboarding Flows)    → gate: typecheck, lint, test
  ↓
Wave C (Assets, Touch & E2E Suite)  → gate: typecheck, lint, test, build, playwright
  ↓
Wave D (Self-Healing & Sign-Off)    → max 2 fix loops → final executive report
```

---

## Wave 0 — Foundations, Design Tokens, Shared Primitives & Lib Utilities

| Agent | Exclusive File Ownership | Key Deliverables | Acceptance Criteria |
|---|---|---|---|
| **W0-1** | `src/styles/theme.css`, `index.html`, `public/_headers`, `public/robots.txt` | WCAG 2.1 AA tokens (Light & Dark); `overflow-x: clip`; `scroll-padding-top`/`bottom`; `cursor: pointer`; `touch-action: manipulation`; `textarea, select` 16px base; `text-wrap: balance/pretty`; `prefers-reduced-motion` rules; `.auth-screen` safe-areas & `clip`; `viewport-fit=cover, interactive-widget=resizes-content`; static canonical; clean JSON-LD `sameAs`; Cloudflare `_headers`; complete `robots.txt` | Light/Dark token contrast >= 4.5:1 (UI >= 3:1); no `overflow-x: hidden` on root |
| **W0-2** | `src/app/components/ui/{button,input,textarea,tabs,accordion,badge,card,select,checkbox,switch,sheet,dialog,drawer,input-otp,use-mobile,page-header}.tsx`, `src/app/components/{ConfirmDialog,ErrorBoundary,LoadingSkeletons,AppLoadingScreen,ThemeToggleButton,PasswordInput}.tsx` | `Button` default `type="button"`, `loading`, tactile `:active`, `h-11 md:h-9`; `forwardRef` on primitives; `lg:text-sm` inputs (no iPad zoom); `CardTitle` `<div>`; `Dialog`/`Drawer` `dvh` + scroll; `Sheet`/`Dialog` `44px` close; `InputOTP` `320px` fit; `Checkbox`/`Switch` expanded hit areas; `BlogCardSkeleton`/`BlogDetailSkeleton`; safe `ErrorBoundary` w/ Reload+Home; shared `ThemeToggleButton` & `PasswordInput` | Zero primitive `<44px` blockers on mobile; `forwardRef` clean; geometry-matched skeletons |
| **W0-3** | `src/lib/{siteConfig,siteUrl,paymentMethods,renderMarkdown,spaRouteMeta,useSpaRoute,validators}.ts(x)`, `src/lib/api/{contactApi,newsletterApi,oauth,auth}.ts`, `src/main.tsx` | `siteConfig.ts` (apex `https://taskscare.com`, `safeDecodeURIComponent`, `shouldHandleClientNavigation`, `stripBasePath`, `fetchJsonWithTimeout`, optional env-driven WhatsApp/social); `paymentMethods` AA contrast; `renderMarkdown` safe URLs + GFM tables + images + `headingLevelOffset` + `[overflow-wrap:anywhere]`; sanitized API error copy; `oauth.ts` `redirectTo` `/sign-in`; `auth.ts` timeout + atomic onboarding (account committed before upload); `useSpaRoute` `forgotPassword` & apex canonical; `isValidEmail` `.trim()`; remove duplicate canonical in `main.tsx` | Zero `//` protocol-relative bypass; GFM table renders; human-safe errors; `redirectTo` lands in `AppProvider` |

---

## Wave A — P0 Blockers, Routing, Bundle Split, Public Shell & Marketing Pages

| Agent | Exclusive File Ownership | Key Deliverables | Acceptance Criteria |
|---|---|---|---|
| **WA-1** | `src/app/App.tsx`, `src/app/contexts/AppContext.tsx` | Fix `/choose-role` & `/onboarding` infinite loop (`Effect 1↔2↔4`); `safeDecodeURIComponent` in `/ref/`; `AuthenticatedApp` lazy split (drop `vendor-charts`/`vendor-motion` from public preload!); `<MotionConfig reducedMotion="user">`; `<ErrorBoundary>` outside `<AppProvider>`; `pushState`+`popstate`+`sessionStorage` draft in `AuthFlow`; OAuth `?error=` toast; `DarkModeToggle` un-overlapped (`size-11` + `ThemeToggleButton`); `h-dvh` + `<main>` bottom-nav offset + Retry on `dataLoadError`; `refreshData()` admin-RPC gate; `pendingRegistration` ref in auth listener; post-OAuth referral attribution & clear on logout | `/choose-role` & `/onboarding` redirect cleanly with 0 hang; `/` bundle drops Recharts preload; `DarkModeToggle` does not overlap `SupportLauncher` |
| **WA-2** | `src/app/pages/public/{PublicSite,PublicNotFound}.tsx`, `src/app/components/public/{SiteHeader,SiteFooter}.tsx` | `PublicNotFound` (`noindex`); skip link + `<main id="main-content" tabIndex={-1}>`; focus management + live route announcer; apex canonical + `BlogPosting` JSON-LD injection; `BASE_URL` routing; SPA hash scrolling; `SiteHeader` real `<a href>` + `aria-current="page"` + `<SheetTrigger asChild>` + `ThemeToggleButton` + `768px` squeeze fix + `44px` mobile + safe areas; `SiteFooter` `lg:grid-cols-12` + modifier-safe links + configured-only socials + `info@taskscare.com` + Trustpilot AA + `<nav aria-label="Footer">` + no `h2→h4` skip + `44px` links | All nav/footer links are real `<a>` supporting Cmd-click; `scrollWidth <= clientWidth` at `768px` & `320px`; zero dead social links |
| **WA-3** | `src/app/pages/public/{PublicHome,PublicAbout,PublicContact,PublicTerms,PublicPrivacy}.tsx` | `PublicHome` `grid-cols-1 sm:grid-cols-3` prizes + darkened gradient + `isolate` + `color-mix` glow + hero `fetchPriority`/`aspect`/dimensions + `"Sample dashboard"` label + `<a href>` CTAs + `scroll-mt-20` + balanced grids + FAQ focus ring/hover + `<h3>` + SLA copy; `PublicAbout` `h-12` `<a href>` CTAs + `320px` stats + dot alignment; `PublicContact` remove dummy WhatsApp + `<fieldset disabled>` + `useRef` + `maxLength` + `.trim()` + inline focus-first-error + click-to-copy email + legal links + `aria-invalid`/`aria-describedby`; `PublicTerms`/`PublicPrivacy` clickable email/Contact + reconciled copy + anchor IDs & mini-TOC | Zero overflow on `320px` prizes; zero dummy `wa.me`; Contact handles `200`/`500`/`delayed` cleanly |
| **WA-4** | `src/app/pages/public/PublicBlog.tsx`, `src/app/components/{AuthLayout,GoogleSignInButton,UploadProof,PaymentMethodIcon}.tsx` | `PublicBlog` `.catch()` error+Retry, `safeDecodeURIComponent`, post 404, detail skeleton (no flash), geometry-matched card skeletons, `<a href>` `PostCard`, `?q=` URL sync + `/` shortcut + `type="search"` + `44px` clear button, reading progress + auto-TOC, `onPostMeta`/`BlogPosting`, single `<h1>` (`headingLevelOffset={1}` + strip duplicate), `[overflow-wrap:anywhere]`, `aspect-[16/9]` cover w/ `onError`, Share error handling + `<Check />` + `aria-live`, Newsletter `aria-busy`/reset/`role="status"`, client Load More pagination; `AuthLayout` compact mobile hero + `100dvh` + `1600px` cap + AA scrim + safe-areas + skip link + `ThemeToggleButton`; `GoogleSignInButton` `try/catch` + `inFlightRef` + `pageshow` reset + spinner; `UploadProof` `sr-only` input + `inputId` + `44px` labeled remove + raster MIME + value reset; `PaymentMethodIcon` unclipped `TRC20`/`ERC20` `10px` badge + valid ARIA | Single `h1` on articles; 5-state complete on `/blogs`; keyboard-accessible upload & post cards; Google button never locks |

---

## Wave B — Auth & Onboarding Flows

| Agent | Exclusive File Ownership | Key Deliverables | Acceptance Criteria |
|---|---|---|---|
| **WB-1** | `src/app/pages/auth/{Login,Register,Splash}.tsx`, `src/lib/api/supabaseClient.ts` | `supabaseClient` `setRememberMe` (`localStorage` vs `sessionStorage`); `Login` wired `rememberMe`, `PasswordInput`, keyboard hints, `.trim()`, `aria-invalid`/`describedby`, `role="alert"`, `<fieldset disabled>`, `useRef` lock, `loading`, remove stuck `isNavigating`, `min-h-10` links, respect `registrationEnabled` on Google button copy; `Register` preserve draft on advance, `PasswordInput`, `text-base lg:text-sm` `inviteCode`, clickable `/terms` & `/privacy`, AA strength meter + `role="status"`, inline validation on Submit, remove dead toast; `Splash` `min-h-dvh`, `sr-only` `<h1>`, AA contrast, `Skip` button | Enter submits; Back from `/verify` preserves draft; `rememberMe` actually switches storage; zero 14px iOS zoom |
| **WB-2** | `src/app/pages/auth/{ForgotPassword,PasswordResetVerify,OTPVerification}.tsx` | `<form onSubmit>` on all steps; `<main id="main-content">`; `p-5 sm:p-8`; `break-all` email; `fetchJsonWithTimeout`; `InputOTP` `320px` fit + `aria-label`; `tabular-nums` on countdown/attempts; `OTPVerification` `sentRef` StrictMode guard + `isSendingInitial` + `verified` lock + timeout cleanup + hide green `"Ready to resend"` when `!hasTarget` + `"Go to Sign Up"` CTA; `PasswordResetVerify` `PasswordInput` + `autoComplete="new-password"` + step-2 Back button; mutual disable & `useRef` locks; `role="alert"`/`status`; `44px` controls | Zero OTP overflow at `320px`; Enter submits; StrictMode sends OTP once; mutual button disable |
| **WB-3** | `src/app/pages/auth/{RoleSelection,KYCForm}.tsx` | `RoleSelection` whole card as semantic `<button type="button">`, `selectingRef`, `h-11` visual CTA, escrow copy; `KYCForm` `<form onSubmit>`, `p-5 sm:p-8`, `flex-col-reverse sm:flex-row`, shared `inFlightRef`/`isSubmitting` for BOTH Skip & Submit (toast ONLY after `await onComplete()`!), `<fieldset disabled>`, fix `<Label htmlFor="gender"/"documentType">` + `UploadProof` `inputId`/`previewAlt`, `type="tel"` + `autoComplete` + `enterKeyHint`, inline validation (phone, DOB >= 18) + focus first error, `44px` controls | Zero overflow at `320px`; Skip cannot double-submit or toast before resolve; all labels bound |

---

## Wave C — Asset Optimization, Mobile Shell Polish & Full Playwright E2E Suite

| Agent | Exclusive File Ownership | Key Deliverables | Acceptance Criteria |
|---|---|---|---|
| **WC-1** | `src/app/components/{SupportChatDialog,TopBar,MobileSidebar}.tsx` | `SupportChatDialog` replace raw `text-sm` `<textarea>` with `<Textarea>` (`text-base lg:text-sm` — stops iOS zoom), `h-[85dvh]`, safe-area composer padding; `TopBar` `size-11 md:size-9` icons; `MobileSidebar` `min-h-11` nav items | Zero `<16px` inputs on touch devices; soft keyboard keeps composer usable |
| **WC-2** | `playwright.config.ts`, `e2e/smoke.spec.ts`, `e2e/public-frontend.spec.ts` | `PW_CHROMIUM_EXECUTABLE_PATH` support; hardened `smoke.spec.ts`; comprehensive `public-frontend.spec.ts` covering all public+auth routes, 7 viewports overflow + sticky header check, touch-target floor, single `h1`, heading order, canonical/meta, skip-link & mobile drawer, `5-state` `page.route()` mocks (`200`/`empty`/`401`/`500`/`delayed`), forms, `?q=` sync, `/choose-role` & `/onboarding` non-hang, `/ref/%E0%A4%A` non-crash, Back/Forward, dark mode toggle | All specs deterministic & passing against `vite preview` |
| **Asset Opt** | `public/auth-hero.jpg`, `public/og-image.jpg` (new), `public/brand/taskscare-header-footer-logo.png` (optional if compressed cleanly) | Convert misnamed 2.11 MB PNG `auth-hero.jpg` into optimized JPEG (`<200 KB`) + generate `1200×630` `og-image.jpg` matching `index.html` metadata | Significant LCP payload drop; valid `image/jpeg` MIME & exact `1200×630` OG |

---

## Wave D — Final Gate & Self-Healing Verification

1. `npm run typecheck`
2. `npm run lint`
3. `npm run test`
4. `VITE_SUPABASE_URL=https://placeholder.supabase.co VITE_SUPABASE_ANON_KEY=placeholder-anon-key VITE_PUBLIC_SITE_URL=https://taskscare.com VITE_USE_SUPABASE_DATA=true npm run build`
5. `PW_BUILT=1 PW_CHROMIUM_EXECUTABLE_PATH="..." npx playwright test`
6. Check `dist/index.html` modulepreload list confirms `vendor-charts` is NO LONGER preloaded on public routes.
7. Max 2 targeted fix loops for any failures, then Final Executive Sign-Off.
