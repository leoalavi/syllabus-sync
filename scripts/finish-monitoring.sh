#!/usr/bin/env bash
# Turn on error monitoring and analytics for both apps in one sitting: enter the
# four values, deploy both, check they're live. docs/HANDOVER.md, section 3.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -d ../Sylla ]] || { echo "Sylla isn't next to this folder." >&2; exit 1; }

if [[ "${1:-}" != --check ]]; then
  for d in . ../Sylla; do
    [[ -z "$(git -C "$d" status --porcelain)" ]] || { echo "$d has unsaved changes; not deploying." >&2; exit 1; }
  done
  scripts/configure-monitoring.sh both
  echo; echo "== Deploying Syllabus Sync. Type: deploy, then press Enter at the VAPID question, then type: keep"
  scripts/deploy-production.sh --deploy
  echo; echo "== Deploying Sylla. Type: deploy"
  (cd ../Sylla && scripts/deploy-production.sh --deploy)
  sleep 10
fi

echo; echo "== Checking"
# Each app allows Cloudflare's analytics only when its token was built in.
fail=0
for url in https://www.syllabus-sync.app/login https://sylla.syllabus-sync.app/; do
  if curl -sI --max-time 20 "$url" | grep -qi '^content-security-policy:.*static\.cloudflareinsights\.com'; then echo "  ✓ analytics on: $url"; else echo "  • analytics off: $url"; fail=1; fi
done
ops/offsite-backup/watch.sh || fail=1
cat <<'MSG'

Last step, proving Sentry works. On each site, open the browser's console, paste:
  setTimeout(() => { throw new Error("monitoring test") })
Each Sentry project should show "monitoring test" within a minute.
MSG
exit $fail
