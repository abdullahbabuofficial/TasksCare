#!/usr/bin/env bash
# Push main to GitLab. Requires a Personal Access Token with write_repository.
# Create: https://gitlab.com/-/user_settings/personal_access_tokens
#
#   export GITLAB_TOKEN=glpat-xxxxxxxx
#   ./scripts/push-gitlab.sh
#
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${GITLAB_TOKEN:-}" ]]; then
  echo "error: set GITLAB_TOKEN (GitLab PAT with write_repository scope)" >&2
  exit 1
fi

REMOTE="https://oauth2:${GITLAB_TOKEN}@gitlab.com/franklinclinton.writer/taskscare.git"
exec git push -u "$REMOTE" main
