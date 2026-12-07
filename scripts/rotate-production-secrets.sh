#!/usr/bin/env bash
# Install a NEW production credential safely. Run once per credential:
#
#   scripts/rotate-production-secrets.sh resend
#   scripts/rotate-production-secrets.sh upstash-fallback   (BEFORE resetting Upstash)
#   scripts/rotate-production-secrets.sh upstash             (after the reset)
#   scripts/rotate-production-secrets.sh supabase-secret
#   scripts/rotate-production-secrets.sh supabase-publishable  (then deploy both apps)
#   scripts/rotate-production-secrets.sh gemini
#   scripts/rotate-production-secrets.sh remove-ors      (after revoking ORS)
#
# For each one it:
#   1. reads the NEW value at a hidden prompt (never echoed, never on a
#      command line, never written to disk or shell history);
#   2. tests it against the provider (only the HTTP status is printed);
#   3. refuses values that equal the old local copy (already exposed);
#   4. pipes it via stdin into `wrangler secret put` on the right Worker(s);
#   5. checks the live app still works.
# It never revokes anything: revoke the OLD credential in the provider's
# dashboard only after step 5 passes (see .audit-2026-11 rotation plan).
set -euo pipefail
cd "$(dirname "$0")/.."
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-d630de5216d2cdc67a6497b7fc709ea4}"
SS_WORKER=syllabus-sync-production
SYLLA_WORKER=sylla-production
SYLLA_DIR="${SYLLA_DIR:-../Sylla}"

ok() { echo "  ✔ $*"; }
die() { echo "  ✖ $*" >&2; exit 1; }

ask() { # ask PROMPT -> sets NEW
  read -r -s -p "$1 (hidden): " NEW; echo
  [[ -n "$NEW" ]] || die "nothing entered"
}

old_local() { # old_local NAME FILE -> value of the exposed local copy, or empty
  [[ -f "$2" ]] || return 0
  grep -E "^$1=" "$2" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true
}

not_old() { # not_old NAME FILE
  local old; old="$(old_local "$1" "$2")"
  [[ -z "$old" || "$old" != "$NEW" ]] || die "that is the OLD (exposed) value; create a new one"
}

probe() { # probe KIND -> prints only an HTTP status; value read from $NEW in env
  NEW="$NEW" KIND="$1" EXTRA="${2:-}" python3 - <<'PY'
import os, urllib.request, urllib.error
v, kind, extra = os.environ['NEW'], os.environ['KIND'], os.environ.get('EXTRA', '')
UA = {'User-Agent': 'syllabus-sync-rotation/1.0'}
def call(url, headers, data=None, method='GET'):
    h = dict(UA); h.update(headers)
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers=h, data=data, method=method), timeout=20).status, ''
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf8', 'replace')
        return e.code, ('' if v in body else body[:120])
if kind == 'resend':
    st, body = call('https://api.resend.com/domains', {'Authorization': 'Bearer ' + v})
    # A send-only key is valid but may not list domains: Resend says "restricted".
    print('valid' if st == 200 or (st in (401, 403) and 'restrict' in body.lower()) else f'INVALID ({st} {body[:60]})')
elif kind == 'upstash':
    st, _ = call(extra.rstrip('/') + '/ping', {'Authorization': 'Bearer ' + v})
    print('valid' if st == 200 else f'INVALID ({st})')
elif kind == 'supabase':
    st, _ = call(extra.rstrip('/') + '/auth/v1/admin/users?per_page=1', {'apikey': v, 'Authorization': 'Bearer ' + v})
    print('valid' if st == 200 else f'INVALID ({st})')
elif kind == 'gemini':
    st, _ = call('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {'x-goog-api-key': v})
    print('valid' if st == 200 else f'INVALID ({st})')
PY
}

ready() { # ready WORKER: stop before asking for a key if Cloudflare would refuse it
  # `wrangler secret put` fails when the newest uploaded version isn't the live
  # one, which is the state a rollback leaves behind.
  local newest live
  newest="$(npx --yes wrangler versions list --name "$1" --json 2>/dev/null | python3 -c 'import json,sys; print(max(json.load(sys.stdin), key=lambda v: v["metadata"]["created_on"])["id"])')" \
    || die "could not read $1 from Cloudflare (try: npx wrangler login)"
  live="$(npx --yes wrangler deployments list --name "$1" --json 2>/dev/null | python3 -c 'import json,sys; print(" ".join(v["version_id"] for v in max(json.load(sys.stdin), key=lambda d: d["created_on"])["versions"]))')" \
    || die "could not read the live version of $1"
  [[ "$newest" == "$live" ]] || die "$1 is running an older version than its newest upload, so Cloudflare will refuse new secrets. Deploy a fresh build first (scripts/deploy-production.sh)."
  ok "$1 can accept secrets"
}

put() { # put WORKER NAME [DIR]
  local dir="${3:-.}" out
  if ! out="$(printf '%s' "$NEW" | (cd "$dir" && npx --yes wrangler secret put "$2" --name "$1" --env="" 2>&1))"; then
    # Show why, with the value removed in case it was echoed back.
    grep -iE 'error|code:' <<<"${out//"$NEW"/<hidden>}" | head -5 >&2 || true
    die "could not set $2 on $1"
  fi
  ok "$2 set on $1"
}

