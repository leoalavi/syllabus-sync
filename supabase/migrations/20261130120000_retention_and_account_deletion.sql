-- Data retention and account deletion (2026-11-30)
--
-- 1. public.cleanup_old_audit_logs(): deletes security/audit log rows older
--    than 90 days, the period stated in the privacy policy. Production never
--    had this function or its audit_settings table (see
--    20260730180000_close_audit_settings_rls_and_unguarded_definers.sql), so
--    audit logs were kept indefinitely. The window is fixed in the function
--    (no settings table to tamper with) and only service_role may call it.
--    It is invoked daily by /api/cron/data-retention (Cloudflare cron 30 3 * * *).
--
-- 2. events.last_modified_by previously had no ON DELETE rule. If a student had
--    edited another student's shared event, deleting the student's account
--    failed with a foreign-key violation. It now becomes NULL instead.
--
-- Additive and idempotent. Creating the function deletes nothing; rows are
-- removed only when the scheduled job runs.

CREATE OR REPLACE FUNCTION public.cleanup_old_audit_logs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted integer := 0;
  v_count integer;
BEGIN
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    DELETE FROM public.audit_logs WHERE created_at < now() - interval '90 days';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted + v_count;
  END IF;

  IF to_regclass('public.auth_audit_logs') IS NOT NULL THEN
    DELETE FROM public.auth_audit_logs WHERE created_at < now() - interval '90 days';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted + v_count;
  END IF;

  RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION public.cleanup_old_audit_logs() IS
  'Deletes audit_logs and auth_audit_logs rows older than 90 days. service_role only; run daily by /api/cron/data-retention.';

REVOKE ALL ON FUNCTION public.cleanup_old_audit_logs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cleanup_old_audit_logs() FROM anon;
REVOKE ALL ON FUNCTION public.cleanup_old_audit_logs() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_audit_logs() TO service_role;

-- Sylla's usage-record cleanup (45 days) already exists; make sure the cron's
-- service_role client may call it and nobody else can.
DO $$
BEGIN
  IF to_regprocedure('public.sylla_cleanup_old_ai_requests()') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.sylla_cleanup_old_ai_requests() FROM PUBLIC';
    EXECUTE 'REVOKE ALL ON FUNCTION public.sylla_cleanup_old_ai_requests() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.sylla_cleanup_old_ai_requests() FROM authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.sylla_cleanup_old_ai_requests() TO service_role';
  END IF;
END;
$$;

-- events.last_modified_by: NO ACTION -> SET NULL
DO $$
DECLARE
  v_constraint text;
BEGIN
  IF to_regclass('public.events') IS NULL THEN
    RETURN;
  END IF;

  SELECT c.conname INTO v_constraint
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
  WHERE c.contype = 'f'
    AND c.conrelid = 'public.events'::regclass
    AND c.confrelid = 'auth.users'::regclass
    AND a.attname = 'last_modified_by';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.events DROP CONSTRAINT %I', v_constraint);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'events' AND column_name = 'last_modified_by'
  ) THEN
    ALTER TABLE public.events
      ADD CONSTRAINT events_last_modified_by_fkey
      FOREIGN KEY (last_modified_by) REFERENCES auth.users (id) ON DELETE SET NULL;
  END IF;
END;
$$;
