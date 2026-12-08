#!/usr/bin/env bash
# Encrypted, full logical backup of the production database, with a restore test.
#
#   scripts/backup-production-db.sh                 take a backup
#   scripts/backup-production-db.sh verify <dir>    restore it into a throwaway
#                                                   local container and count rows
#
# Why: the Supabase plan in use has no automatic backups.
#
# - Dumps are encrypted as they stream; plaintext is never written to disk.
# - The passphrase lives in the macOS Keychain ("syllabus-sync-db-backup").
#   ALSO SAVE IT IN A PASSWORD MANAGER: without it a backup can't be opened.
#     security find-generic-password -s syllabus-sync-db-backup -w | pbcopy
# - Backups contain personal data (emails, password hashes). Keep them off
#   shared drives, and delete copies older than 90 days.
#
# Needs: Docker running, and the Supabase CLI signed in. Not included: files in
# Storage (the avatars bucket), Auth dashboard settings, Edge Function secrets.
set -euo pipefail
umask 077

REF="${SUPABASE_PROJECT_REF:-cxsqlgvbwtevkkljzolg}"
ROOT="${BACKUP_ROOT:-$HOME/Documents/Syllabus-Sync-Backups}"
SERVICE=syllabus-sync-db-backup
IMAGE="${BACKUP_PG_IMAGE:-public.ecr.aws/supabase/postgres:17.11.0.011}"

docker info >/dev/null 2>&1 || { echo "Start Docker first." >&2; exit 1; }

pass() { security find-generic-password -s "$SERVICE" -w; }
if ! pass >/dev/null 2>&1; then
  # Sent on stdin, so the passphrase never appears in a process list.
  printf 'add-generic-password -s %s -a production -w %s\n' "$SERVICE" "$(openssl rand -hex 32)" | security -i >/dev/null
fi
encrypt() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass fd:3 3< <(pass); }
decrypt() { openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass fd:3 -in "$1" 3< <(pass); }

if [[ "${1:-}" == verify ]]; then
  dir="${2:?backup directory}"
  (cd "$dir" && shasum -a 256 -c SHA256SUMS)
  name="ss-restore-test-$$"
  trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
  # No network: restored personal data can't leave the container.
  docker run -d --name "$name" --network none -e POSTGRES_PASSWORD=throwaway "$IMAGE" >/dev/null
  for _ in $(seq 1 60); do
    docker exec "$name" pg_isready -q -U postgres -h 127.0.0.1 && break
    sleep 2
  done
  sql() { docker exec -i -e PGPASSWORD=throwaway "$name" psql -h 127.0.0.1 -U supabase_admin -d postgres -q "$@"; }
  log="$(mktemp)"
  # Roles that already exist in the image are expected to clash, so not strict.
  decrypt "$dir/roles.sql.enc" | sql >/dev/null 2>"$log.roles" || true
  sql -c 'drop schema if exists auth cascade; drop schema if exists storage cascade' >/dev/null 2>&1
  decrypt "$dir/managed.sql.enc" | sql >/dev/null 2>"$log.managed" || true
  decrypt "$dir/schema.sql.enc" | sql >/dev/null 2>"$log.schema" || true
  decrypt "$dir/data.sql.enc" | sql >/dev/null 2>"$log.data" || true
  echo "errors: managed $(grep -c ERROR "$log.managed" || true), roles $(grep -c ERROR "$log.roles" || true), schema $(grep -c ERROR "$log.schema" || true), data $(grep -c ERROR "$log.data" || true)"
  # Error class only: the detail lines can contain row values.
  grep -hE 'ERROR' "$log.managed" "$log.schema" "$log.data" | sed -E 's/^.*ERROR: */  /; s/\(.*\)//' | sort | uniq -c | sort -rn | head -10 || true
  rm -f "$log" "$log".*
  sql -At -c "select 'tables='||count(*) from pg_tables where schemaname='public'" \
    -c "select 'functions='||count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public'" \
    -c "select 'policies='||count(*) from pg_policies where schemaname='public'" \
    -c "select 'auth.users='||count(*) from auth.users" \
    -c "select 'auth.identities='||count(*) from auth.identities"
  sql -At -c "select string_agg(format('select %L||count(*) from public.%I', tablename||'=', tablename), ' union all ' order by tablename) from pg_tables where schemaname='public'" | sql -At
  exit 0
fi

dir="$ROOT/db-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$dir"
dump() { npx --yes supabase db dump --remote="$REF" "$@"; }
echo "roles…";  dump --role-only          | encrypt >"$dir/roles.sql.enc"
echo "schema…"; dump                      | encrypt >"$dir/schema.sql.enc"
# Supabase creates these itself in a new project; kept so a restore test (or a
# move off Supabase) is self-contained.
echo "managed schemas…"; dump --schema auth,storage | encrypt >"$dir/managed.sql.enc"
echo "data…";   dump --data-only --use-copy | encrypt >"$dir/data.sql.enc"
(cd "$dir" && shasum -a 256 ./*.enc >SHA256SUMS)
for f in roles schema managed data; do
  # A CLI failure can leave a valid but empty encrypted file.
  [[ "$(decrypt "$dir/$f.sql.enc" | wc -c)" -gt 100 ]] || { echo "$f dump is empty; backup NOT usable" >&2; exit 1; }
done
ls -l "$dir"
echo "Backup: $dir"
echo "Now test it: $0 verify $dir"
