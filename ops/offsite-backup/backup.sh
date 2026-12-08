#!/usr/bin/env bash
# Dump production, prove the dump restores, encrypt it. Used by backup.yml and
# by scripts/test-offsite-backup.sh in the Syllabus Sync repository.
#
# Needs PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE, and AGE_RECIPIENT (a public
# key: it can lock a backup, never open one). Prints counts, never row values.
set -euo pipefail
umask 077
: "${PGHOST:?}" "${PGPASSWORD:?}" "${AGE_RECIPIENT:?}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE="${PGSSLMODE:-verify-full}" PGSSLROOTCERT=/ca.crt
IMAGE="${IMAGE:-public.ecr.aws/supabase/postgres:17.12.0.006}"
NET="${DUMP_NETWORK:-host}"
here="$(cd "$(dirname "$0")" && pwd)"
out="${OUT_DIR:-$PWD/out}"; mkdir -p "$out"
# In memory where the system allows, so plaintext isn't written to a disk.
shm="${WORK_PARENT:-}"; [[ -n "$shm" ]] || { [[ -d /dev/shm ]] && shm=/dev/shm || shm="${TMPDIR:-/tmp}"; }
work="$(mktemp -d "$shm/backup.XXXXXX")"
test_db="restore-test-$$"
trap 'docker rm -f "$test_db" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

pg() { docker run --rm -i --network "$NET" -v "$here/supabase-ca.crt:/ca.crt:ro" \
  -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE -e PGSSLROOTCERT \
  --entrypoint "$1" "$IMAGE" "${@:2}"; }

COUNTS="select (select count(*) from auth.users)||' accounts, '||(select count(*) from public.profiles)||' profiles, '||(select count(*) from pg_tables where schemaname='public')||' tables, '||(select count(*) from pg_policies where schemaname='public')||' policies'"

echo "1/4 dump"
before="$(pg psql -XAtq -c "$COUNTS")"
pg pg_dump -Fc --lock-wait-timeout=60s -n public -n auth -n storage -n supabase_migrations >"$work/db.dump"
after="$(pg psql -XAtq -c "$COUNTS")"

echo "2/4 test restore (no network)"
docker run -d --name "$test_db" --network none -e POSTGRES_PASSWORD=throwaway "$IMAGE" >/dev/null
sql() { docker exec -i -e PGPASSWORD=throwaway "$test_db" psql -h 127.0.0.1 -U supabase_admin -d postgres -XAtq "$@"; }
for _ in $(seq 1 60); do sql -c 'select 1' >/dev/null 2>&1 && break; sleep 2; done
sql -c 'drop schema if exists auth cascade; drop schema if exists storage cascade; drop schema if exists public cascade' >/dev/null 2>&1
docker exec -i -e PGPASSWORD=throwaway "$test_db" pg_restore -h 127.0.0.1 -U supabase_admin -d postgres <"$work/db.dump" 2>"$work/errors" || true
errors="$(grep -c 'error:' "$work/errors" || true)"
restored="$(sql -c "$COUNTS")"
echo "  production: $before"
echo "  restored:   $restored ($errors errors)"
# Error class only: details can hold row values.
grep 'error:' "$work/errors" | sed -E 's/^.*ERROR: */  /; s/\(.*\)//' | sort | uniq -c | head -5 || true
[[ "$errors" == 0 ]] || { echo "FAILED: the dump did not restore cleanly" >&2; exit 1; }
# Either count is right: someone may have signed up during the dump.
[[ "$restored" == "$before" || "$restored" == "$after" ]] || { echo "FAILED: the restored counts differ" >&2; exit 1; }
[[ "$restored" != 0\ accounts* ]] || { echo "FAILED: no accounts in the dump" >&2; exit 1; }

echo "3/4 encrypt"
file="$out/syllabus-sync-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
age -r "$AGE_RECIPIENT" -o "$file" "$work/db.dump"

echo "4/4 done: $(basename "$file"), $(($(wc -c <"$file") / 1024)) KB"
