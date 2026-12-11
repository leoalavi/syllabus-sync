#!/usr/bin/env bash
# Replace the production Supabase secret key and database password (the copies
# that were stored in Vercel), with every prompt in one guided run.
#
#   scripts/rotate-supabase-credentials.sh
#
# What it changes: the Supabase secret key on both production Workers
# (SUPABASE_SERVICE_ROLE_KEY). You make the dashboard changes when asked:
# create the new key, delete the old `production` and `default` keys, reset the
# database password. What it never touches: the publishable key, the JWT signing
# keys, the `backup_reader` password, the review project and the review Workers.
#
# Secrets are read only at hidden prompts, passed to tools on stdin, never put on
# a command line, printed or logged, and unset straight after use. Nothing here
# reads the clipboard.
#
# It stops at the first failed check and says how to undo the last step.
set -euo pipefail
cd "$(dirname "$0")/.."

export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-d630de5216d2cdc67a6497b7fc709ea4}"
REF=cxsqlgvbwtevkkljzolg
SUPABASE_URL="https://$REF.supabase.co"
DASH="https://supabase.com/dashboard/project/$REF"
SS_WORKER=syllabus-sync-production
SYLLA_WORKER=sylla-production
BACKUPS_REPO=leoalavi/syllabus-sync-backups
DB_HOST=aws-1-ap-southeast-2.pooler.supabase.com

ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
die() { printf '\n  \033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }
step() { printf '\n\033[1m%s\033[0m\n' "$1"; }
wait_enter() { read -r -p "  Press Enter when done (Ctrl-C to stop) " _; }

# --from N resumes at step N (1-6) after an interrupted run; tool checks still run.
FROM=0
case "${1:-}" in
  --from) FROM="${2:-}" ;;
  --from=*) FROM="${1#--from=}" ;;
  "") ;;
  *) die "Usage: $0 [--from 1-6]" ;;
esac
[[ "$FROM" =~ ^[0-6]$ ]] || die "--from takes a step number, 1 to 6"
at() { (( FROM <= $1 )); }

# The browser (publishable) key: public, already in every page. Needed to call
# the edge functions; never printed.
PK="$(grep -hE '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' .env.production.local .env.local 2>/dev/null | head -1 | cut -d= -f2- | tr -d "\"'")"
[[ "$PK" == sb_publishable_* ]] || die "Couldn't find the publishable key in .env.production.local or .env.local"

# --- Checks that each use the secret key for a real database operation --------
check_ss() { # health reads the database with the admin client
  local h; h="$(curl -s "https://www.syllabus-sync.app/api/health?r=$RANDOM")"
  [[ "$h" == *'"database":"connected"'* ]]
}
check_sylla() { # anonymous preview chat reserves quota with the admin client
  # Pass on 200, or on 429 with the database's quota answer: anonymous visitors
  # get 3 preview messages a day, and both replies need the admin key to reach
  # the sylla_reserve_chat_request function. A bad key gives a 5xx instead.
  local out code
  out="$(curl -s -w '\n%{http_code}' -X POST https://sylla.syllabus-sync.app/api/sylla/chat \
    -H 'content-type: application/json' -H 'origin: https://sylla.syllabus-sync.app' \
    -d '{"messages":[{"id":"rotation-check","role":"user","parts":[{"type":"text","text":"Plan my week"}]}]}')"
  code="${out##*$'\n'}"
  [[ "$code" == 200 ]] && return 0
  [[ "$code" == 429 && "$out" == *'"code":"anon_'*'"resetAt"'* ]] && return 0
  echo "  Sylla answered HTTP $code" >&2; return 1
}
check_places() { # rate-limit write with the edge functions' secret key; fails closed (503)
  [[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$SUPABASE_URL/functions/v1/maps-places" \
    -H "apikey: $PK" -H 'content-type: application/json' \
    -d '{"query":"library","latitude":-33.7738,"longitude":151.1126}')" == 200 ]]
}
check_all() {
  check_ss || die "Syllabus Sync can't read the database"
  ok "Syllabus Sync reads the database"
  check_sylla || die "Sylla's chat (quota write) failed"
  ok "Sylla writes its chat quota"
  check_places || die "Campus Navigation's maps-places (rate-limit write) failed"
  ok "Campus Navigation's edge functions write their rate limits"
}
retry() { # retry <seconds> <check>: edge functions pick up key changes as they restart
  local until=$((SECONDS + $1)); shift
  until "$@"; do (( SECONDS < until )) || return 1; sleep 15; done
}
list_keys() { # names and types only, never values
  supabase projects api-keys --remote="$REF" --output-format json 2>/dev/null | python3 -I -c '
import json, sys
d = json.load(sys.stdin); keys = d["keys"] if isinstance(d, dict) else d
for k in keys:
    print("    %-12s %s" % (k.get("type") or "legacy", k.get("name")))'
}

step "0. Before changing anything"
command -v psql >/dev/null || die "psql is needed for the password check (brew install libpq)"
npx wrangler whoami >/dev/null 2>&1 || die "Wrangler isn't signed in: npx wrangler login"
gh auth status >/dev/null 2>&1 || die "GitHub CLI isn't signed in: gh auth login"
check_all
echo "  Keys now:"; list_keys

