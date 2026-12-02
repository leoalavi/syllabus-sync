-- REVIEW PROJECT ONLY (applied last by scripts/review/apply-review-migrations.sh;
-- never part of supabase/migrations, never applied to production).
--
-- Replaces the blanket table grants of the classic Supabase defaults with
-- least privilege derived from the RLS policies themselves:
--   * anon / authenticated may use a command on a table ONLY if an RLS policy
--     exists for that role (or PUBLIC) and command; anon only from policies
--     written explicitly TO anon; deny-only (false) policies grant nothing; SELECT is added wherever a
--     role has any policy, because UPDATE/DELETE filters need it (rows are
--     still limited by the policies). No policy: no access at all.
--   * TRUNCATE, REFERENCES, TRIGGER and MAINTAIN are revoked from every API
--     role (TRUNCATE ignores RLS).
--   * service_role (server-side only, bypasses RLS) keeps SELECT/INSERT/
--     UPDATE/DELETE and sequence usage, nothing more.
--   * Views keep the read access the migrations gave them only where the
--     underlying tables are readable by that role.
--   * Default privileges go back to "no automatic grants", matching the
--     project setting, so any later table starts with no API access.
-- Function EXECUTE grants are left exactly as the migrations set them (the
-- SECURITY DEFINER hardening migrations already restrict them explicitly).

do $$
declare
  t record;
  p record;
  privs text;
  role_name text;
begin
  -- 1. Strip all table/view privileges from the API roles.
  for t in
    select c.oid, c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
  loop
    execute format('revoke all on public.%I from anon, authenticated, service_role', t.relname);
  end loop;

  -- 2. service_role: plain DML on tables, read on views.
  for t in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    if t.relkind in ('r', 'p') then
      execute format('grant select, insert, update, delete on public.%I to service_role', t.relname);
    else
      execute format('grant select on public.%I to service_role', t.relname);
    end if;
  end loop;

  -- 3. anon / authenticated: exactly what their RLS policies allow.
  for p in
    select pol.tablename, r.role_name,
           array_agg(distinct pol.cmd) as cmds
    from pg_policies pol
    cross join lateral (
      select unnest(case when 'public' = any(pol.roles) then array['anon', 'authenticated']
                         else pol.roles::text[] end) as role_name
    ) r
    where pol.schemaname = 'public' and r.role_name in ('anon', 'authenticated')
      -- Signed-out visitors get access only from policies written explicitly
      -- TO anon. PUBLIC policies here all depend on a signed-in user
      -- (auth.uid() directly or via helpers such as owns_schedule()).
      and (r.role_name <> 'anon' or 'anon' = any(pol.roles))
      -- Deny-only policies (USING false / WITH CHECK false) grant nothing.
      and not (coalesce(pol.qual, 'false') = 'false' and coalesce(pol.with_check, 'false') = 'false')
    group by pol.tablename, r.role_name
  loop
    privs := 'select';
    if 'ALL' = any(p.cmds) then
      privs := 'select, insert, update, delete';
    else
      if 'INSERT' = any(p.cmds) then privs := privs || ', insert'; end if;
      if 'UPDATE' = any(p.cmds) then privs := privs || ', update'; end if;
      if 'DELETE' = any(p.cmds) then privs := privs || ', delete'; end if;
    end if;
    execute format('grant %s on public.%I to %I', privs, p.tablename, p.role_name);
  end loop;

  -- 4. Views: SELECT for a role only if every table the view reads is
  --    readable by that role (security_invoker views apply the caller's RLS).
  for t in
    select c.oid, c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
  loop
    foreach role_name in array array['anon', 'authenticated'] loop
      if not exists (
        select 1
        from pg_depend d
        join pg_rewrite rw on rw.oid = d.objid
        join pg_class src on src.oid = d.refobjid
        join pg_namespace sn on sn.oid = src.relnamespace
        where rw.ev_class = t.oid and src.oid <> t.oid and src.relkind in ('r', 'p', 'v')
          and not has_table_privilege(role_name, src.oid, 'select')
      ) and exists (
        select 1 from pg_depend d join pg_rewrite rw on rw.oid = d.objid
        where rw.ev_class = t.oid and d.refobjid <> t.oid
      ) then
        execute format('grant select on public.%I to %I', t.relname, role_name);
      end if;
    end loop;
  end loop;
end
$$;

-- 5. Sequences: service_role only (tables use uuid keys; grant to
--    authenticated only where an insertable table needs one).
revoke all on all sequences in schema public from anon, authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;
do $$
declare s record;
begin
  for s in
    select seq.relname as seqname, tbl.relname as tblname
    from pg_class seq
    join pg_depend d on d.objid = seq.oid and d.deptype in ('a', 'i')
    join pg_class tbl on tbl.oid = d.refobjid
    join pg_namespace n on n.oid = seq.relnamespace
    where seq.relkind = 'S' and n.nspname = 'public'
  loop
    if has_table_privilege('authenticated', format('public.%I', s.tblname), 'insert') then
      execute format('grant usage on sequence public.%I to authenticated', s.seqname);
    end if;
  end loop;
end
$$;

-- 6. Back to the project setting: no automatic grants for new objects.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated, service_role;

-- 7. Fail loudly if anything is left wider than intended.
do $$
declare bad text;
begin
  select string_agg(format('%s:%s:%s', table_name, grantee, privilege_type), ', ') into bad
  from information_schema.role_table_grants
  where table_schema = 'public'
    and grantee in ('anon', 'authenticated', 'service_role')
    and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER');
  if bad is not null then
    raise exception 'least-privilege check failed, unexpected grants: %', bad;
  end if;
end
$$;
