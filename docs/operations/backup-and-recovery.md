# Backup and recovery

The Supabase plan in use has **no automatic backups**, so backups are taken with `scripts/backup-production-db.sh`.

## Take a backup (weekly, and before any migration)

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
