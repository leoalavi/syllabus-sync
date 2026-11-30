#!/usr/bin/env bash
# Build, check and (optionally) deploy Syllabus Sync to the Cloudflare Worker
# `syllabus-sync-production` (Leo account).
#
#   scripts/deploy-production.sh            build + bundle checks only (default)
#   scripts/deploy-production.sh --deploy   ...then deploy, after typing "deploy"
#
# Public NEXT_PUBLIC_* values are read from .env.local, then overridden by
# .env.production.local (gitignored; holds the production browser Maps key).
# Values are never printed. Secrets stay as Worker secrets and are not read.
#
# Before deploying, the current version id is appended to
# .audit-2026-11/rollback-before-deploy.txt with the rollback command.
set -euo pipefail
cd "$(dirname "$0")/.."

export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-d630de5216d2cdc67a6497b7fc709ea4}"
DEPLOY="${1:-}"

read_env() { # read_env NAME FILE -> value or empty
  [[ -f "$2" ]] || return 0
  grep -E "^$1=" "$2" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
}

PUBLIC_VARS=(
  NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  NEXT_PUBLIC_GOOGLE_MAP_ID NEXT_PUBLIC_VAPID_PUBLIC_KEY NEXT_PUBLIC_SENTRY_DSN
  NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION
)
for name in "${PUBLIC_VARS[@]}"; do
  value="$(read_env "$name" .env.production.local)"
  [[ -z "$value" ]] && value="$(read_env "$name" .env.local)"
  if [[ -n "$value" ]]; then export "$name=$value"; else unset "$name"; fi
done
# Report optional features (names only, never values) so a build can't
# silently ship with push notifications or monitoring switched off.
feature() { if [[ -n "${!1:-}" ]]; then echo "  ✓ $2: on"; else echo "  • $2: off ($1 not set)"; fi; }
echo "▶ Optional features in this build:"
feature NEXT_PUBLIC_VAPID_PUBLIC_KEY "Push notifications (also needs VAPID_PRIVATE_KEY secret on the Worker)"
feature NEXT_PUBLIC_SENTRY_DSN "Sentry error monitoring"
feature NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN "Cloudflare Web Analytics"
feature NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION "Campus map credit (needs written University wording)"

# Never ship the local Campus Navigation web URL; the web buttons stay hidden
# until Campus Navigation's public release is approved.
export NEXT_PUBLIC_CAMPUS_NAV_WEB_URL=
# NEXT_PUBLIC_SYLLA_URL, APP_URL, AUTH_COOKIE_DOMAIN and TRUSTED_ORIGINS come
# from wrangler.jsonc vars (tools/cloudflare/build.mjs), so .env.local's
# localhost values are not used.

echo "▶ Building (npm run cf:build)…"
npm run -s cf:build
npm run -s cf:verify-output

echo "▶ Checking the browser bundle…"
ASSETS=.open-next/assets
fail=0
check_absent() { # check_absent LABEL PATTERN
  if grep -rqE "$2" "$ASSETS" 2>/dev/null; then echo "  ✗ $1"; fail=1; else echo "  ✓ $1"; fi
}
# localhost:9999 is supabase-js's built-in GoTrue default, never used at runtime.
local_urls="$(grep -rhoE 'https?://(localhost|127\.0\.0\.1)(:[0-9]+)?' "$ASSETS" 2>/dev/null | sort -u | grep -v ':9999$' || true)"
if [[ -z "$local_urls" ]]; then echo "  ✓ no localhost URLs (other than library defaults)"; else echo "  ✗ localhost URLs in bundle: $(echo $local_urls)"; fail=1; fi
check_absent "no server-only variable names" 'SUPABASE_SERVICE_ROLE_KEY|GOOGLE_ROUTES_API_KEY|VAPID_PRIVATE_KEY|RESEND_API_KEY|CRON_SECRET'
check_absent "no service-role JWTs" 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]*InJvbGUiOiJzZXJ2aWNlX3JvbGUi'
if [[ -n "${NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:-}" ]]; then
  others="$(grep -rhoE 'AIza[0-9A-Za-z_-]{35}' "$ASSETS" | sort -u | grep -vcF "$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY" || true)"
  if [[ "$others" == "0" ]]; then echo "  ✓ only the browser Maps key is in the bundle"; else echo "  ✗ $others other Google key(s) in the bundle"; fail=1; fi
fi
grep -rqF 'https://sylla.syllabus-sync.app' "$ASSETS/_next" && echo "  ✓ production Sylla URL" || { echo "  ✗ production Sylla URL missing"; fail=1; }
[[ "$fail" == 0 ]] || { echo "Bundle checks failed: not deploying."; exit 1; }

if [[ "$DEPLOY" != "--deploy" ]]; then
  echo "Build and checks passed. Not deployed (run with --deploy)."
  exit 0
fi

current="$(npx wrangler deployments list 2>/dev/null | grep -oE '\(100%\) [0-9a-f-]{36}' | tail -1 | cut -d' ' -f2 || true)"
echo "Current production version: ${current:-unknown}"
read -r -p "Type 'deploy' to deploy syllabus-sync-production: " answer
[[ "$answer" == "deploy" ]] || { echo "Cancelled."; exit 1; }

if [[ -n "$current" ]]; then
  {
    echo "Before deploy $(date -u +%Y-%m-%dT%H:%MZ): version $current"
    echo "Rollback: CLOUDFLARE_ACCOUNT_ID=$CLOUDFLARE_ACCOUNT_ID npx wrangler rollback $current"
  } >> .audit-2026-11/rollback-before-deploy.txt
fi

npx wrangler deploy
echo "Deployed. Smoke test: npm run cf:smoke (and docs/release-checklist.md)."
