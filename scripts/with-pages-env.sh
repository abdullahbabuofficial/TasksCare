#!/usr/bin/env bash
# Run a command with repo .env / .env.local exported (e.g. vite build).
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/pages-load-env.sh"
exec "$@"
