# TasksCare Launch Status - 2026-04-29

This file records the final production-readiness pass after the stale audit, TODO, and generated artifact cleanup.

## Status

No current code, schema, deployment, CORS, or route blocker is known from this pass.

Operator/provider-only items:

- A human with inbox access should complete one public registration pass by entering the delivered OTP code.
- Push/SMS broadcast should stay disabled until provider credentials, subscriptions, templates, compliance behavior, and delivery logs exist.

## Live Surfaces

| Surface | URL or project |
|---|---|
| Public domain | `https://taskscare.com` |
| Public alias | `https://www.taskscare.com` |
| Alternate public domain | `https://tasks.care` |
| Admin domain | `https://admin.taskscare.com` |
| Public Cloudflare Pages project | `taskscare-frontend` |
| Admin Cloudflare Pages project | `taskscare-admin` |
| Latest public preview | `https://07fbe87f.taskscare-frontend.pages.dev` |
| Latest admin preview | `https://f3ebb852.taskscare-admin.pages.dev` |

## Completed

- Cloudflare Pages public deploy target corrected to `taskscare-frontend`.
- Cloudflare Pages admin deploy target confirmed as `taskscare-admin`.
- Supabase Edge CORS allowlist updated for production, preview, and local dev origins.
- Public auth rapid-click route race fixed.
- Auth page brightness/split background fixed through the shared auth shell.
- Admin clean URLs implemented and verified.
- Legacy admin `/app/admin/task` canonicalizes to `/tasks`.
- Admin sidebar, mobile sidebar, bottom navigation, top actions, back actions, and invalid-route recovery now share route-aware navigation.
- Admin users detail exposes KYC, document/selfie URL, rejection reason, phone, address, referral code, and referrer metadata.
- User/Agent capability model applied.
- Agent is treated as upgraded User capability state while preserving `role='agent'` routing.
- User restrictions added for suspended login, withdrawals disabled, tasks disabled, and internal restriction notes.
- Super Admin email seeded in `platform_settings.superAdminEmail`.
- Super Admin, protected role templates, wallet, KYC, and access-control guardrails applied at the database layer.
- KYC review excludes admin and Super Admin profiles.
- Public Agent signup now creates a normal user plus `agent_upgrade_requests` instead of granting Agent role immediately.
- Admin deposit approval now credits the transaction owner id.
- Wallet adjustment RPC QA verified with paired credit/debit restore and over-debit failure.
- Agent upgrade approve and decline flows verified with disposable request data.
- Platform settings protected-write behavior verified.
- Admin exports now use escaped CSV output and write `admin_export` audit rows.
- Public OTP initial send and resend verified.
- OTP verification now records a short-lived verified marker.
- Confirmed registration endpoint creates an email-confirmed Supabase Auth account after OTP verification.
- Direct `/verify` visits no longer send to fallback addresses.
- Super Admin-only admin-create-user endpoint added for operator-created/disposable QA accounts.
- Protected `/admin/broadcast` Edge endpoint added.
- In-app and email broadcast delivery are live and audit-logged.
- Push/SMS broadcast selections are provider-gated and returned as skipped.
- Super Admin Settings now includes server info, DB health, critical secret status, and write-only third-party credential rotation. Live rotation requires `MANAGEMENT_API_TOKEN` in Edge secrets.
- Disposable QA accounts used in testing were suspended and restricted afterward.
- Stale audit reports, old TODO/overview files, placeholder guidelines, duplicate migration README, historical summary docs, and generated screenshot artifacts were removed.
- `README.md` and `INSTRUCTIONS.md` are now the canonical project docs.

## Validation

Passed:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npx supabase@latest db lint --linked
```

Live custom-domain smoke passed with no console errors:

- `https://taskscare.com/sign-in`
- `https://taskscare.com/sign-up`
- `https://taskscare.com/verify`
- `https://admin.taskscare.com/sign-in`
- `https://admin.taskscare.com/broadcast`

Broadcast QA result:

```json
{
  "recipientCount": 1,
  "inAppSent": 1,
  "emailDelivered": 1,
  "emailFailed": 0,
  "skippedChannels": ["push", "sms"],
  "auditLogged": true
}
```

Disposable guarded-flow QA result:

```json
{
  "nonAdminSettingsBlocked": true,
  "normalAdminProtectedSettingsBlocked": true,
  "normalAdminSuperProfileBlocked": true,
  "normalAdminWalletBlocked": true,
  "agentApproveFlow": true,
  "agentDeclineFlow": true
}
```
