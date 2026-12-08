# Database changes waiting for approval

Nothing here is applied, and `supabase db push` doesn't read this folder.

## Consolidate the sign-up triggers (`20261208060000`)

Replaces three overlapping triggers on `auth.users` with one. Test it locally first (`npx supabase start`):

```bash
scripts/test-signup-triggers.sh
```

After approval:

1. **Back up:** `scripts/backup-production-db.sh`.
2. **Apply.** It's one transaction and undoes itself on any error:

   ```bash
   npx supabase db query --remote=cxsqlgvbwtevkkljzolg --yes -f supabase/pending/20261208060000_consolidate_signup_triggers.sql
   ```

3. **Check** that exactly one trigger is left:

   ```bash
   npx supabase db query --remote=cxsqlgvbwtevkkljzolg --read-only "select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal"
   ```

4. **Record it:** move the first file to `supabase/migrations/`, then run `npx supabase migration repair --remote=cxsqlgvbwtevkkljzolg --status applied 20261208060000 --yes`.

**Undo:** run the `.down.sql` file the same way as step 2.

A real sign-up can't be tested while public registration is closed, so watch the first one after it opens.
