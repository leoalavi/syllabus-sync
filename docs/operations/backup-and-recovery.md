# Backup and recovery

The Supabase plan in use has **no automatic backups**, so there are two of our own:

|            | Daily off-site (**not switched on yet**) | By hand                           |
| ---------- | ---------------------------------------- | --------------------------------- |
| Run by     | GitHub Actions, in a private repository  | `scripts/backup-production-db.sh` |
| Use it for | Losing the Mac or the Supabase project   | Just before a migration           |

## Daily off-site backups

Set up once (free; needs the founder, who types "backup" to confirm):

```bash
scripts/setup-offsite-backup.sh
```

Each run takes a read-only dump, restores it into a throwaway database with no network to prove it works, encrypts it, and keeps it for 90 days. GitHub holds only the public key, so it can't open a stored backup. **Save the decryption key (Keychain item `syllabus-sync-backup-age`) in a password manager.**

**If one is missed, you get an email:**

- A run that fails: GitHub emails the owner.
- A run that never happens: each good backup reports to Syllabus Sync, whose daily job emails the contact address when the newest is over 30 hours old.
- If that daily job stops instead, the next backup fails on purpose, so GitHub emails.

Both would have to break at once to go unnoticed. Emails depend on Resend and GitHub notifications.

**What GitHub is trusted with:** GitHub's runner holds the database password and, for a few minutes, the readable dump in memory. That's unavoidable for a dump run there. Its role, `backup_reader`:

- can read only `public`, `supabase_migrations`, and five listed account and storage tables (through one fixed function). It can't read sessions or sign-in tokens;
- can't write, create anything, or run any other privileged function. Setup cancels itself if that isn't true;
- has `BYPASSRLS`, which is necessary: every table limits rows to their owner, so without it the backup would be empty. It affects only tables the role may already read.

Logs show only fixed messages and counts. Error details, which can quote personal data, are encrypted.

**Free allowance:** GitHub Free gives private repositories 500 MB of artifacts and 2,000 minutes a month. Estimate: 90 backups of about 0.6 MB (under 60 MB) and about 120 minutes a month. Check after the first run. With no payment method, GitHub stops runs rather than billing.

### Restore an off-site backup into a new Supabase project

Rehearsed locally, not yet on a hosted project. The decrypted files are personal data: delete them afterwards.

1. Create the project, with registrations closed. Download the backup:

   ```bash
   gh run download <run-id> -R leoalavi/syllabus-sync-backups -D restore
   ```

2. Decrypt it:

   ```bash
   security find-generic-password -s syllabus-sync-backup-age -w | age -d -i - restore/*/syllabus-sync-*.age | tar -xf - -C restore
   ```

3. In `restore/`, load the accounts with `psql "<new project>" -v ON_ERROR_STOP=1 -f ../ops/offsite-backup/restore-accounts.sql`, then the rest with `pg_restore -d "<new project>" --no-owner public.dump`.
4. Run the line in `auth-triggers.txt`, and recreate the policies in `storage-policies.jsonl`.
5. Follow the steps under "Not in any backup" below, then steps 4 and 5 of "Restore into a new Supabase project".

- **To stop:** disable the workflow, then run `ops/offsite-backup/remove-role.sql` on the database.

## Take a backup by hand (before any migration, and weekly until the daily ones are on)

Docker must be running and the Supabase CLI signed in.

```bash
scripts/backup-production-db.sh
```

Then test it. This restores into a throwaway container with no network, and prints row counts to compare with production:

```bash
scripts/backup-production-db.sh verify ~/Documents/Syllabus-Sync-Backups/<folder>
```

Expected: 0 data errors. One "managed" error about `handle_new_user` is normal: the sign-up trigger loads before the function it calls.

- **Encryption:** AES-256 as the dump streams; no plaintext reaches the disk. The passphrase is in the macOS Keychain (`syllabus-sync-db-backup`). **Keep a copy in a password manager:** without it, a backup can't be opened.
- **Keep one copy off the Mac** (the files are already encrypted).
- **Delete backups older than 90 days**, so they don't outlast the retention policy.
- **Not included:** see "Not in any backup".

First verified restore: 8 December 2026 (all 31 tables, 33 accounts, 0 data errors).

## Restore into a new Supabase project

1. Create the project. Keep registrations closed.
2. Decrypt each file as the script's `decrypt` function does, and pipe it to `psql` in this order: `roles`, `schema`, `data`.
3. Recreate the `on_auth_user_created` trigger on `auth.users` (its definition is in `managed`).
4. Point both Workers at the new project (URL, publishable key, secret key) and deploy.
5. Sign in with an existing account, and check its units and deadlines.

## Not in any backup

| What                                          | How to recover it                                                                                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile photos (1 file, 112 KB on 8 December) | Save a copy from Supabase → Storage → `avatars` now and then. Otherwise students upload again; the list of files is in the backup                                                  |
| Storage buckets and policies                  | `storage.buckets.jsonl` and `storage-policies.jsonl` in the off-site backup                                                                                                        |
| Edge Functions                                | Redeploy from the `campus-navigation` repository                                                                                                                                   |
| Edge Function and Worker secrets              | Can't be read back. Issue new ones at each provider (Google, Resend, Transport for NSW). Keep the VAPID key in a password manager: a new one cancels everyone's push notifications |
| Supabase sign-in settings                     | Set again: sign-ups **off**, site URL and redirect addresses, Google sign-in ID and secret, email (SMTP) and templates, password rules                                             |
| Cloudflare domains, Access and scheduled jobs | Jobs and routes are in each `wrangler.jsonc`. DNS and Access (the review wall) are set in the dashboard                                                                            |

## Roll back a deploy

Versions are recorded in `.audit-2026-11/rollback-before-deploy.txt`.

```bash
npx wrangler versions deploy <version>@100% --name syllabus-sync-production -y
```

A rollback also brings back that version's **secrets**. Don't go back past 8 December 2026, 01:39 UTC (Resend key).
