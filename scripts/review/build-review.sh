#!/usr/bin/env bash
# Build (and, only with explicit approval, deploy) the private University
# review Worker `syllabus-sync-review`.
#
#   scripts/review/build-review.sh            # isolated build + safety checks
#   REVIEW_DEPLOY_APPROVED=yes scripts/review/build-review.sh --deploy
#
# Why an isolated copy: OpenNext copies every value in .env, .env.local and
# .env.production.local into the Worker bundle (.open-next/cloudflare/
# next-env.mjs). This folder's .env.local holds PRODUCTION credentials, so the
# review build runs in a copy that has no .env* files at all and gets only the
# review values listed below.
#
# Inputs (gitignored .env.review.local in the repo root; never printed):
#   NEXT_PUBLIC_SUPABASE_URL        the REVIEW Supabase project URL
#   NEXT_PUBLIC_SUPABASE_ANON_KEY   the REVIEW project's anon/publishable key
#   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY review browser key, referrer-restricted to
#                                   https://review.syllabus-sync.app/*
# Everything else comes from wrangler.jsonc env.review.
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE="$SRC/.env.review.local"
BUILD_DIR="${REVIEW_BUILD_DIR:-${TMPDIR:-/tmp}/syllabus-sync-review-build}"
DEPLOY=no
[[ "${1:-}" == "--deploy" ]] && DEPLOY=yes

# Production Supabase project ref. The review build must never point at it.
PRODUCTION_SUPABASE_REF="cxsqlgvbwtevkkljzolg"

fail() { echo "✖ $*" >&2; exit 1; }
ok() { echo "  ✔ $*"; }

[[ -f "$ENV_FILE" ]] || fail ".env.review.local not found (see docs/review/SETUP_RUNBOOK.md)."

read_env() {
  grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- \
    | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
}

SUPABASE_URL="$(read_env NEXT_PUBLIC_SUPABASE_URL)"
SUPABASE_ANON="$(read_env NEXT_PUBLIC_SUPABASE_ANON_KEY)"
MAPS_KEY="$(read_env NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)"

[[ -n "$SUPABASE_URL" && -n "$SUPABASE_ANON" ]] \
  || fail ".env.review.local needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
[[ -n "$MAPS_KEY" ]] || echo "  ⚠ NEXT_PUBLIC_GOOGLE_MAPS_API_KEY not set: the Campus page's Google map will not load until it is."
[[ "$SUPABASE_URL" =~ ^https://[a-z0-9]{20}\.supabase\.co/?$ ]] \
  || fail "NEXT_PUBLIC_SUPABASE_URL must be a https://<ref>.supabase.co project URL."
[[ "$SUPABASE_URL" != *"$PRODUCTION_SUPABASE_REF"* ]] \
  || fail "NEXT_PUBLIC_SUPABASE_URL is the PRODUCTION project. Use the review project."

# Refuse values copied from the production files in this folder.
for prod_file in "$SRC/.env.local" "$SRC/.env.production.local"; do
  [[ -f "$prod_file" ]] || continue
  for value in "$SUPABASE_ANON" "$MAPS_KEY"; do
    [[ -n "$value" ]] || continue
    if grep -qF -- "$value" "$prod_file"; then
      fail "A value in .env.review.local also appears in $(basename "$prod_file"). Review keys must be new."
    fi
  done
done
ok "review inputs present and distinct from production"

echo "→ Preparing isolated build copy at $BUILD_DIR"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"
rsync -a \
  --exclude '.git' --exclude 'node_modules' --exclude '.next' --exclude '.open-next' \
  --exclude '.env*' --exclude '.wrangler' --exclude 'coverage' --exclude 'test-results' \
  --exclude '.audit-2026-11' --exclude 'Syllabus-Sync.git' --exclude 'syllabus-sync-info-site' \
  "$SRC/" "$BUILD_DIR/"
# APFS clone (copy-on-write, near-instant); plain copy elsewhere.
cp -c -R "$SRC/node_modules" "$BUILD_DIR/node_modules" 2>/dev/null \
  || cp -R "$SRC/node_modules" "$BUILD_DIR/node_modules"
if compgen -G "$BUILD_DIR/.env*" >/dev/null; then fail "an .env file reached the build copy."; fi
ok "no .env files in the build copy"

UNIVERSITY_MAP_ENABLED="$(node -e '
const fs=require("fs");
const t=fs.readFileSync(process.argv[1],"utf8");
const m=t.match(/"NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED"\s*:\s*"([^"]*)"/g)||[];
// the review env is the only place this var is declared
const v=(m[0]||"").match(/:\s*"([^"]*)"/);process.stdout.write(v?v[1]:"");
' "$BUILD_DIR/wrangler.jsonc")"
if [[ "$UNIVERSITY_MAP_ENABLED" == "false" ]]; then
  # Withheld until the University confirms: never enters the bundle.
  rm -rf "$BUILD_DIR/public/maps"
  ok "University campus map and overlays removed from the build copy"
fi

