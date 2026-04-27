# Frontend UI Audit - 2026-04-27 (Revalidated)

This is the current frontend audit after a second deep reread of the UI code. It is the authoritative document for frontend functional readiness and should be preferred over older markdown claims that say the frontend is fully production-ready.

## Scope

- Audited all `48` page files in `src/app/pages`
- Re-read the frontend shell in `src/app/App.tsx`
- Re-read global app state in `src/app/contexts/AppContext.tsx`
- Re-read major shared frontend components in `src/app/components`
- Re-read the current remote data layer in `src/lib/api/*`
- Cross-checked findings against `docs/history/AUDIT_COMPLETE_SUMMARY.md`, `docs/history/FINAL_STATUS_REPORT.md`, and `docs/PROJECT_AUDIT_2026.md`

## Evidence snapshot

These counts come from the current source and are meant to summarize how much of the frontend is still mock- or local-state-driven:

- `48` total page files
- `29` page files still import mock data
- `40` page files still contain toast-driven flows, many of which remain local-only or mock-backed
- `2` page files still simulate async work with `new Promise(...)`
- `5` page files still use `FileReader` preview uploads instead of persisted storage uploads
- `2` page files call real network OTP endpoints
- `2` page files are purely visual without obvious mock/simulated/local-action markers: `Splash.tsx` and `RoleSelection.tsx`

This does not mean every page without a mock import is production-complete. It means the remaining incomplete work is concentrated in app shell state, local actions, and missing backend integration.

## Executive summary

The frontend is strong as a visual demo and broad as a screen set, but it is not functionally production-ready.

What is genuinely in good shape:

- the screen coverage is broad
- the component library is solid
- the UI feels consistent across user, agent, and admin areas
- there is a real Supabase starting point for profile/task reads and OTP delivery
- password sign-in, registration completion, session restore, and logout are now real frontend behaviors

What is still missing for a production frontend:

- real route-based navigation and deep links
- deeper KYC/storage persistence and tighter auth-provider alignment
- persistent backend-backed CRUD across most workflows
- persisted file uploads
- removal of demo/debug features from the live shell

## Shared shell and frontend-core gaps

- `src/app/App.tsx`
  - Uses `activeTab` switching instead of a real router
  - `Skip to Demo`, `RoleSwitcher`, and `AuditTracker` are now gated behind the demo-tools flag instead of being always exposed
  - `SupabaseTODODashboard` still exists in the live codebase as an internal planning screen
  - Real logout/session cleanup now exists, but the shell is still not route-based

- `src/app/contexts/AppContext.tsx`
  - Falls back to `currentUser`, `currentAgent`, and `currentAdmin` from mock data
  - Notification state lives only in React state
  - Selected onboarding role is now applied and persisted during onboarding completion
  - Optional remote profile loading plus real session restore now exist
  - The auth flow is still incomplete because dedicated KYC/storage persistence and broader backend integration are unfinished

- `src/app/components/AnnouncementBanner.tsx`
  - Reads `mockAnnouncements`
  - Dismissals are local-only

- `src/app/components/NotificationDropdown.tsx`
  - Sync is improved because it shares state with the notifications page
  - But the notification source is still local-only and not persisted

- `src/app/components/UploadProof.tsx`
  - Validates and previews files only
  - Does not upload to storage or return a persisted asset URL

- `src/app/components/AuditTracker.tsx`
  - Internal audit/debug tool still present in the app shell
  - Uses localStorage and exposes internal issue state in the frontend

- `src/app/components/SupabaseTODODashboard.tsx`
  - Internal planning screen, not a production user-facing feature
  - Its checklist is also stale relative to the current migration state

- `src/lib/api/remoteData.ts`
  - Only provides profile and task reads
  - Wallet data is still a placeholder derived from profile fields
  - There is no frontend CRUD layer yet for submissions, deposits, withdrawals, referrals, notifications, or admin tools

- `src/lib/api/mappers.ts`
  - Maps Supabase rows into frontend types that still come from the mock-data model

- `src/lib/supabase/config.ts`
  - Uses hardcoded fallback project information and anon key defaults
  - Fine for demo/dev, but it should not be treated as completed production configuration work

## Auth pages

- `src/app/pages/auth/Login.tsx`
  - Now uses real `supabase.auth.signInWithPassword(...)`
  - Session restore/logout paths are now connected
  - Auth remains only partially complete because full KYC/storage persistence and backend integration are still unfinished

