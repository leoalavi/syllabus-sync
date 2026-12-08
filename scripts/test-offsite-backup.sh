#!/usr/bin/env bash
# Tests the off-site backup end to end against the LOCAL database only: the
# read-only login, the dump, the test restore, encryption, decryption, restoring
# accounts, and that a failure can't print personal data.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
DB=supabase_db_syllabus-sync
EMAIL=backup-test@local.test
tmp="$(mktemp -d)"
# As `postgres`: the non-superuser role production changes run as.
sql() { docker exec -i "$DB" psql -U postgres -v ON_ERROR_STOP=1 -XAtq "$@"; }
cleanup() {
  rm -rf "$tmp"
  sql -c "delete from auth.users where email='$EMAIL'" -c "alter table public.profiles drop constraint if exists test_break" -c "drop function if exists public.test_definer()" >/dev/null 2>&1 || true
  sql <ops/offsite-backup/remove-role.sql >/dev/null 2>&1 || true
  docker exec "$DB" rm -rf /tmp/restore-test
}
trap cleanup EXIT
check() { if [[ "$2" == "$3" ]]; then echo "PASS $1"; else echo "FAIL $1: got '$2'"; exit 1; fi; }
refused() { if [[ "$2" == *ERROR* ]]; then echo "PASS refused: $1"; else echo "FAIL allowed: $1"; exit 1; fi; }

password="$(openssl rand -hex 32)"
PASSWORD="$password" python3 -I - >"$tmp/verifier" < <(sed -n "/<<'PY'/,/^PY\$/p" scripts/setup-offsite-backup.sh | sed '1d;$d')
python3 -I -c 'import sys; print(open(sys.argv[1]).read().replace(":verifier is", "the verifier is").replace(":verifier", open(sys.argv[2]).read()))' ops/offsite-backup/backup-role.sql "$tmp/verifier" >"$tmp/role.sql"

# Local databases may grant more than production; a too-broad role must be undone.
sql -c "create function public.test_definer() returns void language sql security definer as 'select 1'; grant execute on function public.test_definer() to public"
refused "setting up while a privileged function is open to everyone" "$(sql <"$tmp/role.sql" 2>&1 || true)"
check "and nothing was left behind" "$(sql -c "select count(*) from pg_roles where rolname='backup_reader'")" 0
sql -c "drop function public.test_definer()"
sql <"$tmp/role.sql" >/dev/null; sql <"$tmp/role.sql" >/dev/null
sql -c "insert into auth.users (id, instance_id, aud, role, email, encrypted_password) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '$EMAIL', 'hash-kept')"
before="$(sql -c "select to_jsonb(u) from auth.users u where email='$EMAIL'")"

ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$DB")"
reader() { docker exec -e PGPASSWORD="$password" "$DB" psql -h "$ip" -U backup_reader -d postgres -XAtq -c "$1" 2>&1 || true; }
check "reads every profile" "$(reader 'select count(*)>0 from public.profiles')" t
check "reads accounts through the export" "$(reader "select count(*)>0 from backup_export.rows('auth.users')")" t
W="set default_transaction_read_only=off;"
for q in "$W delete from public.profiles" "$W create table public.x()" "$W update auth.users set email='x'" "$W set role service_role" \
  "select * from auth.users" "select * from auth.sessions" "select * from auth.refresh_tokens" "select * from vault.secrets" "select * from storage.objects" \
  "select * from backup_export.rows('auth.sessions')" "select * from backup_export.rows('auth.users; delete from public.profiles')" \
  "$W select public.ratelimit_increment('x', 1000)" "$W select public.sylla_cleanup_old_ai_requests()" "$W select public.cleanup_old_audit_logs()"; do
  refused "$q" "$(reader "$q")"
done
check "wrong password refused" "$(docker exec -e PGPASSWORD=wrong "$DB" psql -h "$ip" -U backup_reader -d postgres -XAtqc 'select 1' 2>&1 | grep -c 'authentication failed')" 1

