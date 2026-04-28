#!/usr/bin/env bash
# Sanity checks before Pages deploy. Fails fast on missing auth or broken builds.
# Loads .env / .env.local like cloudflare-pages-deploy.sh so builds match deploy.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
source "$(dirname "$0")/pages-load-env.sh"

echo "==> wrangler whoami (must show your Cloudflare account)"
npx wrangler@latest whoami

echo "==> Typecheck"
npm run typecheck

echo "==> Build Public"
npm run build:public
test -f "Build Frontend/Public/index.html"

echo "==> Build Admin"
npm run build:admin
test -f "Build Frontend/Admin/index.html"

echo "==> SPA fallback present"
test -f "Build Frontend/Public/_redirects" || { echo "Missing _redirects in output"; exit 1; }

echo "OK — run: npm run cf:pages:deploy"