if at 1; then
step "1. New secret key"
echo "  Open $DASH/settings/api-keys → Secret keys → New secret key."
echo "  Name it workers_2026_12, create it, and copy it (it's shown once)."
read -r -s -p "  Paste the new secret key (hidden): " NEW_KEY; echo
[[ "$NEW_KEY" == sb_secret_* ]] || { unset NEW_KEY; die "That isn't a secret key (it should start sb_secret_)"; }
code="$(printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$NEW_KEY" "$NEW_KEY" |
  curl -s -o /dev/null -w '%{http_code}' -K - "$SUPABASE_URL/auth/v1/admin/users?per_page=1")"
[[ "$code" == 200 ]] || { unset NEW_KEY; die "Supabase rejected the new key (HTTP $code). Nothing changed."; }
ok "Supabase accepts the new key"
for w in "$SS_WORKER" "$SYLLA_WORKER"; do
  printf '%s' "$NEW_KEY" | npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --name "$w" >/dev/null 2>&1 ||
    { unset NEW_KEY; die "Couldn't set the key on $w. Undo: nothing; the old key still works."; }
  ok "Installed on $w"
done
unset NEW_KEY code
sleep 10
check_all
fi

if at 2; then
step "2. Syllabus Sync's scheduled jobs with the new key"
# The */10 job (push reminders) uses the admin client. Watch its next run.
wait_s=$(( (600 - $(date +%s) % 600) + 90 ))
echo "  Watching the next 10-minute run (about $((wait_s / 60)) minutes)…"
tail_out="$(mktemp -t ss-tail)"; trap 'rm -f "$tail_out"' EXIT
npx wrangler tail "$SS_WORKER" --format json > "$tail_out" 2>/dev/null & tail_pid=$!
sleep "$wait_s"; kill "$tail_pid" 2>/dev/null || true; wait "$tail_pid" 2>/dev/null || true
result="$(python3 -I - "$tail_out" <<'PY'
import json, sys
text = open(sys.argv[1], encoding="utf-8", errors="replace").read()
dec, i, runs, bad = json.JSONDecoder(), 0, 0, 0
while True:
    j = text.find("{", i)
    if j < 0: break
    try: ev, i = dec.raw_decode(text, j)
    except ValueError: i = j + 1; continue
    if not isinstance(ev, dict): continue
    where = [ev.get("event"), ev.get("tailAttributes")]
    if any(isinstance(w, dict) and "cron" in w for w in where):
        runs += 1
        if ev.get("outcome") != "ok" or ev.get("exceptions"): bad += 1
print(runs, bad)
PY
)"
read -r runs bad <<< "$result"
(( runs > 0 )) || die "No scheduled run was seen. Check Cloudflare → $SS_WORKER → Observability, then run this again from step 2."
(( bad == 0 )) || die "$bad scheduled run(s) failed: see Cloudflare → $SS_WORKER → Observability. The old keys still exist; to go back, reveal 'production' in the dashboard and run scripts/rotate-production-secrets.sh supabase-secret with it."
ok "$runs scheduled run(s) finished without errors"
fi

if at 3; then
step "3. Delete the old Workers key"
echo "  In $DASH/settings/api-keys, delete the secret key named 'production'."
wait_enter
sleep 10
check_all
fi

if at 4; then
step "4. Delete the old 'default' key (the copy that was in Vercel)"
echo "  Delete the secret key named 'default'. The edge functions then use the only"
echo "  secret key left, workers_2026_12."
wait_enter
retry 300 check_places || die "maps-places still fails after 5 minutes. Undo: create a new secret key named 'default' (no redeploy needed), then check again."
ok "Campus Navigation's edge functions use the new key"
check_ss && check_sylla || die "A Worker failed after deleting 'default'"
ok "Both Workers still fine"
echo "  Keys now (expect one secret key, workers_2026_12; publishable unchanged):"; list_keys

fi

if at 5; then
step "5. Database password"
echo "  Nothing in the apps uses it (backups use backup_reader, which stays as it is)."
echo "  Open $DASH/database/settings → Reset database password → Generate a password."
echo "  Save it in your password manager FIRST, then confirm the reset."
wait_enter
read -r -s -p "  Paste the new password from your password manager, to check the saved copy (hidden): " PGPASSWORD; echo
export PGPASSWORD
for _ in 1 2 3 4 5 6; do # the pooler takes a moment to pick up a new password
  if psql "host=$DB_HOST port=5432 dbname=postgres user=postgres.$REF sslmode=require connect_timeout=10" \
    -tAc 'select 1' >/dev/null 2>&1; then pw_ok=1; break; fi
  sleep 15
done
unset PGPASSWORD
[[ "${pw_ok:-}" == 1 ]] || die "The saved password doesn't connect. Check the password manager entry, or reset it again."
ok "The saved password connects"
check_ss || die "Syllabus Sync can't read the database after the reset"
ok "Syllabus Sync unaffected"

fi

step "6. Backups still connect (backup_reader)"
gh workflow run Backup -R "$BACKUPS_REPO" >/dev/null
sleep 8
run_id="$(gh run list -R "$BACKUPS_REPO" -w Backup -L 1 --json databaseId -q '.[0].databaseId')"
gh run watch "$run_id" -R "$BACKUPS_REPO" --exit-status >/dev/null 2>&1 ||
  die "The backup run failed: gh run view $run_id -R $BACKUPS_REPO --log-failed"
ok "A full backup and test restore succeeded"

step "Done"
echo "  The Supabase secret key and database password are replaced; the old keys are"
echo "  deleted. Nothing else was changed."
