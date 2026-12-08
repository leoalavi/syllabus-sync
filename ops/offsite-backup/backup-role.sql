-- NOT APPLIED. Run by scripts/setup-offsite-backup.sh, only when the founder runs it.
-- A login for backups: it can read everything and change nothing.
-- :verifier is a password hash, so the password never reaches the database logs.
-- Undo: drop role backup_reader;
do $$
begin
  if not exists (select from pg_roles where rolname = 'backup_reader') then
    create role backup_reader;
  end if;
end;
$$;
alter role backup_reader with login inherit bypassrls nocreatedb nocreaterole connection limit 3 password ':verifier';
alter role backup_reader set default_transaction_read_only = on;
alter role backup_reader set statement_timeout = '10min';
grant pg_read_all_data to backup_reader;
