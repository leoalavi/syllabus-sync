-- Sylla live AI: per-student consent, and the kill switch (off).
-- Additive only. Live AI stays off: the switch below is false, and the
-- deployment is separately in preview mode (Sylla/docs/live-ai-requirements.md).
--
-- Consent is written by Sylla's server for the session's own user. Students
-- have no direct access, so a row can't be forged for someone else. Deleting an
-- account deletes its row.
create table if not exists public.sylla_ai_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version text not null check (length(version) <= 32),
  confirmed_at timestamptz not null default now()
);

comment on table public.sylla_ai_consents is
  'Student confirmed they are 18+ and accepted the live AI notice of this version.';

alter table public.sylla_ai_consents enable row level security;
revoke all on public.sylla_ai_consents from anon, authenticated;
grant select, insert, update, delete on public.sylla_ai_consents to service_role;

-- Kill switch. To stop live AI at once, with no deploy:
--   update public.app_config set value = 'false' where key = 'sylla_live_ai';
insert into public.app_config (key, value, description)
values ('sylla_live_ai', 'false'::jsonb, 'Sylla live AI master switch')
on conflict (key) do nothing;
