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

const LAST_DISPATCH = 'backup_last_dispatch';
// The workflow backs up when its newest good backup is over 20 hours old.
const DISPATCH_AFTER_HOURS = 22;
// One request per gap, so a failing run isn't retried every 10 minutes.
const DISPATCH_EVERY_HOURS = 6;
const BACKUP_WORKFLOW =
  'https://api.github.com/repos/leoalavi/syllabus-sync-backups/actions/workflows/backup.yml/dispatches';

/**
 * GitHub runs scheduled workflows best-effort and skipped most of the hourly
 * backup slots, so the 10-minute cron starts the backup itself when the last
 * good one is over 22 hours old. The workflow still decides (only_if_due) and
 * runs one at a time, so a run GitHub did start is never duplicated. Needs
 * BACKUP_DISPATCH_TOKEN: a fine-grained token for that one repository with
 * only Actions read and write. Only the HTTP status is ever logged.
 * Never throws; the daily check above still emails if backups stop.
 */
export async function dispatchOverdueBackup(
  admin: SupabaseClient,
  now = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<'off' | 'fresh' | 'waiting' | 'dispatched' | 'failed'> {
  const token = process.env.BACKUP_DISPATCH_TOKEN;
  if (!token) return 'off';
  try {
    const age = await readHours(admin, LAST_BACKUP, now);
    if (age !== null && age < DISPATCH_AFTER_HOURS) return 'fresh';
    const since = await readHours(admin, LAST_DISPATCH, now);
    if (since !== null && since < DISPATCH_EVERY_HOURS) return 'waiting';
    await write(admin, LAST_DISPATCH, now);
    const response = await fetchImpl(BACKUP_WORKFLOW, {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        'user-agent': 'syllabus-sync-backup-dispatch',
      },
      body: JSON.stringify({ ref: 'main', inputs: { only_if_due: 'true' } }),
    });
    if (response.status === 204) {
      logger.info('Backup dispatched', { lastBackupHours: age === null ? null : Math.floor(age) });
      return 'dispatched';
    }
    logger.error('Backup dispatch refused', { status: response.status });
  } catch (error) {
    logger.error('Backup dispatch failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
  }
  return 'failed';
}
