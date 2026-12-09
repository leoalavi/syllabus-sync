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
# The build itself runs in an isolated copy without any .env file (see below),
# so no server credential can be bundled into the Worker script.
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

# ── University-owned assets (3 Dec 2026) ───────────────────────────────────
# While the University's permission is pending, production withholds its
# campus map, the overlays derived from it, and the unconfirmed campus photo
# showing University signage (same safeguard as the private review build).
#   PRODUCTION_UNIVERSITY_ASSETS=withhold   (default) Google-only map mode, files
#                                           not shipped, neutral login image
#   PRODUCTION_UNIVERSITY_ASSETS=include    only with written permission; needs
#                                           NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION
# Originals stay untouched in the repository for authorised future use.
UNIVERSITY_ASSETS="${PRODUCTION_UNIVERSITY_ASSETS:-withhold}"
case "$UNIVERSITY_ASSETS" in
  withhold) export NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED=false ;;
  include)
    [[ -n "${NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION:-}" ]] || { echo "✗ include needs NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION (the University's written credit wording)"; exit 1; }
    export NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED=true ;;
  *) echo "✗ PRODUCTION_UNIVERSITY_ASSETS must be withhold or include"; exit 1 ;;
esac
echo "▶ University assets: $UNIVERSITY_ASSETS"

# Never ship the local Campus Navigation web URL; the web buttons stay hidden
# until Campus Navigation's public release is approved.
export NEXT_PUBLIC_CAMPUS_NAV_WEB_URL=
# NEXT_PUBLIC_SYLLA_URL, APP_URL, AUTH_COOKIE_DOMAIN and TRUSTED_ORIGINS come
# from wrangler.jsonc vars (tools/cloudflare/build.mjs), so .env.local's
# localhost values are not used.

# ── Isolated build (1 Dec 2026) ─────────────────────────────────────────────
# OpenNext bundles every value in .env / .env.local / .env.production.local
# into the Worker script (.open-next/cloudflare/next-env.mjs). This folder's
# .env.local holds server credentials, so the production build runs in a copy
# with NO .env* files. It receives only the public values exported above plus
# wrangler.jsonc vars; server secrets stay in the Worker's secret store.
SRC="$(pwd)"
BUILD_DIR="${PRODUCTION_BUILD_DIR:-${TMPDIR:-/tmp}/syllabus-sync-production-build}"
echo "▶ Preparing isolated build copy at $BUILD_DIR"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"
rsync -a \
  --exclude '.git' --exclude 'node_modules' --exclude '.next' --exclude '.open-next' \
  --exclude '.env*' --exclude '.wrangler' --exclude 'coverage' --exclude 'test-results' \
  --exclude '.audit-2026-11' --exclude 'Syllabus-Sync.git' --exclude 'syllabus-sync-info-site' \
  "$SRC/" "$BUILD_DIR/"
cp -c -R "$SRC/node_modules" "$BUILD_DIR/node_modules" 2>/dev/null || cp -R "$SRC/node_modules" "$BUILD_DIR/node_modules"
if compgen -G "$BUILD_DIR/.env*" >/dev/null; then echo "✗ an .env file reached the build copy"; exit 1; fi
echo "  ✓ no .env files in the build copy"
if [[ "$UNIVERSITY_ASSETS" == "withhold" ]]; then
  rm -rf "$BUILD_DIR/public/maps"
  cp "$SRC/scripts/review/assets/neutral-campus-bg.png" "$BUILD_DIR/public/images/login-bg.png"
  echo "  ✓ University map/overlays removed and campus photo replaced (build copy only)"
fi

public_env=()
for name in "${PUBLIC_VARS[@]}" NEXT_PUBLIC_CAMPUS_NAV_WEB_URL NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED; do
  if [[ -n "${!name+x}" ]]; then public_env+=("$name=${!name}"); fi
done
NEXT_DEPLOYMENT_ID="${NEXT_DEPLOYMENT_ID:-$(git rev-parse --short=12 HEAD 2>/dev/null || echo nogit)-$(date +%s)}"

echo "▶ Building (npm run cf:build, isolated)…"
cd "$BUILD_DIR"
env -i HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" LANG="${LANG:-en_US.UTF-8}" \
  NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 NEXT_DEPLOYMENT_ID="$NEXT_DEPLOYMENT_ID" \
  PRODUCTION_UNIVERSITY_ASSETS="$UNIVERSITY_ASSETS" \
  ${public_env[@]+"${public_env[@]}"} \
  npm run -s cf:build
npm run -s cf:verify-output

echo "▶ Checking the Worker bundle for server credentials…"
node --input-type=module -e "import('$BUILD_DIR/tools/cloudflare/strip-bundled-env.mjs').then(m => m.assertNoConfidentialKeys('.open-next/cloudflare/next-env.mjs'))" \
  || { echo "  ✗ server credentials in next-env.mjs: not deploying."; exit 1; }
