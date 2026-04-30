# TasksCare — Full Project Audit Report

> **Generated:** 2026-04-30  
> **Method:** 4 parallel AI agents (design audit · admin audit · missing-features audit · auth/components audit)  
> **Build status at audit time:** ✅ Build passing · ✅ Typecheck passing · ✅ 4 unit tests passing

---

## 1 · Critical Bugs Fixed in This Session

| # | File | Bug | Fix applied |
|---|------|-----|-------------|
| B1 | `TransactionItem.tsx` | `refund` type showed as negative/deduction (−) — should be positive income | Added `refund` to `isPositive` condition |
| B2 | `OTPVerification.tsx` | `phone ${phone}` produces `"phone undefined"` when only email is used | Used `targetLabel` variable which safely falls back |
| B3 | `AdminDeposits.tsx` | Raw Tailwind colors `text-pink-500`, `text-orange-500`, `text-blue-500` | Replaced with design tokens |
| B4 | `AdminUsers.tsx` | Table `<tbody>` showed blank when filter yields zero results | Added empty-state row inside `<tbody>` |
| B5 | `AdminAgents.tsx` | Table `<tbody>` + mobile cards showed blank when filter yields zero results | Added empty-state rows |

---

## 2 · Design Issues (User / Agent Pages)

| # | Severity | File | Line(s) | Category | Issue |
|---|----------|------|---------|----------|-------|
| D1 | Medium | `UserTasks.tsx` | 76–77 | Loading state | Shows plain "Loading…" text instead of skeleton shimmer |
| D2 | Medium | `UserEarnings.tsx` | 160–161 | Empty state | Uses raw `<p>` text instead of `EmptyState` component |
| D3 | Low | `UserWallet.tsx` | 56 | Tabs | `defaultValue` (uncontrolled) — should use `value` + `onValueChange` |
| D4 | Low | `UserNotifications.tsx` | 107–111 | Truncation | Notification title has no clamp — wraps unpredictably on mobile |
| D5 | Low | `UserActivity.tsx` | 154–177 | Responsive | 4-col stat grid missing `md:grid-cols-2` breakpoint; jumps 2→4 |
| D6 | Low | `UserBlog.tsx` | 76–90 | Loading state | Shows "Loading…" text; no skeleton while fetching posts |
| D7 | Low | `AgentHome.tsx` | 90–120 | Responsive | Stats grid missing `md:grid-cols-2`; jumps single→4-col |
| D8 | Low | `AgentTaskList.tsx` | 109–152 | Mobile overflow | Card flex items missing `min-w-0`, long titles overflow |
| D9 | Low | `AgentDeposit.tsx` | 82 | Form UX | Min-amount helper text inside label instead of below input |
| D10 | Low | `AgentReports.tsx` | 98–101 | Responsive | Stats grid `sm:grid-cols-2 lg:grid-cols-4` missing `md:` step |
| D11 | Low | `AgentReviews.tsx` | 32 | Loading state | Submissions fetch has no loading skeleton — page appears blank |
| D12 | Low | `CreateTask.tsx` | 373–387 | Design token | Budget preview card uses hardcoded `border-primary/20 bg-primary/5` |
| D13 | Low | `UserReferral.tsx` | 272–284 | Empty state | Inline empty-state card instead of `EmptyState` component |
| D14 | Low | `UserLeaderboard.tsx` | 169–221 | Spacing | List items use `space-y-2` vs `space-y-3` in other sections |
| D15 | Low | `UserWithdraw.tsx` | 281–286 | Visual hierarchy | Info box lacks icon bullets / distinct border styling |

---

## 3 · Design Issues (Admin Pages)

| # | Severity | File | Line(s) | Category | Issue |
|---|----------|------|---------|----------|-------|
| D16 | High | `AdminDeposits.tsx` | 54–56 | Design token | Raw colors `text-pink-500`, `text-orange-500`, `text-blue-500` ← **Fixed (B3)** |
| D17 | High | `AdminUsers.tsx` | 346 | Empty state | Table `<tbody>` blank when filter returns 0 users ← **Fixed (B4)** |
| D18 | High | `AdminAgents.tsx` | 258, 323 | Empty state | Table `<tbody>` + mobile cards blank when filter returns 0 ← **Fixed (B5)** |
| D19 | Medium | `AdminKYCReview.tsx` | ~103 | Loading state | No skeleton while fetching KYC applications |
| D20 | Medium | `AdminFraud.tsx` | 45–49 | Loading state | No skeleton while fetching flagged submissions |
| D21 | Medium | `AdminSettings.tsx` | ~88 | Loading state | No skeleton while loading platform settings |
| D22 | Medium | `AdminReferrals.tsx` | 172–190 | Empty state | Top Referrers section shows nothing when referrers list is empty |
| D23 | Low | `AdminDeposits.tsx` | ~180 | Stat formatting | Amount values may show unformatted decimals |
| D24 | Low | `AdminUsers.tsx` | 244 | Stat formatting | `avgEarnings.toFixed(1)` uses 1 decimal — inconsistent with 2-decimal currency convention |
| D25 | Low | `AdminBlogPosts.tsx` | 238 | Truncation | Blog post title has no `line-clamp` or `truncate` — overflows card |
| D26 | Low | `AdminWalletAdjust.tsx` | 264–285 | Consistency | RadioGroup items styled like cards but not actual `Card` components |
| D27 | Low | `AdminMore.tsx` | 128–172 | Consistency | Urgent Actions nested buttons: some have borders, some don't |
| D28 | Low | `AdminCurrency.tsx` | 116 | Hardcoded | "24h Change" shows hardcoded "+0.50" — not dynamic |
| D29 | Low | `AdminRoleAccess.tsx` | 156 | Responsive | Table `min-w-[920px]` on mobile — no scroll indicator |
| D30 | Low | `AdminAgents.tsx` | 244 | Responsive | Table `min-w-[900px]` — same issue |

