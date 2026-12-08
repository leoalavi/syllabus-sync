import type { NextRequest } from 'next/server';
import { ERROR_CODES, jsonError, jsonSuccess } from '@/app/api/_lib/response';
import { logger } from '@/lib/logger';
import { constantTimeCompare } from '@/lib/security/constant-time-compare';
import { recordBackup } from '@/lib/server/backup-monitor';
import { createAdminClient } from '@/lib/supabase/admin';

/** Called by the off-site backup when it has finished (lib/server/backup-monitor.ts). */
export async function POST(request: NextRequest) {
  const secret = process.env.BACKUP_HEARTBEAT_SECRET;
  const header = request.headers.get('authorization');
  if (!secret || !header || !constantTimeCompare(header, `Bearer ${secret}`)) {
    return jsonError('Unauthorized', 401, ERROR_CODES.UNAUTHORIZED);
  }
  const admin = createAdminClient();
  if (!admin) return jsonError('Not configured', 503, ERROR_CODES.EXTERNAL_SERVICE_ERROR);
  try {
    if (await recordBackup(admin)) return jsonSuccess({ recorded: true });
    return jsonError('The daily backup check has stopped', 500, ERROR_CODES.INTERNAL_ERROR);
  } catch (error) {
    logger.error('Backup heartbeat failed', error);
    return jsonError('Could not record', 500, ERROR_CODES.INTERNAL_ERROR);
  }
}
