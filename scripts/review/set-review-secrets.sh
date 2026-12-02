#!/usr/bin/env bash
# One-time configuration of the private University review Workers.
# Every secret is read at a hidden prompt and piped straight to its
# destination: never printed, never on a command line, never in Git.
#
#   scripts/review/set-review-secrets.sh
#
# Asks for (press Enter to skip any you don't have yet):
#   1. Cloudflare Access team domain + Application Audience (AUD) tag
#      (not secret)        -> wrangler.jsonc env.review in all three repos
#   2. Review Supabase SECRET key (sb_secret_...)
#                          -> Worker secret SUPABASE_SERVICE_ROLE_KEY on
#                             syllabus-sync-review and sylla-review
#   3. Review Google SERVER key (Routes API)
#                          -> Worker secret GOOGLE_ROUTES_API_KEY on syllabus-sync-review
#   4. Review Google BROWSER key (Maps JavaScript; referrer-restricted)
#                          -> gitignored .env.review.local of Syllabus Sync and
#                             Campus Navigation (it is compiled into those
#                             front-ends; it is public by design)
#   5. Edge Function proxy secret: GENERATED here (never shown)
#                          -> Worker secret REVIEW_PROXY_SECRET on
#                             campus-navigation-review, and copied to the
#                             clipboard once so you can paste it as the
#                             Supabase Edge Function secret REVIEW_PROXY_SECRET
# Other Edge Function secrets (GOOGLE_ROUTES_API_KEY, TFNSW_API_KEY) are set in
# the Supabase dashboard; see docs/review/SETUP_RUNBOOK.md.
set -euo pipefail

SS="$(cd "$(dirname "$0")/../.." && pwd)"
SYLLA="${SYLLA_DIR:-$SS/../Sylla}"
CN="${CN_DIR:-$SS/../campus-navigation}"
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-d630de5216d2cdc67a6497b7fc709ea4}"
PRODUCTION_SUPABASE_REF="cxsqlgvbwtevkkljzolg"

ok() { echo "  ✔ $*"; }
skip() { echo "  – $* (skipped)"; }
fail() { echo "✖ $*" >&2; exit 1; }

put_secret() { # put_secret WORKER NAME VALUE
  printf '%s' "$3" | (cd "$SS" && npx --yes wrangler secret put "$2" --name "$1" >/dev/null 2>&1) \
    || fail "could not set $2 on $1"
  ok "$2 set on $1"
}

set_env_line() { # set_env_line FILE NAME VALUE  (gitignored local file, mode 600)
  local file="$1" name="$2" value="$3" tmp
  tmp="$(mktemp)"
  { grep -vE "^${name}=" "$file" 2>/dev/null || true; printf '%s=%s\n' "$name" "$value"; } > "$tmp"
  mv "$tmp" "$file"; chmod 600 "$file"
}

echo "== 1. Cloudflare Access (not secret)"
read -r -p "Team domain (e.g. syllabus-sync-review.cloudflareaccess.com), Enter to skip: " TEAM
if [[ -n "$TEAM" ]]; then
  TEAM="${TEAM#https://}"; TEAM="${TEAM%/}"
  [[ "$TEAM" =~ ^[a-z0-9-]+\.cloudflareaccess\.com$ ]] || fail "That is not a *.cloudflareaccess.com team domain."
  read -r -p "Application Audience (AUD) tag: " AUD
  [[ "$AUD" =~ ^[a-f0-9]{64}$ ]] || fail "An AUD tag is 64 hex characters."
  for f in "$SS/wrangler.jsonc" "$SYLLA/wrangler.jsonc" "$CN/wrangler.jsonc"; do
    sed -i '' -e "s#\"ACCESS_TEAM_DOMAIN\": \"[^\"]*\"#\"ACCESS_TEAM_DOMAIN\": \"$TEAM\"#" \
              -e "s#\"ACCESS_AUD\": \"[^\"]*\"#\"ACCESS_AUD\": \"$AUD\"#" "$f"
    grep -q "\"ACCESS_AUD\": \"$AUD\"" "$f" || fail "could not update $f"
  done
  ok "Access team domain and AUD written to the three review configs"
