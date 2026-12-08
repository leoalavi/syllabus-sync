-- Removes the backup login and everything granted to it.
begin;
drop schema if exists backup_export cascade;
-- By name: "to current_user" crashes Supabase's Postgres 17.6.
grant backup_reader to postgres;
drop owned by backup_reader;
drop role backup_reader;
commit;
