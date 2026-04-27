#!/usr/bin/env bash
# Push main to GitLab. Requires a Personal Access Token with write_repository.
# Create: https://gitlab.com/-/user_settings/personal_access_tokens
#
#   export GITLAB_TOKEN=glpat_xxxxxxxx
#   # If push returns "Access denied", set your GitLab username:
#   # export GITLAB_USER=your_username
#   ./scripts/push-gitlab.sh
#
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${GITLAB_TOKEN:-}" ]]; then
  echo "error: set GITLAB_TOKEN (GitLab PAT with write_repository scope)" >&2
  exit 1
fi

GITLAB_USER="${GITLAB_USER:-oauth2}"
REMOTE="https://${GITLAB_USER}:${GITLAB_TOKEN}@gitlab.com/franklinclinton.writer/taskscare.git"
exec git push -u "$REMOTE" main
