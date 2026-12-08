#!/usr/bin/env bash
# Tests the consolidate_signup_triggers migration against the LOCAL database
# only (npx supabase start). Runs the same sign-ups before the change, after it,
# after running it twice, and after undoing it. Leaves the local database with the migration applied.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=supabase_db_syllabus-sync
UP=supabase/migrations/20261208060000_consolidate_signup_triggers.sql
DOWN=supabase/rollbacks/20261208060000_consolidate_signup_triggers.down.sql
docker inspect "$DB" >/dev/null 2>&1 || { echo "Start the local database first: npx supabase start" >&2; exit 1; }
# As `postgres`: the non-superuser role that runs migrations in production.
run() { docker exec -i "$DB" psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
failed=0
check() { if [[ "$2" == "$3" ]]; then echo "  PASS $1"; else echo "  FAIL $1: got '$2', expected '$3'"; failed=1; fi; }

# Adds an auth user, prints "profiles|name|xp rows", and rolls back.
signup() { # email metadata
  run -v email="$1" -v meta="$2" <<'SQL'
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-4000-8000-0000000000aa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', :'email', :'meta'::jsonb);
select (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000aa')
  ||'|'|| coalesce((select full_name from public.profiles where id = '00000000-0000-4000-8000-0000000000aa'), '(none)')
  ||'|'|| (select count(*) from public.gamification_profiles where user_id = '00000000-0000-4000-8000-0000000000aa');
rollback;
SQL
}

# Same, with a table broken first. Prints the result, or "blocked".
broken() { # table
  { run 2>/dev/null <<SQL
begin;
alter table public.$1 add constraint test_break check (false) not valid;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-4000-8000-0000000000aa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@local.test', '{}');
select 'allowed';
rollback;
SQL
  } || echo blocked
}

suite() { # label trigger-count blank-name-result
  echo "$1"
  check "trigger count" "$(run -c "select count(*) from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal")" "$2"
  check "email sign-up with a name" "$(signup a@local.test '{"full_name":"Ada Student"}')" "1|Ada Student|1"
  check "no name: uses the email prefix" "$(signup noname@local.test '{}')" "1|noname|1"
  check "blank name" "$(signup blank@local.test '{"full_name":"  ","name":"From Google"}')" "$3"
  check "quotes and emoji in the name" "$(signup q@local.test '{"full_name":"O'"'"'Brien; drop table 🎓"}')" "1|O'Brien; drop table 🎓|1"
  check "a broken profile table blocks the account" "$(broken profiles)" "blocked"
  check "a broken XP table doesn't" "$(broken gamification_profiles)" "allowed"
  check "students can't call the functions" "$(run -c "select bool_or(has_function_privilege(r, p.oid, 'execute')) from pg_proc p, unnest(array['anon','authenticated']) r where p.proname like 'handle_new_user%'")" "f"
}

run <"$DOWN"
suite "Before" 3 "1|  |1"
run <"$UP"
suite "After" 1 "1|From Google|1"
run <"$UP" 2>/dev/null
suite "After running it twice" 1 "1|From Google|1"

echo "Real sign-ups through the Auth service"
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
case "$API_URL" in http://127.0.0.1:*|http://localhost:*) ;; *) echo "refusing: not local" >&2; exit 1 ;; esac
auth() { curl -s -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'content-type: application/json' "$@"; }
ids=()
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
for i in $(seq 1 20); do
  auth -X POST "$API_URL/auth/v1/admin/users" -o "$tmp/$i" \
    -d "{\"email\":\"trigger-test-$i@local.test\",\"email_confirm\":true,\"user_metadata\":{\"full_name\":\"Test $i\"}}" &
done
wait
check "20 at the same time: profiles" "$(run -c "select count(*) from public.profiles where email like 'trigger-test-%@local.test' and full_name like 'Test %'")" "20"
check "20 at the same time: XP records" "$(run -c "select count(*) from public.gamification_profiles g join public.profiles p on p.id=g.user_id where p.email like 'trigger-test-%@local.test'")" "20"
for id in $(run -c "select id from auth.users where email like 'trigger-test-%@local.test'"); do
  auth -X DELETE "$API_URL/auth/v1/admin/users/$id" -o /dev/null
done
check "deleting the accounts removes everything" "$(run -c "select (select count(*) from auth.users where email like 'trigger-test-%') + (select count(*) from public.profiles where email like 'trigger-test-%')")" "0"

run <"$DOWN"
suite "Undone" 3 "1|  |1"
run <"$UP"
[[ $failed == 0 ]] && echo "All passed." || { echo "FAILED" >&2; exit 1; }
