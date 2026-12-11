#!/usr/bin/env bash
# Turn on error monitoring for both apps: enter the Sentry DSNs, deploy both,
# check what's live. docs/HANDOVER.md, section 3.
#
#   scripts/finish-monitoring.sh                    # everything, from the start
#   scripts/finish-monitoring.sh --from sylla       # resume: configure | syllabus-sync | sylla | check
#   scripts/finish-monitoring.sh --check            # only check what's live (same as --from check)
#   scripts/finish-monitoring.sh --with-analytics   # also ask for Web Analytics tokens
#
# Cloudflare Web Analytics counts visitors, so it's off unless you pass
# --with-analytics, which you should only do once the privacy policy that
# describes it is published. Sentry receives error reports only, scrubbed of
# passwords, tokens, form and request contents, Sylla messages and academic
# data (lib/monitoring, config/sentry).
#
# Safe to stop and re-run: values are saved to the gitignored
# .env.production.local files first, each deploy is a separate step, and both
# folders must be clean and pushed, so only committed code is deployed.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -d ../Sylla ]] || { echo "Sylla isn't next to this folder." >&2; exit 1; }

FROM=configure ANALYTICS=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --check) FROM=check ;;
    --from) FROM="${2:-}"; shift ;;
    --from=*) FROM="${1#--from=}" ;;
    --with-analytics) ANALYTICS=1 ;;
    *) echo "Usage: $0 [--from configure|syllabus-sync|sylla|check] [--check] [--with-analytics]" >&2; exit 1 ;;
  esac
  shift
done
STEPS=(configure syllabus-sync sylla check)
start=-1
for i in "${!STEPS[@]}"; do [[ "${STEPS[$i]}" == "$FROM" ]] && start=$i; done
(( start >= 0 )) || { echo "--from must be one of: ${STEPS[*]}" >&2; exit 1; }
at() { local i; for i in "${!STEPS[@]}"; do [[ "${STEPS[$i]}" == "$1" ]] && { (( i >= start )); return; }; done; return 1; }

ready_to_deploy() { # clean and pushed, so the deploy matches Git
  local d="$1"
  [[ -z "$(git -C "$d" status --porcelain)" ]] || { echo "$d has unsaved changes; not deploying." >&2; exit 1; }
  git -C "$d" fetch -q origin
  [[ "$(git -C "$d" rev-parse HEAD)" == "$(git -C "$d" rev-parse '@{u}')" ]] ||
    { echo "$d isn't the same as its pushed branch; push or pull first." >&2; exit 1; }
}

if at configure; then
  echo "== 1/4 Monitoring values (hidden; blank keeps what's already saved)"
  ANALYTICS="$ANALYTICS" scripts/configure-monitoring.sh both
fi
if at syllabus-sync; then
  ready_to_deploy .
  echo; echo "== 2/4 Deploying Syllabus Sync. Type: deploy, press Enter at the VAPID question, then type: keep"
  scripts/deploy-production.sh --deploy
  echo "   If anything after this fails, resume with: $0 --from sylla"
fi
if at sylla; then
  ready_to_deploy ../Sylla
  echo; echo "== 3/4 Deploying Sylla. Type: deploy"
  (cd ../Sylla && scripts/deploy-production.sh --deploy)
  sleep 10
fi

echo; echo "== 4/4 Checking what's live"
fail=0
dsn_live() { # true when a Sentry DSN is built into the page's scripts
  local page="$1" base="${1%/*}"
  curl -s --max-time 20 "$page" | grep -oE '/_next/static/[^"]+\.js' | sort -u | head -40 |
    while read -r js; do curl -s --max-time 20 "$base$js"; done | grep -qE '@o[0-9]+\.ingest(\.[a-z]{2})?\.sentry\.io'
}
for page in https://www.syllabus-sync.app/login https://sylla.syllabus-sync.app/; do
  if dsn_live "$page"; then echo "  ✓ Sentry on: $page"; else echo "  • Sentry off: $page"; fail=1; fi
  if curl -sI --max-time 20 "$page" | grep -qi '^content-security-policy:.*static\.cloudflareinsights\.com'; then
    echo "  ✓ Web Analytics on: $page"
  else
    echo "  • Web Analytics off: $page$([[ $ANALYTICS == 1 ]] || echo ' (expected until the privacy policy is published)')"
    [[ $ANALYTICS == 1 ]] && fail=1
  fi
done
ops/offsite-backup/watch.sh || fail=1
cat <<'MSG'

Last step, proving Sentry receives errors. On each site, open the browser's console and paste:
  setTimeout(() => { throw new Error("monitoring test") })
Each Sentry project should show "monitoring test" within a minute. Then resolve it.
MSG
exit $fail
