#!/usr/bin/env bash
# Link this repo to the remote Supabase project and apply pending migrations.
#
# Auth (pick one — never paste tokens into Cursor chat):
#   - export SUPABASE_ACCESS_TOKEN before running, or
#   - run this script in a real terminal (not via npm) for a hidden token prompt, or
#   - npm run supabase:login first (browser flow)
#
# Optional env:
#   SUPABASE_PROJECT_REF     (default: zrkulovinrubcegrnxwv)
#   SUPABASE_DB_PASSWORD     (Project Settings → Database; export locally only, never commit)
#   SUPABASE_LINK_SKIP_POOLER  set to 1 or true if link/db push fails with SQLSTATE 28P01 via pooler
#
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
REF="${SUPABASE_PROJECT_REF:-zrkulovinrubcegrnxwv}"

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]] && [[ -t 0 ]]; then
  echo "Paste your Supabase access token if needed (hidden). Leave empty if already logged in."
  echo -n "Token: "
  read -rs token_input
  echo ""
  if [[ -n "$token_input" ]]; then
    SUPABASE_ACCESS_TOKEN="$token_input"
    export SUPABASE_ACCESS_TOKEN
  fi
fi

if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  npx supabase@latest login --token "$SUPABASE_ACCESS_TOKEN"
fi

link_args=(--project-ref "$REF" --yes)
if [[ -n "${SUPABASE_DB_PASSWORD:-}" ]]; then
  link_args+=(-p "$SUPABASE_DB_PASSWORD")
fi
if [[ "${SUPABASE_LINK_SKIP_POOLER:-}" == "1" || "${SUPABASE_LINK_SKIP_POOLER:-}" == "true" ]]; then
  link_args+=(--skip-pooler)
fi
npx supabase@latest link "${link_args[@]}"
npx supabase@latest db push --yes
echo "Linked and pushed migrations to project ref: $REF"