age-keygen -o "$tmp/key" 2>/dev/null
export OUT_DIR="$tmp/out" AGE_RECIPIENT; AGE_RECIPIENT="$(age-keygen -y "$tmp/key")"
backup() { PGHOST=127.0.0.1 PGPORT="${port:-5432}" PGUSER=backup_reader PGPASSWORD="$password" PGDATABASE=postgres PGSSLMODE=disable DUMP_NETWORK="container:$DB" ops/offsite-backup/backup.sh; }
backup || { age -d -i "$tmp/key" "$tmp"/out/error*.age | grep -v "^ *Command was" | sort | uniq -c | sort -rn | head -30; exit 1; }
file="$(ls "$tmp"/out/*.tar.age)"
check "file is encrypted" "$(head -c 21 "$file")" "age-encryption.org/v1"
check "no readable data inside" "$(grep -ac "$EMAIL" "$file" || true)" 0
mkdir "$tmp/restore"; age -d -i "$tmp/key" "$file" | tar -C "$tmp/restore" -xf -
check "decrypts to a database dump" "$(head -c 5 "$tmp/restore/public.dump")" PGDMP
check "no sessions or sign-in tokens in it" "$(find "$tmp/restore" | grep -cE 'session|token' || true)" 0

# Restore the accounts file into Supabase's own table.
sql -c "delete from auth.users where email='$EMAIL'"
docker exec "$DB" mkdir -p /tmp/restore-test
COPYFILE_DISABLE=1 tar --no-xattrs -C "$tmp/restore" -cf - . | docker exec -i "$DB" tar -C /tmp/restore-test --no-same-owner -xf -
docker exec "$DB" chmod -R a+rX /tmp/restore-test
docker exec -i -w /tmp/restore-test "$DB" psql -U postgres -v ON_ERROR_STOP=1 -XAtq <ops/offsite-backup/restore-accounts.sql >/dev/null
check "the restored account is identical" "$(sql -c "select to_jsonb(u) from auth.users u where email='$EMAIL'")" "$before"

age-keygen -o "$tmp/other" 2>/dev/null
age -d -i "$tmp/other" "$file" >/dev/null 2>&1 && { echo "FAIL opened with the wrong key"; exit 1; } || echo "PASS another key can't open it"
printf 'x' | dd of="$file" bs=1 seek=2000 conv=notrunc 2>/dev/null
age -d -i "$tmp/key" "$file" >/dev/null 2>&1 && { echo "FAIL tampering not noticed"; exit 1; } || echo "PASS a tampered file is refused"
port=1 backup >/dev/null 2>&1 && { echo "FAIL a failed dump passed"; exit 1; } || echo "PASS a failed dump fails the run"

# A rule the restored copy breaks, so Postgres complains and quotes the row.
rm -rf "$tmp/out"
sql -c "alter table public.profiles add constraint test_break check (pg_postmaster_start_time() < '$(date -u +%Y-%m-%dT%H:%M:%SZ)')"
if backup >"$tmp/public.log" 2>&1; then echo "FAIL a bad restore passed"; exit 1; else echo "PASS a bad restore fails the run"; fi
check "the visible log has no personal data" "$(grep -cE "$EMAIL|Failing row|DETAIL|ERROR" "$tmp/public.log" || true)" 0
check "only an encrypted error log is left" "$(ls "$tmp/out" | sed -E 's/[0-9TZ]{16}/X/')" "error-X.log.age"
[[ "$(age -d -i "$tmp/key" "$tmp"/out/error*.age | grep -c "$EMAIL")" -gt 0 ]] && echo "PASS the details are in the encrypted log" || { echo "FAIL the test didn't provoke a row value"; exit 1; }
sql -c "delete from auth.users where email='$EMAIL'" -c "alter table public.profiles drop constraint test_break"
sql <ops/offsite-backup/remove-role.sql 2>/dev/null
check "the login can be removed cleanly" "$(sql -c "select count(*) from pg_roles where rolname='backup_reader'")" 0
echo "All passed."
