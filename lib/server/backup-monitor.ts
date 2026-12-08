import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/lib/config';
import { logger } from '@/lib/logger';
import { sendEmail } from '@/lib/services/emailService';

/**
 * Notices when the daily off-site backup stops. GitHub emails about a run that
 * fails, but not about one it never starts, so each good backup reports here
 * and this daily check, on Cloudflare, emails when the reports stop.
 * The backup watches back: if this check stops, the next backup run fails.
 * Off until scripts/setup-offsite-backup.sh sets BACKUP_HEARTBEAT_SECRET.
 */
const LAST_BACKUP = 'backup_last_success';
const LAST_CHECK = 'backup_last_check';
// Daily, plus room for GitHub's delays. Checked about 11 hours after it's due.
const MAX_AGE_HOURS = 30;

async function readHours(admin: SupabaseClient, key: string, now: number): Promise<number | null> {
  const { data, error } = await admin
    .from('app_config')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const at = typeof data?.value === 'string' ? Date.parse(data.value) : Number.NaN;
  return Number.isNaN(at) ? null : (now - at) / 3_600_000;
}

async function write(admin: SupabaseClient, key: string, now: number): Promise<void> {
  const { error } = await admin
    .from('app_config')
    .upsert({ key, value: new Date(now).toISOString() }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
}

/** A backup finished. False when the daily check itself has stopped running. */
export async function recordBackup(admin: SupabaseClient, now = Date.now()): Promise<boolean> {
  await write(admin, LAST_BACKUP, now);
  const hours = await readHours(admin, LAST_CHECK, now);
  return hours === null || hours <= MAX_AGE_HOURS;
}

/** Emails the founder if there's no recent backup. Never throws. */
export async function checkBackup(
  admin: SupabaseClient,
  now = Date.now(),
): Promise<'off' | 'ok' | 'alerted' | 'alert_failed'> {
  if (!process.env.BACKUP_HEARTBEAT_SECRET) return 'off';
  let problem: string | null;
  try {
    const hours = await readHours(admin, LAST_BACKUP, now);
    problem =
      hours === null
        ? 'No off-site backup has ever been reported.'
        : hours > MAX_AGE_HOURS
          ? `The last off-site backup was ${Math.floor(hours)} hours ago. It should run daily.`
          : null;
    await write(admin, LAST_CHECK, now);
  } catch (error) {
    logger.error('Backup check failed', error);
    problem = 'The backup check could not read the database, so the last backup is unknown.';
  }
  if (!problem) return 'ok';
  logger.error('Backup overdue', { problem });
  const sent = await sendEmail({
    to: APP_CONFIG.contactEmail,
    subject: 'Action needed: database backup is overdue',
    content: `${problem}\n\nCheck the runs: https://github.com/leoalavi/syllabus-sync-backups/actions\nGuide: docs/operations/backup-and-recovery.md`,
  });
  return sent.success ? 'alerted' : 'alert_failed';
}
