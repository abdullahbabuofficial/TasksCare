# EarnTask Pro — project audit and completion roadmap (2026)

This document is the project-level source of truth for what is done in code versus what still remains before launch.

## Status clarification

| Layer | State |
|-------|--------|
| **UI screens and demo flows** | **Largely complete** — broad screen coverage exists in `src/app/`. |
| **Runnable Vite app** | **Complete** — the app shell, entrypoint, and buildable frontend structure are present. |
| **Real persisted frontend behavior** | **Partially scaffolded** — the frontend only has limited remote reads today and still relies heavily on mock/local state. |
| **Supabase schema + RLS foundation** | **Present** — the main migration creates `profiles`, `tasks`, `task_submissions`, `transactions`, `referrals`, and `notifications` with baseline RLS. |
| **Email OTP service** | **Partially integrated** — the Edge OTP endpoints exist and frontend OTP pages call them, but the full auth/session flow is still incomplete. |

## Important corrections

- “UI complete” is not the same as “production-ready frontend”.
- The current frontend still has no real route-based navigation, no durable KYC/storage uploads, and no broad CRUD integration.
- `docs/FRONTEND_UI_AUDIT_2026-04-27.md` is the source of truth for frontend completeness.

## Current backend/frontend split

What already exists:

- initial Supabase migration for core tables
- baseline RLS policies for owned/visible records
- frontend helpers for profile and task reads
- OTP Edge function source in `supabase/functions/server/`
- real frontend password sign-in, onboarding account creation, session restore, and logout wiring

What is still missing or incomplete:

- frontend CRUD for submissions, wallet flows, referrals, notifications, deposits, withdrawals, and admin operations
- deeper KYC field/storage persistence beyond basic metadata/profile updates
- storage-backed uploads for KYC, proofs, and avatars
- cleanup of demo/debug frontend shell features

## Risks and hygiene

- **Mock data fallback**: Much of the app still falls back to `src/app/lib/mockData.ts`.
- **Frontend config**: `src/lib/supabase/config.ts` still contains hardcoded fallback project information intended for dev/demo convenience.
- **OTP KV dependency**: The Edge function expects `kv_store_83992acc`, but that table creation is documented in function source and is not part of the main migration file currently audited.
- **CORS**: Production should use explicit `CORS_ALLOWED_ORIGINS`, not a permissive fallback.
- **RLS scope**: The schema foundation exists, but real production confidence still depends on wiring actual flows through those policies and testing them.

## Phased roadmap

1. **Frontend shell hardening**
   - replace `activeTab` navigation with a real router
   - remove demo-only shell features from the shipped app

2. **Auth completion**
   - decide whether OTP should remain custom or be aligned with Supabase native confirmation/recovery
   - decide whether password recovery should remain custom or be aligned with Supabase native confirmation/recovery
   - ensure KYC/onboarding metadata is stored in durable product tables or storage

3. **Core data integration**
   - replace mock-backed task, submission, wallet, referral, and notification flows
   - implement agent and admin CRUD paths

4. **Storage and media**
   - persist KYC, proof, avatar, and payment uploads

5. **QA and production prep**
   - end-to-end verification on real data
   - monitoring, logging, and runbooks
   - performance, security, and launch checks

## Definition of done

- **Demo-complete**
  - screens render
  - local flows are navigable
  - buildable frontend exists

- **MVP launch-ready**
  - real registration + auth/session flow
  - core task lifecycle persisted
  - deposits, withdrawals, submissions, and notifications persisted
  - storage uploads working

- **Production-ready**
  - all of the above plus observability, auditability, operational runbooks, and full launch QA

## References

- Frontend audit: `docs/FRONTEND_UI_AUDIT_2026-04-27.md`
- Historical UI issue track: `AUDIT_COMPLETE_SUMMARY.md`
- Status snapshot: `FINAL_STATUS_REPORT.md`
- In-app backend checklist screen: `src/app/components/SupabaseTODODashboard.tsx`
