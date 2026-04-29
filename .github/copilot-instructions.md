# Copilot Agent Instructions for TasksCare

TasksCare deploys from GitHub Actions to Cloudflare Pages. Do not add Vercel deployment workflows.

## Required Workflow

When changing the app:

1. Edit source, migrations, docs, or scripts as needed.
2. Run the local validation commands when possible:
   - `npm run lint`
   - `npm run typecheck`
   - `npm run test`
   - `npm run build`
   - `npm run test:e2e`
3. Commit and push to `main`, or open a PR into `main`.

GitHub Actions handles deployment:

- Push to `main` deploys both Cloudflare Pages projects:
  - public: `taskscare-frontend`
  - admin: `taskscare-admin`
- PRs from this repository create preview deployments on branch `pr-<number>`.
- Manual deploys use the `Build and Deploy to Cloudflare Pages` workflow.
- Supabase Edge Function deploy runs on `main` when `SUPABASE_ACCESS_TOKEN` is configured.

## Required GitHub Secrets

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_PUBLIC_SITE_URL`
- `CLOUDFLARE_API_TOKEN` or `CF`
- `SUPABASE_ACCESS_TOKEN` for Edge deploys

Recommended GitHub variables:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_PAGES_PROJECT_PUBLIC=taskscare-frontend`
- `CLOUDFLARE_PAGES_PROJECT_ADMIN=taskscare-admin`
- `SUPABASE_PROJECT_REF=zrkulovinrubcegrnxwv`

## Guardrails

- Never commit `.env`, API tokens, service-role keys, Resend keys, or Cloudflare tokens.
- Keep secret rotation server-side only through the Super Admin Settings console.
- Do not expose raw Edge secrets in browser code.
- Keep Users and Agents as the same account family: Agent is an upgraded User capability state.
- Keep admin clean routes such as `/users`, `/tasks`, `/agents`, `/settings`, and `/broadcast`.
