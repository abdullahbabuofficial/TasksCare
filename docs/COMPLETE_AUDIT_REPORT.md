# TasksCare / EarnTask Pro — Complete Audit Report

**Date:** 2026-04-27  
**Version:** 1.0  
**Scope:** Full codebase review covering architecture, UI, backend, security, DevOps, and deployment readiness.

---

## 1. Repository Overview

**Project name:** EarnTask Pro / TasksCare  
**Domain:** `https://www.taskscare.com`  
**Type:** Microtask earning platform — users complete tasks (installs, reviews, surveys) posted by agents and earn USD/BDT rewards with a multi-level referral system.

### User Roles

| Role | Capability |
|------|-----------|
| **User** | Browse & complete tasks, wallet, referrals, leaderboard, KYC |
| **Agent** | Post tasks, review submissions, deposit funds, reporting |
| **Admin** | Full platform oversight — users, tasks, KYC, fraud, announcements, currency, system logs |

---

## 2. Technology Stack

### Frontend

| Technology | Version | Purpose |
|-----------|---------|---------|
| React | 18.3.1 | UI framework |
| TypeScript | 5.8.3 | Type safety |
| Vite | 6.3.5 | Build tool / dev server |
| Tailwind CSS | 4.1.12 | Utility-first styling |
| shadcn/ui (Radix UI) | Various | Accessible component library |
| Lucide React | 0.487.0 | Icon set |
| Motion (Framer) | 12.23.24 | Animations |
| next-themes | 0.4.6 | Dark/light theme |
| Recharts | 2.15.2 | Data charts |
| react-hook-form | 7.55.0 | Form state management |
| sonner | 2.0.3 | Toast notifications |
| date-fns | 3.6.0 | Date utilities |
| Embla Carousel | 8.6.0 | Carousel component |
| input-otp | 1.4.2 | OTP input UI |

### Backend / Infrastructure

| Technology | Purpose |
|-----------|---------|
| Supabase | Auth, PostgreSQL database, Row-Level Security, Edge Functions, Storage |
| Supabase Edge Functions (Deno) | Custom OTP email delivery via Resend |
| Resend | Transactional email (OTP codes) |
| Vercel | Primary production deployment host |
| Netlify | Alternative deployment target |
| GitLab CI | Mirror repository with CI pipeline |

### Dev Tooling

| Tool | Version | Purpose |
|------|---------|---------|
| ESLint | 9.24.0 | Linting |
| Prettier | 3.5.3 | Code formatting |
| Vitest | 3.1.1 | Unit tests |
| Playwright | 1.52.0 | E2E browser tests |
| jsdom | 26.0.0 | Test environment |

---

## 3. Codebase Structure

```
TasksCare/
├── .github/workflows/        # CI/CD workflows
├── docs/                     # Architecture docs, audit reports
│   ├── history/              # Historical status snapshots
│   ├── AUTH_MODEL.md
│   ├── BACKEND_CHECKLIST.md
│   ├── EDGE_ARCHITECTURE.md
│   ├── FRONTEND_UI_AUDIT_2026-04-27.md
│   └── PROJECT_AUDIT_2026.md
├── e2e/                      # Playwright E2E tests
├── guidelines/               # Development guidelines
├── public/                   # Static assets (favicon)
├── scripts/                  # Helper scripts (deploy, push)
├── src/
│   ├── app/
│   │   ├── components/       # Shared UI components
│   │   │   ├── ui/           # shadcn/ui primitives (40+ components)
│   │   │   └── figma/        # Figma-generated helpers
│   │   ├── contexts/         # React context (AppContext — auth, role, nav)
│   │   ├── lib/              # Mock data, app config, money utils
│   │   └── pages/
│   │       ├── auth/         # Splash, Login, Register, OTP, KYC, Roles
│   │       ├── user/         # 13 user-facing pages
│   │       ├── agent/        # 8 agent pages
│   │       └── admin/        # 20 admin pages
│   ├── lib/
│   │   ├── api/              # Supabase client, remote data fetchers, mappers, auth
│   │   └── supabase/         # Config (URL + anon key)
│   └── styles/               # Global CSS, Tailwind config, theme
├── supabase/
│   ├── config.toml           # Supabase project config
│   ├── functions/            # Edge function source (OTP server)
│   └── migrations/           # SQL migrations (core schema + RLS)
├── utils/supabase/           # Supabase info utilities
├── index.html                # SPA entry point
├── vite.config.ts            # Vite config (aliasing, Tailwind plugin)
├── vercel.json               # Vercel SPA rewrite rules
├── netlify.toml              # Netlify build + redirect rules
└── package.json              # Dependencies and scripts
```

### Page Count

| Section | Pages |
|---------|-------|
| Auth    | 8     |
| User    | 13    |
| Agent   | 8     |
| Admin   | 20    |
| **Total** | **49** |

