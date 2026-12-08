-- Loads the accounts from a decrypted backup into a NEW Supabase project, before
-- the public data. Run as: psql "<new project>" -v ON_ERROR_STOP=1 -f restore-accounts.sql
-- in the folder holding the .jsonl files. Passwords and Google sign-in keep working.
begin;
create temp table incoming (j json);
create function pg_temp.load_rows(target regclass) returns bigint language plpgsql as $$
declare cols text; n bigint;
begin
  -- Columns both sides have; generated ones are filled in by the database.
  select string_agg(quote_ident(attname), ', ') into cols from pg_attribute
  where attrelid = target and attnum > 0 and not attisdropped and attgenerated = ''
    and attname in (select json_object_keys(j) from incoming);
  if cols is null then return 0; end if;
  execute format('insert into %1$s (%2$s) select %2$s from (select (json_populate_record(null::%1$s, j)).* from incoming) r on conflict do nothing', target, cols);
  get diagnostics n = row_count;
  truncate incoming;
  return n;
end $$;
\copy incoming from 'auth.users.jsonl'
select 'accounts: ' || pg_temp.load_rows('auth.users');
\copy incoming from 'auth.identities.jsonl'
select 'sign-in methods: ' || pg_temp.load_rows('auth.identities');
\copy incoming from 'auth.mfa_factors.jsonl'
select 'two-factor devices: ' || pg_temp.load_rows('auth.mfa_factors');
commit;