---

## 4 · Missing Pages

| # | Priority | Role | Missing Page | Impact |
|---|----------|------|--------------|--------|
| MP1 | High | User | **Submission Confirmation / Receipt** — after submitting task proof, user gets a toast but no dedicated receipt with submission ID and status | Users can't verify submission was accepted |
| MP2 | High | All | **Pagination on all admin list pages** — AdminUsers, AdminAgents, AdminTasks, AdminTransactions show all rows with no page limit | Will crash / lag with real data at scale |
| MP3 | Medium | User | **Withdrawal Success Confirmation** — after withdrawal request, user only sees toast; no receipt page with TX ID and expected timeline | No confirmation of withdrawal |
| MP4 | Medium | Agent | **Agent Public Profile** — no discoverable profile for users to evaluate agent quality / approval rate before accepting tasks | Trust/marketplace transparency gap |
| MP5 | Medium | User | **Task Submission History Tab** — users can submit but have no dedicated view of their pending/approved/rejected submissions | Users can't track submission status |
| MP6 | Medium | Admin | **Transaction Detail Drill-down** — `AdminTransactions` shows list but no detail/notes view for individual transactions | Admin can't deeply review transactions |
| MP7 | Medium | Admin | **KYC Document Lightbox** — `AdminKYCReview` shows thumbnail images but no full-screen zoom viewer | Hard to review small ID document images |
| MP8 | Low | All | **Branded 404 Page** — app shows generic text for unknown routes | Minimal UX for bad URLs |
| MP9 | Low | Agent | **Full Notification Inbox for Agents** — `AgentHome` shows pending reviews but no dedicated notifications tab | Agents miss deposit/KYC/system alerts |
| MP10 | Low | User | **Onboarding Welcome / Completion Page** — after KYC → immediately enters app; no "Welcome!" handoff | First-time users have no orientation |
| MP11 | Low | Admin | **Wallet Adjustment Audit Trail** — `AdminWalletAdjust` allows changes but no historical log | Can't trace who changed what |

---

## 5 · Missing / Incomplete Features

| # | Priority | Role | Feature | File(s) | Gap |
|---|----------|------|---------|---------|-----|
| F1 | High | Auth | **OTP Resend button visible** | `OTPVerification.tsx` | Resend function exists in code but may not be visible in UI — verify UI shows the button |
| F2 | High | Auth | **Login rate-limit feedback** | `Login.tsx` | Too-many-attempts shows no countdown or "try in N minutes" message |
| F3 | Medium | Admin | **Date range filtering** | `AdminReports.tsx` | `dateRange` state exists but filter logic incomplete — selecting a range does nothing |
| F4 | Medium | Admin | **CSV export** | `AdminSubmissions`, `AdminAgents`, `AdminFraud` | Export missing from several admin tables (exists in AdminUsers, AdminTransactions) |
| F5 | Medium | Admin | **Bulk user actions** | `AdminUsers.tsx` | `selectedIds` state and checkboxes exist, but bulk-ban / bulk-export only partially wired |
| F6 | Medium | All | **Announcement targeting by role** | `AnnouncementBanner.tsx` | All announcements shown to all users; no agent/admin-only targeting |
| F7 | Medium | User | **Submission status in Activity** | `UserActivity.tsx` | Activity feed exists but task submission status changes not reflected |
| F8 | Low | Agent | **Agent earnings vs fees breakdown** | `AgentWallet.tsx` | Shows transactions but no commission / ROI breakdown by task type |
| F9 | Low | Auth | **Session expiry / auto-logout** | `AppContext.tsx` | No inactivity timeout; long sessions are a security gap |
| F10 | Low | Auth | **2FA for admin accounts** | Auth flow | No two-factor authentication for admin login |
| F11 | Low | User | **Email change from profile** | `UserProfile.tsx` | Profile edit allows name, phone, avatar but not email address |
| F12 | Low | Agent | **Task performance by type analytics** | `AgentReports.tsx` | Aggregated metrics only; no per-task-type breakdown |

---

## 6 · Auth Pages Issues