- `src/app/pages/auth/Register.tsx`
  - Registration now captures a real onboarding draft instead of simulating account creation
  - The actual Supabase account is created after OTP + role/KYC completion

- `src/app/pages/auth/OTPVerification.tsx`
  - Calls real OTP endpoints
  - Verifies the code before account creation continues
  - OTP is still custom and separate from Supabase native email-confirmation mechanics

- `src/app/pages/auth/ForgotPassword.tsx`
  - Can request, resend, verify, and complete password resets in the UI
  - Uses the custom OTP service rather than Supabase native recovery links

- `src/app/pages/auth/KYCForm.tsx`
  - Final step now creates the Supabase account and persists role/basic onboarding metadata
  - Uploaded documents are still only converted to preview data and are not stored anywhere durable

- `src/app/pages/auth/Splash.tsx`
  - Visually complete as a splash screen
  - Still part of a demo-first auth shell

- `src/app/pages/auth/RoleSelection.tsx`
  - Visually complete as a role picker
  - Selected role is now persisted through the real onboarding/profile path

## User pages

- `src/app/pages/user/UserHome.tsx`
  - Uses `mockTasks` and `mockTransactions`

- `src/app/pages/user/UserTasks.tsx`
  - Best-integrated user page so far
  - Can optionally read remote tasks
  - Still defaults to mock tasks
  - Does not own real task claim/start state

- `src/app/pages/user/TaskDetails.tsx`
  - Reads task details from `mockTasks`
  - Start-task and proof submission flows are local-only
  - Proof upload is preview-only

- `src/app/pages/user/UserEarnings.tsx`
  - Uses `mockTransactions`

- `src/app/pages/user/UserWallet.tsx`
  - Uses `mockTransactions`
  - Export is client-side only

- `src/app/pages/user/UserWithdraw.tsx`
  - Uses mock wallet values
  - Submission is simulated only
  - No persisted withdrawal request

- `src/app/pages/user/UserReferral.tsx`
  - Uses `mockTransactions` and `mockReferrals`
  - Copy/share is UI-only
  - Referral analytics are not coming from a live source

- `src/app/pages/user/UserProfile.tsx`
  - Uses mock-derived stats
  - Profile edit, password change, and settings are still local-only
  - Logout now uses the central session-signout path

- `src/app/pages/user/UserNotifications.tsx`
  - Syncs with the shared dropdown/context state
  - Still not persisted to backend storage

- `src/app/pages/user/UserLeaderboard.tsx`
  - Uses `mockLeaderboard`

- `src/app/pages/user/UserHelp.tsx`
  - Contact/support action is toast-only

- `src/app/pages/user/UserActivity.tsx`
  - Uses `mockTransactions` and `mockReferrals`
  - Export is local-only

- `src/app/pages/user/AgentUpgrade.tsx`
  - Upgrade request is local-only
  - Uploaded KYC file is preview-only

## Agent pages

- `src/app/pages/agent/AgentHome.tsx`
  - Uses `mockTasks`, `mockTransactions`, and `mockSubmissions`

- `src/app/pages/agent/AgentDeposit.tsx`
  - Uses local proof preview
  - Deposit request submission is simulated/local-only

- `src/app/pages/agent/CreateTask.tsx`
  - Form UX is good
  - Real task creation is simulated with `new Promise(...)`
  - Draft save is toast-only

- `src/app/pages/agent/AgentReviews.tsx`
  - Uses local submission state and placeholder proof assets
  - Approve/reject actions are local-only

- `src/app/pages/agent/AgentTaskList.tsx`
  - Uses `mockTasks`
  - Pause/resume/delete/edit are local-only

- `src/app/pages/agent/AgentWallet.tsx`
  - Uses `mockTransactions` and `mockTasks`
  - Wallet numbers are derived from mock state
  - Export is local/mock only

- `src/app/pages/agent/AgentReports.tsx`
  - Uses mock tasks and transactions
  - Export/reporting is local-only

- `src/app/pages/agent/AgentSettings.tsx`
  - Save actions are local-only
  - Avatar upload is preview-only
  - Payment settings are not persisted

## Admin pages

Every admin page still needs backend integration work even though the UI coverage is broad.

- `src/app/pages/admin/AdminHome.tsx`
  - Uses `mockUsers`, `mockTasks`, `mockTransactions`, and `mockSubmissions`

