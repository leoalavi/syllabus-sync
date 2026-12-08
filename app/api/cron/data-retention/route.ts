import { NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { jsonSuccess, jsonError, ERROR_CODES } from '@/app/api/_lib/response';
import { logger } from '@/lib/logger';
import { constantTimeCompare } from '@/lib/security/constant-time-compare';
import { checkBackup } from '@/lib/server/backup-monitor';

/**
 * Cron endpoint: applies the data-retention periods stated in the privacy
 * policy.
 *
 * - Security/audit logs (IP address, browser details, account email): 90 days,
 *   via public.cleanup_old_audit_logs()
 *   (supabase/migrations/20261130120000_retention_and_account_deletion.sql).
 * - Sylla usage records (counts, status, salted IP hash; never chat text):
 *   45 days, via public.sylla_cleanup_old_ai_requests().
 * - Expired passkey sign-in challenges (5-minute lifetime): deleted daily.
 *
 * Each job runs independently: a missing function (for example before the
 * retention migration is applied) is reported and does not stop the others.
 * Protected by CRON_SECRET, like the other cron routes.
 */
const JOBS = ['cleanup_old_audit_logs', 'sylla_cleanup_old_ai_requests'] as const;

// Expired passkey (WebAuthn) challenges are deleted with a direct query rather
// than public.cleanup_expired_webauthn_challenges(): that function was never
// created in production, while the table and its expires_at index exist there.
const EXPIRED_CHALLENGES_JOB = 'expired_webauthn_challenges';

type JobResult = {
  job: (typeof JOBS)[number] | typeof EXPIRED_CHALLENGES_JOB;
  deletedCount: number | null;
  ok: boolean;
};

async function handleRetention(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!cronSecret || !authHeader || !constantTimeCompare(authHeader, `Bearer ${cronSecret}`)) {
    return jsonError('Unauthorized', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return jsonError('Not configured', 503, ERROR_CODES.EXTERNAL_SERVICE_ERROR);
  }

  // Here because the Workers Free plan's five cron triggers are all in use.
  const backup = await checkBackup(adminClient);

  const results: JobResult[] = [];
  for (const job of JOBS) {
    try {
      const { data, error } = await adminClient.rpc(job);
      if (error) {
        logger.error('Data retention job failed', { job, code: error.code, error: error.message });
        results.push({ job, deletedCount: null, ok: false });
        continue;
      }
      const deletedCount = typeof data === 'number' ? data : 0;
      logger.info('Data retention job completed', { job, deletedCount });
      results.push({ job, deletedCount, ok: true });
    } catch (error) {
      logger.error('Data retention job error', { job, error });
      results.push({ job, deletedCount: null, ok: false });
    }
  }

  try {
    const { count, error } = await adminClient
      .from('webauthn_challenges')
      .delete({ count: 'exact' })
      .lt('expires_at', new Date().toISOString());
    if (error) {
      logger.error('Data retention job failed', {
        job: EXPIRED_CHALLENGES_JOB,
        code: error.code,
        error: error.message,
      });
      results.push({ job: EXPIRED_CHALLENGES_JOB, deletedCount: null, ok: false });
    } else {
      logger.info('Data retention job completed', {
        job: EXPIRED_CHALLENGES_JOB,
        deletedCount: count ?? 0,
      });
      results.push({ job: EXPIRED_CHALLENGES_JOB, deletedCount: count ?? 0, ok: true });
    }
  } catch (error) {
    logger.error('Data retention job error', { job: EXPIRED_CHALLENGES_JOB, error });
    results.push({ job: EXPIRED_CHALLENGES_JOB, deletedCount: null, ok: false });
  }

  if (results.every((r) => !r.ok)) {
    return jsonError('Retention jobs failed', 500, ERROR_CODES.INTERNAL_ERROR, { results });
  }
  return jsonSuccess({ results, backup });
}

export const GET = handleRetention;
export const POST = handleRetention;
