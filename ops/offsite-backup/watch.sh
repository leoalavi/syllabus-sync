#!/usr/bin/env bash
# Is everything up? Public addresses, read-only, no sign-in. Run by uptime.yml
# (often, public repository) and watch.yml (every 4 hours, private repository).
set -u
fail=0
status() { curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$@" || true; }
# Three tries, 20 seconds apart, so a blip doesn't send an email.
check() { # name expected command...
  local name="$1" want="$2" got; shift 2
  for try in 1 2 3; do
    got="$("$@")"; [[ "$got" == "$want" ]] && { echo "ok   $name"; return; }
    [[ $try == 3 ]] || sleep 20
  done
  echo "FAIL $name: got '$got', expected '$want'"; fail=1
}
# The health page can answer 200 while the database is down, so read it.
health() { curl -s --max-time 20 https://www.syllabus-sync.app/api/health | grep -q '"status":"healthy"' && echo healthy || echo unhealthy; }
FUNCTIONS=https://cxsqlgvbwtevkkljzolg.supabase.co/functions/v1

check 'Syllabus Sync and its database' healthy health
check 'Syllabus Sync sign-in page' 200 status https://www.syllabus-sync.app/login
check 'Sylla' 200 status https://sylla.syllabus-sync.app/
check 'Sylla API' 200 status https://sylla.syllabus-sync.app/api/sylla/status
check 'Directions (refuses strangers)' 401 status "$FUNCTIONS/maps-routes"
check 'Transport times (refuses strangers)' 401 status "$FUNCTIONS/tfnsw-proxy"
check 'University review (behind its sign-in wall)' 302 status https://review.syllabus-sync.app/

# Private repository only. One read a run, so Supabase's free plan doesn't pause
# the University review database for inactivity. Changes nothing.
review_db() {
  printf 'header = "apikey: %s"\n' "$REVIEW_KEY" | status -K - "$REVIEW_URL/rest/v1/events?select=id&limit=1"
}
if [[ "${WATCH_REVIEW_DB:-}" == 1 ]]; then check 'University review database' 200 review_db; fi
exit $fail
