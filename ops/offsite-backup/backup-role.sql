-- NOT APPLIED. Run by scripts/setup-offsite-backup.sh, only when the founder runs it.
-- A login that can read what a backup needs and change nothing.
-- :verifier is a password hash, so the password never reaches the database logs.
--
-- Not pg_read_all_data: that also reads sessions, refresh tokens, one-time
-- tokens and the vault, none of which belong in a backup.
-- BYPASSRLS is needed: every table has row-level security, so without it a dump
-- is refused (or worse, silently empty). It widens nothing by itself: it applies
-- only to tables the role has been granted, and it is granted SELECT only.
begin;
do $$
begin
  if not exists (select from pg_roles where rolname = 'backup_reader') then
    create role backup_reader;
  end if;
  if pg_has_role('backup_reader', 'pg_read_all_data', 'member') then
    revoke pg_read_all_data from backup_reader;
  end if;
end;
$$;
alter role backup_reader with login inherit bypassrls nocreatedb nocreaterole noreplication connection limit 3 password ':verifier';
alter role backup_reader set default_transaction_read_only = on;
alter role backup_reader set statement_timeout = '10min';

grant usage on schema public, supabase_migrations to backup_reader;
grant select on all tables in schema public to backup_reader;
grant select on all sequences in schema public to backup_reader;
grant select on all tables in schema supabase_migrations to backup_reader;
alter default privileges for role postgres in schema public grant select on tables to backup_reader;
alter default privileges for role postgres in schema public grant select on sequences to backup_reader;

-- Accounts and file records, through one read-only function with a fixed list.
-- A function rather than views, so Supabase can still alter its own tables.
create schema if not exists backup_export;
revoke all on schema backup_export from public;
grant usage on schema backup_export to backup_reader;
create or replace function backup_export.rows(source text)
returns setof json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if source not in ('auth.users', 'auth.identities', 'auth.mfa_factors', 'storage.buckets', 'storage.objects') then
    raise exception 'not in the backup list';
  end if;
  return query execute 'select to_json(t) from ' || source || ' t';
end;
$$;
revoke all on function backup_export.rows(text) from public;
grant execute on function backup_export.rows(text) to backup_reader;

-- Undo everything above unless the role really is read-only.
do $$
declare
  bad text;
begin
  select string_agg(format('%s on %s', p, c.oid::regclass), ', ') into bad
  from pg_class c, unnest(array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  where c.relnamespace not in (select oid from pg_namespace where nspname like 'pg\_%' or nspname = 'information_schema')
    and c.relkind in ('r','p','v','m','f') and has_table_privilege('backup_reader', c.oid, p)
    and has_schema_privilege('backup_reader', c.relnamespace, 'usage');
  if bad is not null then raise exception 'backup_reader could write: %', bad; end if;

  select string_agg(p.oid::regprocedure::text, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname <> 'pg_catalog' and p.oid <> 'backup_export.rows(text)'::regprocedure
    and has_schema_privilege('backup_reader', n.oid, 'usage') and has_function_privilege('backup_reader', p.oid, 'execute');
  if bad is not null then raise exception 'backup_reader could run privileged functions: %', bad; end if;

  if exists (select from pg_auth_members where member = 'backup_reader'::regrole)
    or exists (select from pg_namespace where nspname !~ '^pg_' and has_schema_privilege('backup_reader', oid, 'create')) then
    raise exception 'backup_reader has more access than intended';
  end if;
end;
$$;
commit;
