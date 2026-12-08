-- NOT APPLIED. Needs the founder's approval. Kept outside supabase/migrations so
-- no `db push` can pick it up by accident. Steps: supabase/pending/README.md
--
-- Production runs three triggers for every new account. All three write the
-- profile, so each sign-up writes it three times, and the third ("_safe") can't
-- protect anything: if the first fails, the sign-up has already failed.
-- This leaves one trigger and one function with the same result:
--   * the profile is required: if it can't be created, neither is the account;
--   * the XP record is optional: a failure only logs a warning.
-- One fix: a blank name falls back to Google's `name`, then the email prefix.
begin;
-- Give up rather than hold up sign-ins waiting for a lock on auth.users.
set local lock_timeout = '5s';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  begin
    insert into public.gamification_profiles (user_id)
    values (new.id)
    on conflict (user_id) do nothing;
  exception when others then
    raise warning 'handle_new_user: no XP record for %: %', new.id, sqlstate;
  end;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_safe on auth.users;
drop trigger if exists on_auth_user_created_profile on auth.users;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop function if exists public.handle_new_user_safe();
drop function if exists public.handle_new_user_profile();

-- Fail, and undo everything above, unless exactly one is left.
do $$
begin
  if (select count(*) from pg_trigger
      where tgrelid = 'auth.users'::regclass and not tgisinternal
        and tgname like 'on_auth_user_created%') <> 1 then
    raise exception 'expected exactly one sign-up trigger';
  end if;
end;
$$;
commit;