| # | Severity | File | Line(s) | Category | Issue |
|---|----------|------|---------|----------|-------|
| A1 | Medium | `OTPVerification.tsx` | 143 | Bug | `phone ${phone}` when phone is undefined → "phone undefined" ← **Fixed (B2)** |
| A2 | Medium | `Register.tsx` | 127–136 | UX | Toast fires before `onRegister()` callback; form clears instantly — technically intentional (local-only draft) but could be confusing |
| A3 | Medium | `OTPVerification.tsx` | ~149 | Missing feature | No UI to change email/phone if user entered wrong address on register |
| A4 | Medium | `Login.tsx` | 92–96 | State | Account suspension check returns early without showing reason to user |
| A5 | Low | `Login.tsx` | 151, 173 | Accessibility | Email and password inputs missing `aria-label` |
| A6 | Low | `Register.tsx` | 163–317 | Accessibility | Form inputs missing `aria-label` |
| A7 | Low | `KYCForm.tsx` | 68–70 | Validation | Phone format not validated (no regex check) |
| A8 | Low | `KYCForm.tsx` | 163–180 | Accessibility | Select inputs missing `aria-label` |
| A9 | Low | `RoleSelection.tsx` | 57, 105 | Consistency | User card button = default; Agent card button = outline → inconsistent visual weight |
| A10 | Low | `ForgotPassword.tsx` | 21–29 | UX | Email validation on blur only, not onChange |

---

## 7 · Shared Component Issues

| # | Severity | File | Line(s) | Category | Issue |
|---|----------|------|---------|----------|-------|
| C1 | High | `TransactionItem.tsx` | 74 | Logic bug | `refund` showed as negative (−); should be positive (+) ← **Fixed (B1)** |
| C2 | Medium | `LoadingSkeletons.tsx` | 4–79 | Coverage | Only 5 skeleton types defined; missing: Leaderboard row, Notification item, Blog card, User profile, Announcement |
| C3 | Medium | `TopBar.tsx` | 61 | Non-functional | Search button calls `onSearchClick` but no search UI is rendered inside the component |
| C4 | Medium | `FilterDrawer.tsx` | 53–60 | Role-awareness | Statuses shown include `"in_progress"` which is user-centric; not appropriate for agent filter context |
| C5 | Low | `UploadProof.tsx` | 88 | Copy | Hard-coded "Upload Screenshot" text used for KYC documents (ID, selfie) — should accept a `title` prop |
| C6 | Low | `AnnouncementBanner.tsx` | 12–16 | Feature | No role-based filtering — announcements tagged for agents still show to users |
| C7 | Low | `navSections.ts` | 107 | Nav | User `"profile"` in desktop nav but not in `BottomNav.userNavItems` — desktop and mobile diverge |
| C8 | Low | `navSections.ts` | 86–91 | UX | Agent nav has both "Deposit" and "Wallet" as separate items — purpose unclear |
| C9 | Low | `EmptyState.tsx` | 20–32 | Consistency | Generic component exists but used inconsistently across pages — some pages use raw `<p>` text |
| C10 | Low | `UploadProof.tsx` | 61 | Responsive | Preview image uses fixed `h-64` — takes large viewport on mobile |

---

## 8 · Blog System — Status: ✅ Properly Connected

All three blog surfaces are correctly wired:
- `AdminBlogPosts.tsx` → creates/publishes posts via `createBlogPostRemote()`
- `UserBlog.tsx` → reads published posts via `fetchPublishedBlogPostsRemote()`
- `PublicBlog.tsx` → reads same published posts (no auth required)

No fix needed.

---

## 9 · Priority Matrix

| Priority | Count | Items |
|----------|-------|-------|
| 🔴 High (fix before launch) | 7 | B1–B5, MP2 (pagination), F2 (login rate limit) |
| 🟠 Medium (fix soon) | 16 | D1–D2, D16–D22, MP1, MP3–MP7, F1, F3–F6, A1–A4, C2–C4 |
| 🟡 Low (polish) | 30+ | D3–D15, D23–D30, MP8–MP11, F7–F12, A5–A10, C5–C10 |

---

## 10 · Recommended Next Sprint

1. **Pagination** — Add virtual/paginated rendering to AdminUsers, AdminAgents, AdminTasks, AdminTransactions (MP2)
2. **Submission receipt/tracking** — Add submission ID + status to `UserActivity` and show modal after submit in `TaskDetails` (MP1, MP5)
3. **Agent Public Profile** — Create read-only profile card accessible from task listings (MP4)
4. **Loading skeletons** — Extend `LoadingSkeletons.tsx` and apply to UserBlog, AgentReviews, AdminKYCReview, AdminFraud, AdminSettings (D6, D11, D19–D21, C2)
5. **EmptyState consistency** — Replace all raw `<p className="text-muted-foreground">` empty states with `<EmptyState>` component (D1–D2, D22, C9)
6. **Announcement role targeting** — Add `targetRoles?: UserRole[]` field to announcement model and filter in `AnnouncementBanner` (C6, F6)
7. **OTP phone fallback + accessibility** — Fix OTP undefined bug (done), add `aria-label` to all auth inputs (A5–A8)

---

*End of report. Total issues: 67 across 7 categories.*
