#!/usr/bin/env bash
# Build both SPA outputs and deploy to two Cloudflare Pages projects.
# Requires: projects created (npm run cf:pages:bootstrap) and wrangler auth.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
  export CLOUDFLARE_ACCOUNT_ID
fi

PUB="${CLOUDFLARE_PAGES_PROJECT_PUBLIC:-taskscare-web}"
ADM="${CLOUDFLARE_PAGES_PROJECT_ADMIN:-taskscare-admin}"

echo "Building Public (users + agents)..."
npm run build:public

echo "Deploying to Pages project: $PUB"
npx wrangler@latest pages deploy "Build Frontend/Public" --project-name "$PUB" --commit-dirty=true

echo "Building Admin..."
npm run build:admin

echo "Deploying to Pages project: $ADM"
npx wrangler@latest pages deploy "Build Frontend/Admin" --project-name "$ADM" --commit-dirty=true

echo ""
echo "Deployments uploaded. Preview: https://${PUB}.pages.dev and https://${ADM}.pages.dev"
echo "Production: attach taskscare.com → ${PUB}, admin.taskscare.com → ${ADM} (Cloudflare dashboard)."
echo "Set VITE_PUBLIC_SITE_URL per project (https://taskscare.com vs https://admin.taskscare.com). See README."
