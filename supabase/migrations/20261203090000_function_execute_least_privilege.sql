-- Function EXECUTE least privilege for the `public` schema (3 Dec 2026).
--
-- Verified read-only on production before writing this: anon could execute
-- 19 SECURITY DEFINER functions (and authenticated 29), including
-- ratelimit_get / ratelimit_set / ratelimit_increment, which have no caller
-- check, so anyone could read, reset or inflate any rate-limit counter. They
-- are unused while Upstash is configured, but become the live limiter if the
-- KV secrets are ever missing. Same model as the review project's
-- 99999999999998_review_function_least_privilege.sql, proven there.
--
--   anon           executes nothing in `public` (signed-out pages call no RPC;
--                  every pre-sign-in path uses the server key).
--   authenticated  only (a) the RPCs the apps call with the user's session,
--                  (b) user-scoped read helpers and the leaderboard, and
--                  (c) any function an RLS policy, view or column default
--                  evaluates as the caller (found automatically).
--   service_role   unchanged.
--
-- Trigger functions need no EXECUTE grant to fire, and SECURITY DEFINER
-- functions call their helpers as the owner, so neither is affected.
-- Future functions created by `postgres` no longer get EXECUTE for anon or
-- authenticated by default: grant it explicitly in the migration that adds a
-- function the browser must call.
--
-- Rollback: supabase/rollbacks/20261203090000_function_execute_least_privilege.down.sql

do $$
declare
  f record;
  keep_for_authenticated text[] := array[
    -- (a) called by Syllabus Sync with the signed-in user's session
    'add_public_event_to_calendar', 'award_xp', 'ensure_my_gamification_profile',
    'get_my_audit_logs', 'log_audit', 'update_streak', 'upsert_unit_with_schedule',
    -- (b) read helpers: get_my_* read only auth.uid()'s rows;
    --     calculate_level / xp_for_level are pure arithmetic.
    --     get_xp_leaderboard is deliberately NOT kept: no app calls it, and it
    --     would return the top 100 students' ids, full names and avatars to
    --     any signed-in user (privacy review, 3 Dec 2026).
    'get_my_profile', 'get_my_activity_summary', 'get_my_deadline_analytics',
    'calculate_level', 'xp_for_level'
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

-- New functions created by migrations (owner postgres) are no longer callable
-- by anon/authenticated until a migration grants it explicitly.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

-- Pin search_path on the remaining SECURITY INVOKER helpers (advisor lint
-- "function_search_path_mutable"); behaviour is unchanged.
do $$
declare f record;
begin
  for f in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and p.proname in ('calculate_level', 'set_updated_at', 'soft_delete',
                        'update_updated_at_column', 'validate_deadline_due_date', 'xp_for_level')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function public.%I(%s) set search_path = public, pg_temp', f.proname, f.args);
  end loop;
end
$$;

-- Fail (and roll the whole migration back) if the result isn't as intended.
do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p')
    and has_function_privilege('anon', p.oid, 'execute');
  if bad is not null then
    raise exception 'least-privilege check failed, anon can execute: %', bad;
  end if;

  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'ratelimit\_%'
    and has_function_privilege('authenticated', p.oid, 'execute');
  if bad is not null then
    raise exception 'least-privilege check failed, authenticated can execute: %', bad;
  end if;

  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname = 'get_xp_leaderboard'
             and has_function_privilege('authenticated', p.oid, 'execute')) then
    raise exception 'least-privilege check failed: get_xp_leaderboard still callable';
  end if;

  select string_agg(x, ', ') into bad
  from unnest(array['add_public_event_to_calendar', 'award_xp', 'ensure_my_gamification_profile',
                    'get_my_audit_logs', 'log_audit', 'update_streak', 'upsert_unit_with_schedule',
                    'is_schedule_member', 'owns_schedule']) x
  where exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x)
    and not exists (
      select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x
        and has_function_privilege('authenticated', p.oid, 'execute'));
  if bad is not null then
    raise exception 'least-privilege check failed, app RPC not callable by authenticated: %', bad;
  end if;
end
$$;
