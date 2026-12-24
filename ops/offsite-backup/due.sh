#!/usr/bin/env bash
# Is a backup due? Prints due=true unless one from the last 20 hours is still
# stored and its whole run, with every check, succeeded. Looks at files as well
# as runs, because a run that skips the backup also counts as a success.
set -euo pipefail
repo="repos/${GITHUB_REPOSITORY:?}"
retry="$(dirname "$0")/retry.sh"
due=true
if [[ "${ONLY_IF_DUE:?}" == true ]]; then
  # Assigned first, so an error from GitHub fails the run instead of being missed.
  runs="$("$retry" gh api --paginate "$repo/actions/artifacts?per_page=100" -q '.artifacts[]
    | select((.expired | not) and .size_in_bytes > 0
        and .name == "backup-\(.workflow_run.id)"
        and (.created_at | fromdate) > now - 20 * 3600)
    | .workflow_run.id')"
  for run in $runs; do
    good="$("$retry" gh api "$repo/actions/runs/$run" -q '.conclusion == "success" and .head_branch == "main" and (.path | startswith(".github/workflows/backup.yml"))')"
    if [[ "$good" == true ]]; then due=false; fi
  done
fi
echo "due=$due"