echo "  ✓ bundled env holds NEXT_PUBLIC_* values only"
cred_fail=0
for prod_file in "$SRC/.env.local" "$SRC/.env.production.local"; do
  [[ -f "$prod_file" ]] || continue
  while IFS='=' read -r key value; do
    [[ "$key" =~ ^[A-Z0-9_]+$ && "$key" != NEXT_PUBLIC_* ]] || continue
    value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
    (( ${#value} >= 16 )) || continue
    if git -C "$SRC" grep -qF -- "$value" 2>/dev/null; then continue; fi
    if grep -rqF -- "$value" .open-next; then echo "  ✗ $key from $(basename "$prod_file") is in the build output"; cred_fail=1; fi
  done < "$prod_file"
done
[[ "$cred_fail" == 0 ]] || { echo "Server credentials found in the build output: not deploying."; exit 1; }
echo "  ✓ no server credential from the local .env files anywhere in the build output"

if [[ "$UNIVERSITY_ASSETS" == "withhold" ]]; then
  if find .open-next -type f \( -name 'mq-campus*.png' -o -name '*_overlay.png' \) | grep -q .; then
    echo "  ✗ University map files are in the build output: not deploying."; exit 1
  fi
  if cmp -s "$SRC/public/images/login-bg.png" .open-next/assets/images/login-bg.png; then
    echo "  ✗ the unconfirmed campus photo is in the build output: not deploying."; exit 1
  fi
  echo "  ✓ no University map files or unconfirmed campus photo in the build output"
fi

if grep -rqE 'sb_secret_[A-Za-z0-9_-]{20,}' .open-next; then echo "  ✗ a Supabase secret key is in the build output: not deploying."; exit 1; fi
echo "  ✓ no Supabase secret keys anywhere in the build output"

echo "▶ Checking the browser bundle…"
ASSETS=.open-next/assets
fail=0
check_absent() { # check_absent LABEL PATTERN
  if grep -rqE "$2" "$ASSETS" 2>/dev/null; then echo "  ✗ $1"; fail=1; else echo "  ✓ $1"; fi
}
# Library defaults, never used at runtime: :9999 (supabase-js), :8969 (Sentry).
local_urls="$(grep -rhoE 'https?://(localhost|127\.0\.0\.1)(:[0-9]+)?' "$ASSETS" 2>/dev/null | sort -u | grep -vE ':(9999|8969)$' || true)"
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
  } >> "$SRC/.audit-2026-11/rollback-before-deploy.txt"
fi

# VAPID private key: uploaded with THIS deploy (same version as the code that
# carries the matching public key), so nothing relies on secret inheritance.
# Read at a hidden prompt, checked against the build's public key, written to a
# private temp file only for the upload, then deleted. Never printed or logged.
deploy_args=()
secrets_file=""
cleanup() { if [[ -n "$secrets_file" ]]; then rm -f "$secrets_file"; fi; }
trap cleanup EXIT
if [[ -n "${NEXT_PUBLIC_VAPID_PUBLIC_KEY:-}" ]]; then
  read -r -s -p "VAPID private key from your password manager (hidden; Enter to keep the Worker's current one): " vapid_private
  echo
  if [[ -n "$vapid_private" ]]; then
    derived="$(printf '%s' "$vapid_private" | node "$SRC/scripts/derive-vapid-public-key.mjs" --stdin)" \
      || { echo "✗ That is not a valid VAPID private key. Nothing deployed."; exit 1; }
    if [[ "$derived" != "$NEXT_PUBLIC_VAPID_PUBLIC_KEY" ]]; then
      echo "✗ The private key does not match NEXT_PUBLIC_VAPID_PUBLIC_KEY in this build. Nothing deployed."
      exit 1
    fi
    echo "✓ VAPID private key matches the build's public key."
    secrets_file="$(mktemp -t vapid-secret)"
    chmod 600 "$secrets_file"
    printf '%s' "$vapid_private" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>require("node:fs").writeFileSync(process.argv[1],JSON.stringify({VAPID_PRIVATE_KEY:s.trim()})))' "$secrets_file"
    deploy_args+=(--secrets-file "$secrets_file")
  else
    read -r -p "Keep the Worker's existing VAPID_PRIVATE_KEY? It must match the new public key or push will fail. Type 'keep': " keep
    [[ "$keep" == "keep" ]] || { echo "Cancelled."; exit 1; }
  fi
  unset vapid_private derived
fi

npx wrangler deploy ${deploy_args[@]+"${deploy_args[@]}"}
echo "Deployed. Smoke test: npm run cf:smoke -- https://www.syllabus-sync.app (and docs/HANDOVER.md, section 4)."