case "${1:-}" in
  resend)
    ready "$SS_WORKER"
    ask "New Resend API key (re_…, sending access)"
    not_old RESEND_API_KEY .env.local
    [[ "$(probe resend)" == valid ]] || die "Resend rejected the key"
    ok "Resend accepts the new key"
    put "$SS_WORKER" RESEND_API_KEY
    echo "  Next: request a password reset for YOUR OWN account at https://www.syllabus-sync.app/reset-password"
    echo "        and confirm the email arrives. Then revoke every older key in Resend → API Keys." ;;
  upstash-fallback)
    # Zero-downtime: without KV secrets the limiter uses the Postgres store
    # (distributed, and safe since 20261203090000 made ratelimit_* server-only),
    # so login stays rate-limited while Upstash is reset.
    # Safe to re-run: secrets that are already gone are skipped.
    present="$(npx --yes wrangler secret list --name "$SS_WORKER" 2>/dev/null)" || die "could not list secrets on $SS_WORKER"
    for n in KV_REST_API_TOKEN KV_REST_API_URL; do
      [[ "$present" == *"\"$n\""* ]] || { ok "$n is already absent from $SS_WORKER"; continue; }
      (printf 'y\n' | npx --yes wrangler secret delete "$n" --name "$SS_WORKER" >/dev/null 2>&1) || die "could not remove $n"
      ok "$n removed from $SS_WORKER"
    done
    sleep 10
    codes=""
    for i in $(seq 1 11); do
      codes+="$(curl -s -o /dev/null -w '%{http_code}' -X POST https://www.syllabus-sync.app/api/auth/signin \
        -H 'content-type: application/json' -H 'origin: https://www.syllabus-sync.app' \
        -d '{"email":"ratelimit-probe-postgres@example.invalid","password":"not-a-real-password-1"}') "
    done
    echo "  login attempts: $codes"
    [[ "$codes" == *429* ]] && ok "rate limiting active on the Postgres store; now reset Upstash" \
      || die "no 429 seen: re-add the old KV secrets or investigate before resetting Upstash" ;;
  upstash)
    url="$(old_local KV_REST_API_URL .env.local)"; [[ -n "$url" ]] || die "KV_REST_API_URL not found in .env.local"
    ready "$SS_WORKER"
    ask "New Upstash REST token (after 'Reset credentials')"
    [[ "$(probe upstash "$url")" == valid ]] || die "Upstash rejected the token"
    ok "Upstash accepts the new token (PING)"
    NEW_TOKEN="$NEW"; NEW="$url"; put "$SS_WORKER" KV_REST_API_URL; NEW="$NEW_TOKEN"; unset NEW_TOKEN
    put "$SS_WORKER" KV_REST_API_TOKEN
    code=$(curl -s -o /dev/null -w '%{http_code}' https://www.syllabus-sync.app/login)
    [[ "$code" == 200 ]] && ok "site up ($code)" || die "site returned $code" ;;
  supabase-secret)
    url="https://cxsqlgvbwtevkkljzolg.supabase.co"
    ready "$SS_WORKER"; ready "$SYLLA_WORKER"
    ask "New Supabase SECRET key (sb_secret_…) for the PRODUCTION project"
    [[ "$NEW" == sb_secret_* ]] || die "expected an sb_secret_… key"
    [[ "$(probe supabase "$url")" == valid ]] || die "Supabase rejected the key"
    ok "Supabase accepts the new secret key (admin API)"
    put "$SS_WORKER" SUPABASE_SERVICE_ROLE_KEY
    put "$SYLLA_WORKER" SUPABASE_SERVICE_ROLE_KEY "$SYLLA_DIR"
    echo "  Do NOT disable the legacy keys yet: the Vercel-hosted Sylla and the"
    echo "  browser anon key still use them (see the rotation plan, R5)." ;;
  supabase-publishable)
    # Public by design, but prompted so nobody pastes a secret key by mistake.
    ask "Supabase PUBLISHABLE key (sb_publishable_…) for the PRODUCTION project"
    [[ "$NEW" =~ ^sb_publishable_[A-Za-z0-9_-]+$ ]] || die "expected an sb_publishable_… key"
    code=$(printf 'header = "apikey: %s"\n' "$NEW" | curl -s -K - -o /dev/null -w '%{http_code}' https://cxsqlgvbwtevkkljzolg.supabase.co/auth/v1/settings)
    [[ "$code" == 200 ]] || die "Supabase rejected the key ($code)"
    ok "Supabase accepts the publishable key"
    for dir in . "$SYLLA_DIR"; do
      f="$dir/.env.production.local"; touch "$f"; chmod 600 "$f"
      rest="$(grep -v '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$f" || true)"
      { [[ -z "$rest" ]] || printf '%s\n' "$rest"; printf 'NEXT_PUBLIC_SUPABASE_ANON_KEY=%s\n' "$NEW"; } > "$f"
      ok "written to $f"
    done
    echo "  Next: rebuild and deploy both apps, then test sign-in on each." ;;
  gemini)
    ready "$SYLLA_WORKER"
    ask "New Gemini API key (billing-enabled Cloud project)"
    not_old GOOGLE_GENERATIVE_AI_API_KEY "$SYLLA_DIR/.env"
    [[ "$(probe gemini)" == valid ]] || die "Gemini rejected the key"
    ok "Gemini accepts the new key (model list; no generation)"
    put "$SYLLA_WORKER" GOOGLE_GENERATIVE_AI_API_KEY "$SYLLA_DIR"
    echo "  Live AI stays OFF (opt-in) regardless. Delete the old key in AI Studio." ;;
  remove-ors)
    read -r -p "Have you revoked the old ORS key in the HeiGIT dashboard? [y/N] " a
    [[ "$a" =~ ^[Yy]$ ]] || die "revoke it first"
    (printf 'y\n' | npx --yes wrangler secret delete ORS_API_KEY --name "$SS_WORKER" >/dev/null 2>&1) || die "could not remove ORS_API_KEY"
    ok "ORS_API_KEY removed from $SS_WORKER (walking routes use the built-in fallback)" ;;
  *) sed -n 2,19p "$0"; exit 1 ;;
esac
unset NEW
