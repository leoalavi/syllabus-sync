#!/usr/bin/env bash
# Let Syllabus Sync's 10-minute job start the off-site backup when GitHub's own
# schedule hasn't run it for 22 hours (lib/server/backup-monitor.ts). Run once.
#
#   scripts/setup-backup-dispatch.sh
#
# First create the token (about 2 minutes):
#   https://github.com/settings/personal-access-tokens/new
#   Name: syllabus-sync-backup-dispatch    Expiration: 1 year (calendar reminder)
#   Resource owner: leoalavi
#   Repository access: Only select repositories → leoalavi/syllabus-sync-backups
#   Repository permissions: Actions → Read and write. Nothing else.
#   (Metadata: read-only is added automatically.)
#
# The token is read at a hidden prompt, sent to GitHub and Wrangler on stdin
# only, never printed, and unset afterwards. It can start and read runs of that
# one private repository; it can't read the backups' contents or the code.
set -euo pipefail
cd "$(dirname "$0")/.."
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-d630de5216d2cdc67a6497b7fc709ea4}"
REPO=leoalavi/syllabus-sync-backups
API="https://api.github.com/repos/$REPO/actions/workflows/backup.yml"

ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
die() { unset TOKEN; printf '\n  \033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }
gh_api() { # gh_api METHOD URL [BODY] -> HTTP status; token passed on stdin
  printf 'header = "Authorization: Bearer %s"\nheader = "Accept: application/vnd.github+json"\nheader = "X-GitHub-Api-Version: 2022-11-28"\n' "$TOKEN" |
    curl -s -o /dev/null -w '%{http_code}' -K - -X "$1" "$2" ${3:+-d "$3"}
}

read -r -s -p "Paste the new GitHub token (hidden): " TOKEN; echo
[[ "$TOKEN" == github_pat_* ]] || die "Use a fine-grained token (it starts github_pat_), not a classic one."

[[ "$(gh_api GET "$API")" == 200 ]] || die "The token can't see the Backup workflow. Check its repository and Actions permission."
ok "The token can see the Backup workflow"

before="$(gh run list -R "$REPO" -w Backup -L 1 --json databaseId -q '.[0].databaseId')"
code="$(gh_api POST "$API/dispatches" '{"ref":"main","inputs":{"only_if_due":"true"}}')"
[[ "$code" == 204 ]] || die "GitHub refused to start the workflow (HTTP $code). It needs Actions: Read and write."
ok "The token can start the backup (as the Worker will: only if one is due)"

printf '%s' "$TOKEN" | npx wrangler secret put BACKUP_DISPATCH_TOKEN --name syllabus-sync-production >/dev/null 2>&1 ||
  die "Couldn't store it on the Worker. Run: npx wrangler login"
unset TOKEN code
ok "Stored on syllabus-sync-production as BACKUP_DISPATCH_TOKEN"

for _ in $(seq 1 20); do
  run="$(gh run list -R "$REPO" -w Backup -L 1 --json databaseId -q '.[0].databaseId')"
  [[ "$run" != "$before" ]] && break; sleep 3
done
[[ "${run:-$before}" != "$before" ]] || die "The test run didn't appear; check $REPO → Actions."
gh run watch "$run" -R "$REPO" --exit-status >/dev/null 2>&1 || die "The test run failed: gh run view $run -R $REPO"
result="$(gh run view "$run" -R "$REPO" --json jobs -q '[.jobs[] | "\(.name) \(.conclusion)"] | join(", ")')"
ok "Test run finished: $result (backup is skipped when a good one is under 20 hours old)"
echo
echo "Done. From now on, if the last good backup is over 22 hours old, the 10-minute"
echo "job starts one (at most every 6 hours). Cloudflare → syllabus-sync-production →"
echo "Observability shows 'Backup dispatched' when it does."