---

## 4. Architecture Assessment

### 4.1 Navigation Model

**Current:** Custom `activeTab` string-based in-memory routing inside `AppContext`.  
**Issue:** No URL-based routing — no deep links, no browser back/forward, no shareable URLs.  
**Severity:** High — non-standard for a production SPA.  
**Recommendation:** Migrate to React Router v6 or TanStack Router.

### 4.2 State Management

**Current:** Single monolithic `AppContext` managing auth, navigation, notifications, tasks, and user data.  
**Issue:** Context grows too large; causes unnecessary re-renders across the tree.  
**Severity:** Medium.  
**Recommendation:** Split into AuthContext, NavigationContext, NotificationContext; add server-state library (TanStack Query) for data fetching.

### 4.3 Data Layer

**Current:** 29 of 49 page files import from `src/app/lib/mockData.ts`. Remote data fetching limited to profile and task list reads.  
**Issue:** Most CRUD actions (task submit, wallet withdraw, referral, admin moderation) are toast-simulated with no backend calls.  
**Severity:** Critical for production.  
**Recommendation:** Replace mock data in each feature area per the phased roadmap in `docs/PROJECT_AUDIT_2026.md`.

### 4.4 Authentication

**Current:** Custom OTP email flow (via Supabase Edge Function + Resend) combined with `supabase.auth.signInWithPassword`.  
**Strengths:** Real password auth, session restore via `onAuthStateChange`, and logout are wired.  
**Gaps:**
- OTP flow is parallel/custom, not using Supabase native email confirmation.
- KYC document uploads are preview-only (no durable storage).
- No refresh-token rotation handling explicitly coded.

### 4.5 Database / Backend

**Strengths:**
- Core schema is well-designed: `profiles`, `tasks`, `task_submissions`, `transactions`, `referrals`, `notifications`.
- RLS is enabled on all tables with sensible policies.
- Indexes cover common queries (by user, status, referral code).

**Gaps:**
- No `kv_store_83992acc` table migration for the Edge function OTP deduplication.
- Admin-level RLS policies are in a separate migration but need service-role verification in Edge functions.
- No webhook/trigger automation for wallet credit on task approval.
- No storage bucket configuration for KYC/proof/avatar uploads.

### 4.6 Security

| Item | Status | Notes |
|------|--------|-------|
| RLS enabled | ✅ | All tables protected |
| Admin RLS policies | ⚠️ | Present but service-role path needs validation |
| CORS config | ⚠️ | Edge function uses permissive fallback — needs `CORS_ALLOWED_ORIGINS` set |
| Hardcoded secrets | ✅ | No secrets in source; fallback anon keys in `config.ts` are public |
| File upload validation | ⚠️ | Client-side type/size checks only; no server-side validation |
| Rate limiting | ❌ | No rate limiting on OTP or auth endpoints |
| CSRF protection | ✅ | Handled by Supabase JWT |
| SQL injection | ✅ | Uses parameterized queries via Supabase SDK |
| XSS | ✅ | React escapes output by default |

### 4.7 Performance

| Item | Status |
|------|--------|
| Code splitting | ❌ No lazy loading — all pages bundled together |
| Image optimization | ⚠️ Minimal — `ImageWithFallback` component exists |
| Bundle size | ⚠️ Large — Radix UI + Recharts + Motion + all pages at once |
| Caching strategy | ❌ No cache headers configured |
| CDN | ✅ Vercel edge network handles static delivery |

---

## 5. UI/UX Audit Summary

### 5.1 Strengths

- **Broad screen coverage:** 49 pages spanning all three roles, fully navigable in demo mode.
- **Consistent design language:** shadcn/ui primitives ensure accessible, visually consistent components.
- **Dark/light theme:** Implemented via `next-themes` with CSS custom properties.
- **Responsive layout:** Mobile-first with BottomNav + desktop sidebar, breakpoint-driven.
- **Rich component library:** 40+ Radix/shadcn primitives (accordion, calendar, carousel, charts, OTP input, resizable panels, etc.).
- **Internationalization-ready:** Currency toggle between USD and BDT built in.

### 5.2 Gaps

| Gap | Affected Pages | Severity |
|-----|----------------|---------|
| Mock-backed data | 29/49 pages | Critical |
| No real router | All | High |
| Simulated async flows | `CreateTask.tsx`, `AgentDeposit.tsx` | High |
| Preview-only file uploads | 5 pages | High |
| Local-only notifications | `UserNotifications`, `NotificationDropdown` | High |
| Internal debug tools in shipped app | `AuditTracker`, `SupabaseTODODashboard` | Medium |
| Local-only settings saves | `AgentSettings`, `AdminSettings`, multiple | Medium |
| Mock leaderboard | `UserLeaderboard` | Medium |
| No pagination in admin lists | Admin pages | Medium |
| No toast deduplication | All | Low |