- `src/app/pages/admin/AdminUsers.tsx`
  - Uses mock users/transactions
  - Moderation and bulk actions are local-only

- `src/app/pages/admin/AdminAgents.tsx`
  - Uses mock users/tasks/transactions
  - Approval, suspension, reporting, and export are local-only

- `src/app/pages/admin/AdminTasks.tsx`
  - Uses mock tasks/users
  - Approve/pause/reject/bulk actions are local-only

- `src/app/pages/admin/AdminSubmissions.tsx`
  - Uses local submissions and placeholder proofs
  - Review/bulk actions are local-only

- `src/app/pages/admin/AdminDeposits.tsx`
  - Uses local deposit data and placeholder proofs
  - Review/bulk actions are local-only

- `src/app/pages/admin/AdminWithdrawals.tsx`
  - Uses local withdrawal data
  - Approve/reject/complete/bulk actions are local-only

- `src/app/pages/admin/AdminTransactions.tsx`
  - Uses mock transactions/users
  - Export/reporting is local-only

- `src/app/pages/admin/AdminWalletAdjust.tsx`
  - Uses mock users/transactions
  - Adjustments are local-only

- `src/app/pages/admin/AdminKYCReview.tsx`
  - Uses local KYC application data and placeholder images
  - Approve/reject flow is local-only

- `src/app/pages/admin/AdminFraud.tsx`
  - Uses local fraud-alert state
  - Investigate/ban/resolve actions are local-only

- `src/app/pages/admin/AdminAnnouncements.tsx`
  - CRUD is local-only
  - No live announcement persistence or delivery

- `src/app/pages/admin/AdminBroadcast.tsx`
  - Uses mock audience counts
  - Send/schedule/history is local-only

- `src/app/pages/admin/AdminReports.tsx`
  - Uses mock users/tasks/transactions
  - Reporting/export is local-only

- `src/app/pages/admin/AdminReferrals.tsx`
  - Controlled inputs are improved
  - Save/reset/settings are still local-only
  - Top referrer data is still mock-backed

- `src/app/pages/admin/AdminCurrency.tsx`
  - Currency settings are local-only
  - “Fetch live rate” is simulated
  - History is hardcoded

- `src/app/pages/admin/AdminRoleAccess.tsx`
  - Permission matrix is static
  - Switches and save/reset are not backed by a real policy store

- `src/app/pages/admin/AdminSettings.tsx`
  - Settings are controlled in local state
  - Save/reset are local-only

- `src/app/pages/admin/AdminSystemLogs.tsx`
  - Entire page is mock-backed
  - Refresh/export are local-only

- `src/app/pages/admin/AdminMore.tsx`
  - Dashboard counts are mock-backed
  - Refresh/export actions are local-only

## Frontend files closest to production shape

These are the pieces that look most reusable or closest to production once the missing integrations are added:

- `src/main.tsx`
- most low-level primitives in `src/app/components/ui/*`
- `src/lib/money.ts`
- `src/lib/utils.ts`
- `src/app/pages/auth/Splash.tsx` as a visual-only page
- `src/app/pages/auth/RoleSelection.tsx` as a visual-only page
- `src/app/pages/user/UserTasks.tsx` as the most advanced partial data-integration page

## What remains before the frontend can be called production-ready

1. Replace tab-state navigation with real routing and deep-linkable pages
2. Remove `Skip to Demo`, `RoleSwitcher`, `AuditTracker`, and `SupabaseTODODashboard` from the shipped app shell
3. Replace simulated login/register flows with real session-based auth
4. Make OTP verification part of a real auth/account-creation flow
5. Persist KYC uploads and related onboarding artifacts to real storage
6. Persist KYC, proofs, avatars, and payment documents to storage
7. Replace mock-backed user, agent, and admin pages with real CRUD operations
8. Persist notifications, announcements, referrals, wallet history, deposits, withdrawals, and moderation actions
9. Finish role-based access control with backend-enforced permissions
10. Re-test the frontend after real data wiring, because many pages currently only prove local UX

## Cross-document correction

- `docs/history/AUDIT_COMPLETE_SUMMARY.md` should be read as a completed UI/demo issue track, not as proof of full frontend production readiness
- `docs/history/FINAL_STATUS_REPORT.md` should not be read as “the entire frontend is production-complete”
- `docs/PROJECT_AUDIT_2026.md` remains the broader project-level roadmap, but this file is the source of truth for current frontend completeness
