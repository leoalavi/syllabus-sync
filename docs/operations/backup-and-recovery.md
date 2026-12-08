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

Each run takes a read-only dump, restores it into a throwaway database to prove it works, encrypts it, and keeps it for 90 days. GitHub holds only the public key, so it can't open a stored backup. **Save the decryption key (Keychain item `syllabus-sync-backup-age`) in a password manager.**

- **A failed run emails the owner. A run GitHub skips doesn't**, so check weekly that the newest one is under two days old:

  ```bash
  gh run list -R leoalavi/syllabus-sync-backups -L 3
  ```

- **If the repository ever becomes public, runs fail on purpose.**
- **To open one:** download it, then decrypt. The result is unencrypted personal data: delete it when done.

  ```bash
  gh run download <run-id> -R leoalavi/syllabus-sync-backups -D restore
  ```

  ```bash
  security find-generic-password -s syllabus-sync-backup-age -w | age -d -i - -o restore/db.dump restore/*/*.age
  ```

- **To restore it** into a new Supabase project: the dump holds Supabase's own `auth` and `storage` tables too, so restore `public` structure and data, then only the **data** of `auth` and `storage`, using `pg_restore`. Not yet rehearsed against a hosted project.
- **To stop:** disable the workflow, then run `drop owned by backup_reader; drop role backup_reader;` on the database.

## Take a backup by hand (before any migration, and weekly until the daily ones are on)

Docker must be running and the Supabase CLI signed in.

```bash
scripts/backup-production-db.sh
```

Then test it. This restores into a throwaway container with no network, and prints row counts to compare with production:

```bash
scripts/backup-production-db.sh verify ~/Documents/Syllabus-Sync-Backups/<folder>
```

Expected: 0 data errors. Three "managed" errors about `handle_new_user…` are normal: those sign-up triggers load before the functions they call.

- **Encryption:** AES-256 as the dump streams; no plaintext reaches the disk. The passphrase is in the macOS Keychain (`syllabus-sync-db-backup`). **Keep a copy in a password manager:** without it, a backup can't be opened.
- **Keep one copy off the Mac** (the files are already encrypted).
- **Delete backups older than 90 days**, so they don't outlast the retention policy.
- **Not included:** profile photos (Storage), Supabase dashboard settings, Edge Function secrets.

First verified restore: 8 December 2026 (all 31 tables, 33 accounts, 0 data errors).

## Restore into a new Supabase project

1. Create the project. Keep registrations closed.
2. Decrypt each file as the script's `decrypt` function does, and pipe it to `psql` in this order: `roles`, `schema`, `data`.
3. Recreate the three `on_auth_user_created…` triggers on `auth.users` (their definitions are in `managed`).
4. Point both Workers at the new project (URL, publishable key, secret key) and deploy.
5. Sign in with an existing account, and check its units and deadlines.

## Roll back a deploy

Versions are recorded in `.audit-2026-11/rollback-before-deploy.txt`.

```bash
npx wrangler versions deploy <version>@100% --name syllabus-sync-production -y
```

A rollback also brings back that version's **secrets**. Don't go back past 8 December 2026, 01:39 UTC (Resend key).
