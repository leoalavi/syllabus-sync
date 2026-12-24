#!/usr/bin/env bash
# Dump production, prove the dump restores, encrypt it. Used by backup.yml and
# by scripts/test-offsite-backup.sh in the Syllabus Sync repository.
#
# Needs PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE, and AGE_RECIPIENT (a public
# key: it can lock a backup, never open one).
#
# Nothing a tool prints can reach the public log: database errors can quote row
# values. Only the fixed messages and counts sent through say() are shown; the
# rest goes to a file that is encrypted before it leaves this machine.
set -euo pipefail
umask 077
: "${PGHOST:?}" "${PGPASSWORD:?}" "${AGE_RECIPIENT:?}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE="${PGSSLMODE:-verify-full}" PGSSLROOTCERT=/ca.crt
# Supabase's Postgres 17.12.0.006. Its three official registries serve the same
# image; the digest means only that exact one can run, wherever it came from.
DIGEST=sha256:1fe65f6411963e7aee04b9bbf4dbec784879cf179e447ca54b040454bb01e6a7
REGISTRIES="${REGISTRIES:-public.ecr.aws ghcr.io docker.io}"
NET="${DUMP_NETWORK:-host}"
here="$(cd "$(dirname "$0")" && pwd)"
out="${OUT_DIR:-$PWD/out}"; mkdir -p "$out"
# In memory where the system allows, so plaintext isn't written to a disk.
shm="${WORK_PARENT:-}"; [[ -n "$shm" ]] || { [[ -d /dev/shm ]] && shm=/dev/shm || shm="${TMPDIR:-/tmp}"; }
work="$(mktemp -d "$shm/backup.XXXXXX")"; mkdir "$work/data"
test_db="restore-test-$$"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
step=start
finish() {
  code=$?
  docker rm -fv "$test_db" >/dev/null 2>&1 || true
  if [[ $code != 0 ]]; then
    say "FAILED during: $step. Details are encrypted in the run's artifact."
    age -r "$AGE_RECIPIENT" -o "$out/error-$stamp.log.age" "$work/log" 2>/dev/null || true
  fi
  rm -rf "$work"
}
exec 3>&1 >"$work/log" 2>&1
say() { echo "$@" >&3; }
trap finish EXIT

COUNTS_SQL="(select count(*) from public.profiles)||' profiles, '||(select count(*) from pg_tables where schemaname='public')||' tables, '||(select count(*) from pg_policies where schemaname='public')||' policies'"
SOURCES="auth.users auth.identities auth.mfa_factors storage.buckets storage.objects"

# First, so a key this age can't use fails before any data is read.
step="check the encryption key"; age -r "$AGE_RECIPIENT" -o /dev/null </dev/null

# Before the dump, because registries sometimes refuse GitHub's shared machines.
step="download the database tools (no registry answered)"; IMAGE=
for wait in 0 15 45; do
  sleep "$wait"
  for registry in $REGISTRIES; do
    if docker pull -q "$registry/supabase/postgres@$DIGEST"; then IMAGE="$registry/supabase/postgres@$DIGEST"; break 2; fi
    say "  $registry didn't answer, trying the next"
  done
done
[[ -n "$IMAGE" ]] || exit 1

step="dump"; say "1/4 dump"
{
  # One snapshot for everything, so accounts and their data always match.
  echo "begin isolation level repeatable read read only;"
  echo "select pg_export_snapshot() as snap \\gset"
  echo "\\setenv SNAP :snap"
  echo "\\copy (select $COUNTS_SQL) to '/data/counts'"
  for s in $SOURCES; do echo "\\copy (select * from backup_export.rows('$s')) to '/data/$s.jsonl'"; done
  # For rebuilding: what a dump of `public` leaves out.
  echo "\\copy (select pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = tgrelid join pg_namespace n on n.oid = relnamespace where nspname = 'auth' and relname = 'users' and not tgisinternal) to '/data/auth-triggers.txt'"
  echo "\\copy (select to_json(p) from pg_policies p where schemaname = 'storage') to '/data/storage-policies.jsonl'"
  # Codes that expire within the hour, and counters: structure only.
  echo "\\! pg_dump -Fc --snapshot=\"\$SNAP\" --lock-wait-timeout=60s -n public -n supabase_migrations --exclude-table-data=public.email_verifications --exclude-table-data=public.password_resets --exclude-table-data=public.webauthn_challenges --exclude-table-data=public.rate_limits --exclude-table-data=public.edge_response_cache -f /data/public.dump && touch /data/ok"
  echo "commit;"
} >"$work/dump.sql"
docker run --rm -i --network "$NET" --log-driver none --user "$(id -u):$(id -g)" -v "$here/supabase-ca.crt:/ca.crt:ro" -v "$work/data:/data" \
  -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE -e PGSSLROOTCERT \
  --entrypoint psql "$IMAGE" -Xq -v ON_ERROR_STOP=1 <"$work/dump.sql"
[[ -f "$work/data/ok" ]] || exit 1; rm "$work/data/ok"
accounts="$(wc -l <"$work/data/auth.users.jsonl" | tr -d ' ')"
expected="$accounts accounts, $(cat "$work/data/counts")"

step="test restore"; say "2/4 test restore (no network)"
docker run -d --name "$test_db" --network none --log-driver none --tmpfs /var/lib/postgresql/data:size=1g -e POSTGRES_PASSWORD=throwaway "$IMAGE"
sql() { docker exec -i -e PGPASSWORD=throwaway "$test_db" psql -h 127.0.0.1 -U supabase_admin -d postgres -XAtq -v ON_ERROR_STOP=1 "$@"; }
for _ in $(seq 1 60); do sql -c 'select 1' && break; sleep 2; done
sql -c 'create role backup_reader; drop schema if exists public cascade; drop table if exists auth.users cascade' \
  -c 'create table auth.users (id uuid primary key, row json not null); create schema load; create table load.j (j json)' \
  -c "create or replace function auth.jwt() returns jsonb language sql stable as 'select null::jsonb'"
sql -c '\copy load.j from pstdin' <"$work/data/auth.users.jsonl"
sql -c "insert into auth.users select (j->>'id')::uuid, j from load.j"
docker exec -i -e PGPASSWORD=throwaway "$test_db" pg_restore -h 127.0.0.1 -U supabase_admin -d postgres <"$work/data/public.dump" 2>"$work/errors" || true
cat "$work/errors"
errors="$(grep -c 'error:' "$work/errors" || true)"
restored="$(sql -c "select (select count(*) from auth.users)||' accounts, '||$COUNTS_SQL")"
say "  production: $expected"
say "  restored:   $restored ($errors errors)"
[[ "$errors" == 0 && "$restored" == "$expected" && "$accounts" != 0 ]] || exit 1

step="encrypt"; say "3/4 encrypt"
file="$out/syllabus-sync-$stamp.tar.age"
tar -C "$work/data" -cf - . | age -r "$AGE_RECIPIENT" -o "$file"
[[ "$(head -c 21 "$file")" == age-encryption.org/v1 ]] || exit 1
say "4/4 done: $(basename "$file"), $(($(wc -c <"$file") / 1024)) KB"
