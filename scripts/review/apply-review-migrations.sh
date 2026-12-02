#!/usr/bin/env bash
# Applies the database schema to the REVIEW Supabase project:
#   1. supabase/review-migrations/00000000000001_review_bootstrap_default_privileges.sql
#   2. every Syllabus Sync migration + Sylla's quota migration (timestamp order)
#   3. supabase/review-migrations/99999999999999_review_least_privilege.sql
# Verified on 2 Dec 2026 against a local replica of the review project
# ("automatic API grants" off, "automatic RLS" on): all apply, seeding works,
# RLS isolation and least-privilege checks pass, both apps work.
#
#   scripts/review/apply-review-migrations.sh <review-project-ref>
#
# Connection: the review project's Session pooler (Supabase dashboard →
# Connect → Session pooler). The CLI login on this machine belongs to the
# production account and cannot see the review project, which is intended.
# The database password is read at a hidden prompt and handed to the CLI via
# PGPASSWORD for this command only: never printed, never on the command line.
# The repository is never `supabase link`ed, and the production project is
# refused outright.
set -euo pipefail

REF="${1:-}"
EXPECTED_REVIEW_REF="hellzfoicjzyibugdfzb"
PRODUCTION_SUPABASE_REF="cxsqlgvbwtevkkljzolg"
SS="$(cd "$(dirname "$0")/../.." && pwd)"
SYLLA="${SYLLA_DIR:-$SS/../Sylla}"

fail() { echo "✖ $*" >&2; exit 1; }
[[ "$REF" =~ ^[a-z0-9]{20}$ ]] || fail "Usage: $0 <review-project-ref>"
[[ "$REF" != "$PRODUCTION_SUPABASE_REF" ]] || fail "That is the PRODUCTION project. Refusing."
[[ "$REF" == "$EXPECTED_REVIEW_REF" ]] || fail "Expected the review project $EXPECTED_REVIEW_REF (syllabus-sync-review). Refusing."
[[ -d "$SYLLA/supabase/migrations" ]] || fail "Sylla checkout not found at $SYLLA (set SYLLA_DIR)."

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/supabase/migrations"
cp "$SS"/supabase/review-migrations/00000000000001_*.sql "$WORK/supabase/migrations/"
cp "$SS"/supabase/migrations/*.sql "$WORK/supabase/migrations/"
cp "$SYLLA"/supabase/migrations/*.sql "$WORK/supabase/migrations/"
cp "$SS"/supabase/review-migrations/99999999999998_*.sql "$WORK/supabase/migrations/"
cp "$SS"/supabase/review-migrations/99999999999999_*.sql "$WORK/supabase/migrations/"
# The CLI reads config.toml from the workdir; CLI v3 no longer accepts
# [inbucket] (local stack only, irrelevant to a remote push).
sed -e 's/^\[inbucket\]/[local_smtp]/' "$SS/supabase/config.toml" > "$WORK/supabase/config.toml"
COUNT="$(ls "$WORK/supabase/migrations" | wc -l | tr -d ' ')"
echo "→ $COUNT migrations prepared for $REF (3 review-only + Syllabus Sync + Sylla)"

echo
echo "From the dashboard: project syllabus-sync-review → Connect → Session pooler."
read -r -p "Pooler host (e.g. aws-1-ap-southeast-2.pooler.supabase.com): " POOLER_HOST
[[ "$POOLER_HOST" =~ ^[a-z0-9-]+\.pooler\.supabase\.com$ ]] || fail "That doesn't look like a Supabase pooler host."
read -r -s -p "Review database password (hidden): " DB_PASSWORD; echo
[[ -n "$DB_PASSWORD" ]] || fail "No password given."
DB_URL="postgresql://postgres.${REF}@${POOLER_HOST}:5432/postgres?sslmode=require"

run_push() {
  PGPASSWORD="$DB_PASSWORD" supabase db push --workdir "$WORK" --remote="$DB_URL" \
    --include-all --skip-vault "$@"
}

echo "→ Dry run (nothing is applied):"
run_push --dry-run

read -r -p "Apply these $COUNT migrations to $REF now? Type 'apply': " GO
[[ "$GO" == "apply" ]] || fail "Not applied."
run_push --yes
unset DB_PASSWORD
echo "✔ Schema applied to $REF."
echo "Next: node scripts/review/seed-review.mjs --url https://$REF.supabase.co --confirm $REF"
