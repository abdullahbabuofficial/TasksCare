# AGENTS.md — AI Agent Instructions for TasksCare

This file provides context for AI coding agents working on the TasksCare / EarnTask Pro codebase.

## Project Overview

**Type:** Microtask earning platform (React SPA + Supabase backend)  
**Domain:** `https://www.taskscare.com`  
**Roles:** User, Agent, Admin  

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, TypeScript 5.8, Vite 6.3, Tailwind CSS 4, shadcn/ui (Radix) |
| Backend | Supabase (Auth, PostgreSQL + RLS, Edge Functions, Storage) |
| Testing | Vitest (unit), Playwright (E2E) |
| Linting | ESLint 9, Prettier |
| Deployment | Vercel (primary), Netlify, GitLab Pages |

## Directory Structure

```
TasksCare/
├── .github/workflows/     # CI/CD pipelines
├── docs/                  # Architecture docs, audit reports
├── e2e/                   # Playwright E2E tests
├── guidelines/            # Development guidelines (AI context)
├── scripts/               # Helper scripts (deploy, e2e-smoke)
├── src/
│   ├── app/
│   │   ├── components/    # Shared UI components
│   │   │   └── ui/        # shadcn/ui primitives
│   │   ├── contexts/      # React context (AppContext)
│   │   ├── lib/           # Mock data, app config, utils
│   │   └── pages/         # auth/, user/, agent/, admin/
│   └── lib/
│       ├── api/           # Supabase client, fetchers, auth
│       └── supabase/      # Config (URL + anon key)
├── supabase/
│   ├── functions/         # Edge functions (Deno)
│   └── migrations/        # PostgreSQL migrations
└── utils/supabase/        # Supabase info utilities
```

## Build & Run

```sh
npm ci                  # Install dependencies
npm run dev             # Dev server at http://127.0.0.1:5173
npm run build           # TypeScript check + Vite build
npm run preview         # Preview production build
```

## Testing

```sh
npm run test            # Vitest unit tests
npm run test:watch      # Vitest watch mode
npm run test:e2e        # HTTP smoke test (scripts/e2e-smoke.mjs)
npm run test:e2e:playwright  # Full Playwright E2E tests
```

## Linting & Formatting

```sh
npm run lint            # ESLint
npm run typecheck       # TypeScript type-check
npm run format          # Prettier
```

## Supabase Edge Functions

```sh
npm run edge:deploy     # Deploy Edge function via Supabase CLI
npm run edge:deploy:api # Deploy via Supabase Management API (scripts/deploy-edge-supabase-api.mjs)
npm run edge:args       # Generate MCP args (scripts/write-edge-mcp-args.mjs)
```

## CI/CD Workflows

### `.github/workflows/ci.yml`
Standard CI: lint → unit tests → typecheck → build → E2E smoke. Runs on push/PR to `main`/`master`.

### `.github/workflows/ai-deployment-pipeline.yml`
Multi-stage AI-powered pipeline with parallel AI model reviews and Vercel deployment.

**Pipeline stages:**
1. **Quality Gate** — lint, typecheck, unit tests, build
2. **AI Code Review** — GPT-4o via GitHub Models API
3. **AI Security Audit** — Meta Llama 3.1 via GitHub Models API
4. **AI Accessibility Review** — Mistral Large via GitHub Models API
5. **AI Production Readiness** — GPT-4o-mini via GitHub Models API
6. **AI Database Review** — Phi-3 via GitHub Models API
7. **Copilot CLI Suggestions** — GitHub Copilot extension
8. **Deploy Preview** — Vercel preview deployment
9. **E2E Smoke Test** — Playwright on deployed preview
10. **AI Consolidated Report** — Aggregates all AI outputs, posts to PR
11. **Deploy Production** — Vercel production (manual approval)
12. **Deploy Edge Functions** — Supabase Edge function deployment

**Workflow dispatch inputs:**
- `target_environment`: `preview` or `production`
- `skip_ai_review`: `true` to skip AI review jobs (faster builds)

### `.github/workflows/complete-project-workflow.yml`
Comprehensive 16-stage pipeline for complete project validation and deployment.

**Key features:**
- Bug scanner with automated issue creation
- Dependency vulnerability audit
- Database migration deployment
- Edge function deployment with health checks
- Production deployment with manual approval

### `.github/workflows/agent-server-migration.yml`
**NEW** — Specialized workflow for AI agents to safely migrate TasksCare to new servers.

**Migration types:**
- `full` — Complete migration (database + Edge + frontend)
- `database-only` — Schema and data migration only
- `frontend-only` — Frontend deployment only
- `edge-only` — Edge function deployment only
- `dry-run` — Validation only, no deployment

**Key features:**
- Pre-migration validation and readiness checks
- Automated backup before changes
- Database migration with verification
- Edge function deployment with secret management
- Frontend deployment to Vercel
- Comprehensive smoke tests
- Post-migration health checks
- Detailed migration reports
- Auto-rollback on failure

**Usage:**
```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=full \
  --field target_environment=staging \
  --field migration_notes="Migrating to new hosting provider"
```

See [docs/AGENT_SERVER_MIGRATION_GUIDE.md](docs/AGENT_SERVER_MIGRATION_GUIDE.md) for complete guide.

## Required Secrets

| Secret | Purpose |
|--------|---------|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase public anon key |
| `VITE_PUBLIC_SITE_URL` | Canonical site URL |
| `VERCEL_TOKEN` | Vercel deployment token |
| `VERCEL_ORG_ID` | Vercel organisation ID |
| `VERCEL_PROJECT_ID` | Vercel project ID |
| `SUPABASE_ACCESS_TOKEN` | Supabase Management API token |

`GITHUB_TOKEN` is used automatically for GitHub Models API — no extra secret needed.

## Environment Variables

Build-time env vars (prefix `VITE_`):
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anon key
- `VITE_PUBLIC_SITE_URL` — Site URL
- `VITE_USE_SUPABASE_DATA` — Set `true` for production to use real backend data

## Key Files

| File | Purpose |
|------|---------|
| `vite.config.ts` | Vite config (aliasing, Tailwind plugin) |
| `vercel.json` | Vercel SPA rewrite rules |
| `netlify.toml` | Netlify build + redirect rules |
| `playwright.config.ts` | Playwright E2E config |
| `supabase/config.toml` | Supabase project config |
| `SECURITY.md` | Security policy and vulnerability reporting |

## Code Style Guidelines

- Use TypeScript with strict mode
- React functional components with hooks
- Tailwind CSS for styling (utility-first)
- shadcn/ui components from `src/app/components/ui/`
- ESLint + Prettier for formatting

## Known Architecture Notes

- **Routing:** Uses custom `activeTab` string-based navigation in `AppContext` (not React Router)
- **Data layer:** Many pages use mock data from `src/app/lib/mockData.ts` — production should use Supabase
- **Auth:** Custom OTP flow via Supabase Edge Function + Resend email

## Documentation

Detailed docs in `/docs/`:
- `AUTH_MODEL.md` — Authentication architecture
- `BACKEND_CHECKLIST.md` — Backend integration checklist
- `EDGE_ARCHITECTURE.md` — Edge function design
- `COMPLETE_AUDIT_REPORT.md` — Full codebase audit
- `FRONTEND_UI_AUDIT_2026-04-27.md` — UI/UX audit report
- `PROJECT_AUDIT_2026.md` — Project audit and roadmap

Other key files:
- `SECURITY.md` — Security policy and vulnerability reporting
- `guidelines/Guidelines.md` — Design system and AI generation rules