else skip "Access"; fi

echo "== 2. Review Supabase secret key"
read -r -s -p "sb_secret_… key for syllabus-sync-review (hidden), Enter to skip: " SB_SECRET; echo
if [[ -n "$SB_SECRET" ]]; then
  [[ "$SB_SECRET" == sb_secret_* || "$SB_SECRET" == eyJ* ]] || fail "That doesn't look like a Supabase secret key."
  if grep -qF -- "$SB_SECRET" "$SS/.env.local" 2>/dev/null || grep -qF -- "$SB_SECRET" "$SYLLA/.env" 2>/dev/null; then
    fail "That key appears in a production env file. Use the REVIEW project's key."
  fi
  if [[ "$SB_SECRET" == eyJ* ]] && printf '%s' "$SB_SECRET" | cut -d. -f2 | base64 -d 2>/dev/null | grep -q "$PRODUCTION_SUPABASE_REF"; then
    fail "That is a PRODUCTION key."
  fi
  put_secret syllabus-sync-review SUPABASE_SERVICE_ROLE_KEY "$SB_SECRET"
  put_secret sylla-review SUPABASE_SERVICE_ROLE_KEY "$SB_SECRET"
else skip "Supabase secret key"; fi
unset SB_SECRET

echo "== 3. Review Google SERVER key (Routes API)"
read -r -s -p "Server key (hidden), Enter to skip: " G_SERVER; echo
if [[ -n "$G_SERVER" ]]; then
  if grep -qF -- "$G_SERVER" "$SS/.env.local" "$SS/.env.production.local" 2>/dev/null; then
    fail "That key appears in a production env file. Create a new review key."
  fi
  put_secret syllabus-sync-review GOOGLE_ROUTES_API_KEY "$G_SERVER"
else skip "Google server key"; fi
unset G_SERVER

echo "== 4. Review Google BROWSER key (Maps JavaScript, referrer-restricted)"
read -r -s -p "Browser key (hidden), Enter to skip: " G_BROWSER; echo
if [[ -n "$G_BROWSER" ]]; then
  if grep -qF -- "$G_BROWSER" "$SS/.env.local" "$SS/.env.production.local" "$CN/.env" 2>/dev/null; then
    fail "That key appears in a production env file. Create a new review key."
  fi
  set_env_line "$SS/.env.review.local" NEXT_PUBLIC_GOOGLE_MAPS_API_KEY "$G_BROWSER"
  set_env_line "$CN/.env.review.local" GOOGLE_MAPS_WEB_API_KEY "$G_BROWSER"
  ok "browser key stored in both gitignored .env.review.local files"
else skip "Google browser key"; fi
unset G_BROWSER

echo "== 5. Edge Function proxy secret (generated, never shown)"
read -r -p "Generate and install it now? [y/N]: " GEN
if [[ "$GEN" =~ ^[Yy]$ ]]; then
  PROXY_SECRET="$(openssl rand -hex 32)"
  put_secret campus-navigation-review REVIEW_PROXY_SECRET "$PROXY_SECRET"
  printf '%s' "$PROXY_SECRET" | pbcopy
  unset PROXY_SECRET
  echo "  The secret is now on your clipboard (not displayed)."
  echo "  Supabase dashboard → syllabus-sync-review → Edge Functions → Secrets →"
  echo "  add  REVIEW_PROXY_SECRET  and paste it as the value, then Save."
  read -r -p "  Press Enter once saved (the clipboard is then cleared): " _
  printf '' | pbcopy
  ok "clipboard cleared"
else skip "proxy secret"; fi

echo
echo "Done. Tell Claude which steps you completed; it rebuilds and redeploys the review Workers."
