#!/usr/bin/env bash
# Build and deploy the Consultant Desk SPA to Cloudflare Pages.
#
# Usage:
#   bash scripts/cloudflare-pages-deploy-consultant.sh
#
# Env vars (read from .env / .env.local via pages-load-env.sh):
#   VITE_SUPABASE_URL              required at build time
#   VITE_SUPABASE_ANON_KEY         required at build time
#   CLOUDFLARE_PAGES_PROJECT_CONSULTANT  optional; defaults to taskscare-consultant
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR="$ROOT/consultant-desk/frontend"

if [[ ! -d "$APP_DIR" ]]; then
  echo "Consultant frontend not found at $APP_DIR" >&2
  exit 1
fi

# Load env (Supabase URL/anon key) into the build env.
source "$ROOT/scripts/pages-load-env.sh"

PROJECT_NAME="${CLOUDFLARE_PAGES_PROJECT_CONSULTANT:-taskscare-consultant}"

echo "Installing consultant frontend deps..."
( cd "$APP_DIR" && npm install --no-audit --no-fund )

echo "Building consultant frontend..."
( cd "$APP_DIR" && npm run build )

echo "Deploying to Cloudflare Pages project: $PROJECT_NAME"
npx wrangler@latest pages deploy "$APP_DIR/dist" \
  --project-name "$PROJECT_NAME" \
  --commit-dirty=true
