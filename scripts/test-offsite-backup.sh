#!/usr/bin/env bash
# Tests the off-site backup end to end against the LOCAL database only: the
# read-only login, the dump, the test restore, encryption and decryption.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
DB=supabase_db_syllabus-sync
tmp="$(mktemp -d)"
# As `postgres`: the non-superuser role production changes run as.
sql() { docker exec -i "$DB" psql -U postgres -v ON_ERROR_STOP=1 -XAtq "$@"; }
trap 'rm -rf "$tmp"; sql -c "delete from auth.users where email=\$\$backup-test@local.test\$\$" -c "drop owned by backup_reader" -c "drop role backup_reader" >/dev/null 2>&1 || true' EXIT
check() { if [[ "$2" == "$3" ]]; then echo "PASS $1"; else echo "FAIL $1: got '$2'"; exit 1; fi; }

password="$(openssl rand -hex 32)"
PASSWORD="$password" python3 -I - >"$tmp/verifier" < <(sed -n "/<<'PY'/,/^PY\$/p" scripts/setup-offsite-backup.sh | sed '1d;$d')
python3 -I -c 'import sys; print(open(sys.argv[1]).read().replace(":verifier is", "the verifier is").replace(":verifier", open(sys.argv[2]).read()))' ops/offsite-backup/backup-role.sql "$tmp/verifier" >"$tmp/role.sql"
sql <"$tmp/role.sql" >/dev/null; sql <"$tmp/role.sql" >/dev/null
sql -c "insert into auth.users (id, instance_id, aud, role, email) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'backup-test@local.test') on conflict do nothing" >/dev/null

reader() { docker exec -e PGPASSWORD="$password" "$DB" psql -h "$ip" -U backup_reader -d postgres -XAtq -c "$1" 2>&1 || true; }
ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$DB")"
check "reads every profile" "$(reader 'select count(*)>0 from public.profiles')" t
for q in "delete from public.profiles" "set default_transaction_read_only=off; delete from public.profiles" "set default_transaction_read_only=off; create table public.x()" "set default_transaction_read_only=off; update auth.users set email='x'" "set default_transaction_read_only=off; set role service_role"; do
  [[ "$(reader "$q")" == *ERROR* ]] && echo "PASS refused: $q" || { echo "FAIL allowed: $q"; exit 1; }
done
check "wrong password refused" "$(docker exec -e PGPASSWORD=wrong "$DB" psql -h "$ip" -U backup_reader -d postgres -XAtqc 'select 1' 2>&1 | grep -c 'authentication failed')" 1

age-keygen -o "$tmp/key" 2>/dev/null
export OUT_DIR="$tmp/out" AGE_RECIPIENT; AGE_RECIPIENT="$(age-keygen -y "$tmp/key")"
backup() { PGHOST=127.0.0.1 PGPORT="${port:-5432}" PGUSER=backup_reader PGPASSWORD="$password" PGDATABASE=postgres PGSSLMODE=disable DUMP_NETWORK="container:$DB" ops/offsite-backup/backup.sh; }
backup
file="$(ls "$tmp"/out/*.age)"
check "file is encrypted" "$(head -c 21 "$file")" "age-encryption.org/v1"
check "no readable data inside" "$(grep -ac 'backup-test@local.test' "$file" || true)" 0
age -d -i "$tmp/key" -o "$tmp/db.dump" "$file"
check "decrypts to a database dump" "$(head -c 5 "$tmp/db.dump")" PGDMP
age-keygen -o "$tmp/other" 2>/dev/null
age -d -i "$tmp/other" "$file" >/dev/null 2>&1 && { echo "FAIL opened with the wrong key"; exit 1; } || echo "PASS another key can't open it"
printf 'x' | dd of="$file" bs=1 seek=2000 conv=notrunc 2>/dev/null
age -d -i "$tmp/key" "$file" >/dev/null 2>&1 && { echo "FAIL tampering not noticed"; exit 1; } || echo "PASS a tampered file is refused"
port=1 backup >/dev/null 2>&1 && { echo "FAIL a failed dump passed"; exit 1; } || echo "PASS a failed dump fails the run"
echo "All passed."
