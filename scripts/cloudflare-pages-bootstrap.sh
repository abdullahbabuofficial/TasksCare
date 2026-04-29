#!/usr/bin/env bash
# One-time: create two Cloudflare Pages projects (Direct Upload / wrangler deploy).
# Requires: npx wrangler login   (or CLOUDFLARE_API_TOKEN with Pages permissions)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Multiple Cloudflare accounts: set CLOUDFLARE_ACCOUNT_ID (see `npx wrangler whoami`).
if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
  export CLOUDFLARE_ACCOUNT_ID
fi

# Defaults match the existing production Pages projects.
PUB="${CLOUDFLARE_PAGES_PROJECT_PUBLIC:-taskscare-frontend}"
ADM="${CLOUDFLARE_PAGES_PROJECT_ADMIN:-taskscare-admin}"

PROD_BRANCH="${CLOUDFLARE_PAGES_PRODUCTION_BRANCH:-main}"

echo "Creating Pages project: $PUB (if it does not exist)..."
npx wrangler@latest pages project create "$PUB" --production-branch="$PROD_BRANCH" || echo "(If it already exists, ignore the error above.)"

echo "Creating Pages project: $ADM (if it does not exist)..."
npx wrangler@latest pages project create "$ADM" --production-branch="$PROD_BRANCH" || echo "(If it already exists, ignore the error above.)"

echo "Done. Next: npm run cf:pages:deploy"