---

## 6. DevOps and CI/CD Audit

### 6.1 Current CI Workflow (`.github/workflows/ci.yml`)

```
Install → Lint → Unit Tests → Typecheck → Build → E2E Smoke
```

**Assessment:** Solid foundation. Runs on `push`/`PR` to `main`/`master`.

**Gaps:**
- No deployment steps.
- No environment-specific secrets handling.
- No Supabase migration runner.
- No Playwright full E2E (only HTTP smoke check).
- No performance budgets or Lighthouse CI.
- No dependency vulnerability scanning.
- No code coverage reporting.

### 6.2 Deployment Targets

| Target | Config | Status |
|--------|--------|--------|
| Vercel | `vercel.json` (SPA rewrite) | Ready — needs env vars set |
| Netlify | `netlify.toml` (build + redirect) | Ready — needs env vars set |
| GitLab Pages | `.gitlab-ci.yml` + `push-gitlab.sh` | Configured with base path |

---

## 7. Dependency Audit

| Category | Assessment |
|----------|-----------|
| React ecosystem | Up-to-date (React 18.3, no React 19 yet) |
| Supabase JS | 2.49.8 — current |
| Vite | 6.3.5 — current |
| TypeScript | 5.8.3 — current |
| Tailwind | 4.1.12 — current major version |
| Playwright | 1.52.0 — current |
| All dependencies | No known critical CVEs in package.json |

---

## 8. Production Readiness Checklist

### Must-Have Before Launch (Critical)

- [ ] Replace `activeTab` routing with React Router
- [ ] Remove `AuditTracker`, `SupabaseTODODashboard`, `RoleSwitcher` from production build
- [ ] Implement persistent task submission CRUD (user + agent flows)
- [ ] Implement persistent wallet/deposit/withdrawal flows
- [ ] Connect notifications to Supabase backend
- [ ] Connect referrals to Supabase backend
- [ ] Implement real file uploads (Supabase Storage) for KYC, proofs, avatars
- [ ] Add `kv_store_83992acc` table migration for Edge OTP function
- [ ] Set `CORS_ALLOWED_ORIGINS` in Edge function secrets
- [ ] Set all `VITE_*` env vars in Vercel production project settings
- [ ] Set `VITE_USE_SUPABASE_DATA=true` in production

### Should-Have (High Priority)

- [ ] Route-based code splitting (lazy imports per page)
- [ ] TanStack Query for server-state management
- [ ] Admin service-role operations (via secure Edge functions)
- [ ] Rate limiting on OTP endpoints
- [ ] Server-side file type/size validation
- [ ] Supabase storage bucket policies
- [ ] Trigger/function for automatic wallet credit on task approval
- [ ] Error boundary components across all pages
- [ ] Loading skeleton states (partially done) for all async pages

### Nice-to-Have (Medium Priority)

- [ ] PWA manifest + service worker for offline-capable mobile experience
- [ ] Lighthouse CI performance budget enforcement
- [ ] Automated database backup schedule
- [ ] Monitoring / alerting (Sentry or Supabase log drain)
- [ ] A/B testing infrastructure
- [ ] Multi-language i18n support
- [ ] Push notifications (FCM via Supabase Realtime)

---

## 9. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Users see mock data in production if `VITE_USE_SUPABASE_DATA` is not set | High | Critical | Set flag + validate in CI |
| KYC documents lost because uploads are preview-only | High | Critical | Implement Supabase Storage upload before launch |
| CORS misconfiguration exposes OTP endpoint | Medium | High | Set `CORS_ALLOWED_ORIGINS` secret before deploying Edge functions |
| Admin bypasses RLS via service-role key leaking | Low | Critical | Keep service role key only in Edge functions / server |
| OTP KV table missing causes auth failures | High | High | Add migration before deploying Edge function |
| No rate limiting allows OTP spam/abuse | Medium | Medium | Add Supabase Edge function rate limiting middleware |
| Large bundle size causes poor FCP on mobile | Medium | Medium | Implement lazy routing + code splitting |

---

## 10. Audit Conclusion

**EarnTask Pro / TasksCare is a well-architected visual prototype with a solid foundation** for a production task-earning platform. The UI is broad and consistent, the Supabase schema is well-designed with RLS, and the auth plumbing for real password sign-in is in place.

**However, the application is not yet production-ready** because the vast majority of user-facing actions remain mock- or toast-simulated with no backend persistence. The critical gap is the missing data integration layer across 29+ page files.

**Estimated work to reach MVP launch-ready state:** 4–6 weeks of focused backend integration work, following the phased roadmap in `docs/PROJECT_AUDIT_2026.md`.

---

*Audit performed: 2026-04-27 | Auditor: GitHub Copilot AI Agent*