# Photos whose photographer is unconfirmed and that show University signage
# (docs/data-sources.md §5) are swapped for a neutral generated background in
# the build copy only. The source file is untouched.
cp "$SRC/scripts/review/assets/neutral-campus-bg.png" "$BUILD_DIR/public/images/login-bg.png"
ok "unconfirmed campus photo replaced with a neutral background in the build copy"

# University-sourced data compiled into the bundle (Course Handbook unit facts,
# key academic dates) is replaced with synthetic data in the build copy.
node "$SRC/scripts/review/synthetic-university-data.mjs" "$BUILD_DIR"

GIT_SHA="$(git -C "$SRC" rev-parse --short=12 HEAD 2>/dev/null || echo nogit)"
DEPLOYMENT_ID="review-${GIT_SHA}-$(date +%s)"

echo "→ Building (CLOUDFLARE_ENV=review)"
(
  cd "$BUILD_DIR"
  env -i \
    HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" LANG="${LANG:-en_US.UTF-8}" \
    NODE_ENV=production \
    CLOUDFLARE_ENV=review \
    NEXT_DEPLOYMENT_ID="$DEPLOYMENT_ID" \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_SUPABASE_URL="$SUPABASE_URL" \
    NEXT_PUBLIC_SUPABASE_ANON_KEY="$SUPABASE_ANON" \
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY="$MAPS_KEY" \
    node tools/cloudflare/build.mjs
)

echo "→ Checking the review bundle"
OUT="$BUILD_DIR/.open-next"
[[ -d "$OUT" ]] || fail "build produced no .open-next directory."

# 1. Nothing from production may be in the bundle.
if grep -rqF "$PRODUCTION_SUPABASE_REF" "$OUT"; then fail "bundle references the production Supabase project."; fi
for prod_file in "$SRC/.env.local" "$SRC/.env.production.local"; do
  [[ -f "$prod_file" ]] || continue
  while IFS='=' read -r key value; do
    [[ "$key" =~ ^[A-Z0-9_]+$ ]] || continue
    value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
    # Only check substantial values (keys, tokens, URLs), not flags like "true".
    (( ${#value} >= 16 )) || continue
    # Values already published in the repository (e.g. the public site URL)
    # are not secrets; skip them.
    if git -C "$SRC" grep -qF -- "$value" 2>/dev/null; then continue; fi
    if grep -rqF -- "$value" "$OUT"; then
      fail "bundle contains the value of $key from $(basename "$prod_file")."
    fi
  done < "$prod_file"
done
ok "no production values in the bundle"

# 2. No server secrets embedded as code.
if grep -qE '"(SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|KV_REST_API_TOKEN|UPSTASH_REDIS_REST_TOKEN|VAPID_PRIVATE_KEY|CRON_SECRET|GOOGLE_ROUTES_API_KEY)"' "$OUT/cloudflare/next-env.mjs" 2>/dev/null; then
  fail "next-env.mjs embeds a server secret."
fi
ok "no server secrets embedded in next-env.mjs"

# 3. University map assets absent when withheld.
if [[ "$UNIVERSITY_MAP_ENABLED" == "false" ]]; then
  if find "$OUT/assets" -path '*maps*' -name '*.png' | grep -q .; then
    fail "University map files are in the review assets."
  fi
  ok "University map files absent from the review assets"
fi

# 4. No Course Handbook data or University key dates.
if grep -rqF "coursehandbook.mq.edu.au" "$OUT"; then fail "bundle contains Course Handbook links."; fi
if grep -rqF "Indigenous Australia" "$OUT"; then fail "bundle contains Course Handbook unit titles."; fi
if grep -rqF "Session classes resume" "$OUT"; then fail "bundle contains University key dates."; fi
ok "no Course Handbook data or University key dates in the bundle"

# 5. Review flags compiled in.
grep -rqF "review.syllabus-sync.app" "$OUT" || fail "review origin missing from the bundle."
ok "review origin compiled in"

echo "✔ Review build ready: $BUILD_DIR"

[[ "$DEPLOY" == "yes" ]] || { echo "Not deploying (pass --deploy with REVIEW_DEPLOY_APPROVED=yes)."; exit 0; }
[[ "${REVIEW_DEPLOY_APPROVED:-}" == "yes" ]] || fail "Deploy needs REVIEW_DEPLOY_APPROVED=yes (founder approval)."
if grep -A60 '"review"' "$BUILD_DIR/wrangler.jsonc" | grep -q 'REPLACE_ME'; then
  # Safe to deploy LOCKED: with placeholder Access values the Worker's guard
  # answers 503 to every request, so nothing is reachable until Access is set.
  [[ "${REVIEW_ALLOW_LOCKED_DEPLOY:-}" == "yes" ]] \
    || fail "wrangler.jsonc env.review still has REPLACE_ME values (Access team domain / AUD). Set REVIEW_ALLOW_LOCKED_DEPLOY=yes to deploy locked."
  echo "  ⚠ Deploying LOCKED: Access values are placeholders, every request will get 503."
fi

echo "→ Deploying syllabus-sync-review (creates the review.syllabus-sync.app custom domain)"
cd "$BUILD_DIR"
npx wrangler deploy --env review
