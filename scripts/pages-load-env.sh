#!/usr/bin/env bash
# Source from other bash scripts:  source "$(dirname "$0")/pages-load-env.sh"
# Loads .env then .env.local from the repo root (later file wins).
_PAGES_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$_PAGES_ROOT"
set -a
[[ -f .env ]] && . ./.env
[[ -f .env.local ]] && . ./.env.local
set +a
unset _PAGES_ROOT
