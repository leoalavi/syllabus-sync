-- REVIEW PROJECT ONLY (applied by scripts/review/apply-review-migrations.sh;
-- never part of supabase/migrations, never applied to production).
--
-- Function EXECUTE least privilege (added 2 Dec 2026 after Supabase's security
-- advisor flagged SECURITY DEFINER functions callable by anon/authenticated,
-- a pattern inherited unchanged from the production migration chain).
--
--   anon           no function in `public` is callable. Signed-out pages call
--                  no RPC; every pre-sign-in path uses the server key.
--   authenticated  only (a) the RPCs the apps call with the user's own
--                  session, (b) user-scoped read helpers, and (c) any function
--                  an RLS policy, view or column default evaluates as the
--                  caller (found automatically so nothing breaks silently).
--   service_role   unchanged (server-side only).
--
-- Trigger functions need no EXECUTE grant to fire, and SECURITY DEFINER
-- functions run their inner calls as the owner, so neither is affected.

do $$
declare
  f record;
  keep_for_authenticated text[] := array[
    -- (a) called by Syllabus Sync with the signed-in user's session
    'add_public_event_to_calendar', 'award_xp', 'ensure_my_gamification_profile',
    'get_my_audit_logs', 'log_audit', 'update_streak', 'upsert_unit_with_schedule',
    -- (b) read helpers: the get_my_* functions read only auth.uid()'s rows;
    --     get_xp_leaderboard is the existing aggregate leaderboard feature;
    --     calculate_level / xp_for_level are pure arithmetic
    'get_my_profile', 'get_my_activity_summary', 'get_my_deadline_analytics',
    'calculate_level', 'xp_for_level'
    -- get_xp_leaderboard: not callable (unused; would expose students' names)
  ];
  referenced text;
begin
  -- (c) functions referenced by policies, views and column defaults.
  for referenced in
    select distinct p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (
        exists (
          select 1 from pg_policies pol
          where pol.schemaname = 'public'
            and (coalesce(pol.qual, '') || ' ' || coalesce(pol.with_check, ''))
                ~ ('(^|[^a-z0-9_])' || p.proname || '\s*\(')
        )
        or exists (
          select 1 from pg_views v
          where v.schemaname = 'public'
            and v.definition ~ ('(^|[^a-z0-9_])' || p.proname || '\s*\(')
        )
        or exists (
          select 1 from pg_attrdef d
          join pg_class c on c.oid = d.adrelid
          join pg_namespace cn on cn.oid = c.relnamespace
          where cn.nspname = 'public'
            and pg_get_expr(d.adbin, d.adrelid) ~ ('(^|[^a-z0-9_])' || p.proname || '\s*\(')
        )
      )
  loop
    keep_for_authenticated := keep_for_authenticated || referenced;
  end loop;

  for f in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')
  loop
    execute format('revoke execute on function public.%I(%s) from public, anon', f.proname, f.args);
    if f.proname = any(keep_for_authenticated) then
      execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.args);
    else
      execute format('revoke execute on function public.%I(%s) from authenticated', f.proname, f.args);
    end if;
    execute format('grant execute on function public.%I(%s) to service_role', f.proname, f.args);
  end loop;
end
$$;

-- Fail loudly if anything is still callable without signing in.
do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p')
    and has_function_privilege('anon', p.oid, 'execute');
  if bad is not null then
    raise exception 'function least-privilege check failed, anon can execute: %', bad;
  end if;
end
$$;
