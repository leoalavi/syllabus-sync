#!/usr/bin/env bash
# One-time setup of daily encrypted off-site backups. Run it yourself: it creates
# a private GitHub repository and a read-only database login. Free. Safe to run
# again (it sets a new database password). docs/operations/backup-and-recovery.md
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
REF=cxsqlgvbwtevkkljzolg
REPO=leoalavi/syllabus-sync-backups
ITEM=syllabus-sync-backup-age
WORKER=syllabus-sync-production
export CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4
for c in age age-keygen gh python3 npx; do command -v "$c" >/dev/null || { echo "Missing: $c (brew install age gh)" >&2; exit 1; }; done
[[ "$(gh api user -q .login)" == leoalavi ]] || { echo "Run 'gh auth switch' to leoalavi first." >&2; exit 1; }

# Cloudflare refuses new secrets when the live version isn't the newest upload.
newest="$(npx --yes wrangler versions list --name "$WORKER" --json 2>/dev/null | python3 -I -c 'import json,sys; print(max(json.load(sys.stdin), key=lambda v: v["metadata"]["created_on"])["id"])')" || { echo "Sign in to Cloudflare first: npx wrangler login" >&2; exit 1; }
live="$(npx --yes wrangler deployments list --name "$WORKER" --json 2>/dev/null | python3 -I -c 'import json,sys; print(" ".join(v["version_id"] for v in max(json.load(sys.stdin), key=lambda d: d["created_on"])["versions"]))')"
[[ "$newest" == "$live" ]] || { echo "$WORKER isn't running its newest version. Deploy first." >&2; exit 1; }
[[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST https://www.syllabus-sync.app/api/cron/backup-heartbeat)" == 401 ]] || { echo "The live site doesn't have the backup alert yet. Deploy first." >&2; exit 1; }

cat <<MSG
This will:
  1. create a decryption key in this Mac's Keychain (if there isn't one)
  2. create the PRIVATE repository $REPO
  3. add a read-only login, backup_reader, to the production database
  4. give the live site a key so it can email you if backups stop
  5. run the first backup
MSG
read -r -p 'Type "backup" to continue: ' ok; [[ "$ok" == backup ]] || { echo "Stopped. Nothing changed."; exit 1; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

if ! security find-generic-password -s "$ITEM" -w >/dev/null 2>&1; then
  age-keygen -o "$tmp/key" 2>/dev/null
  # On stdin, so the key never appears in a process list.
  printf 'add-generic-password -s %s -a production -w %s\n' "$ITEM" "$(grep AGE-SECRET-KEY "$tmp/key")" | security -i >/dev/null
  rm "$tmp/key"
fi
recipient="$(security find-generic-password -s "$ITEM" -w | age-keygen -y)"
[[ "$recipient" == age1* ]] || { echo "Could not read the key from the Keychain." >&2; exit 1; }

gh repo view "$REPO" >/dev/null 2>&1 || gh repo create "$REPO" --private --description "Encrypted database backups" >/dev/null
[[ "$(gh repo view "$REPO" --json visibility -q .visibility)" == PRIVATE ]] || { echo "$REPO is not private; stopping." >&2; exit 1; }

[[ "$(gh api "repos/$REPO/collaborators" -q 'map(.login) | join(",")')" == leoalavi ]] || { echo "Someone else can read $REPO; stopping." >&2; exit 1; }
# Only GitHub's own actions, a read-only token, and deletion after 90 days.
gh api -X PUT "repos/$REPO/actions/permissions" -F enabled=true -f allowed_actions=selected >/dev/null
gh api -X PUT "repos/$REPO/actions/permissions/selected-actions" -F github_owned_allowed=true -F verified_allowed=false >/dev/null
gh api -X PUT "repos/$REPO/actions/permissions/workflow" -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false >/dev/null
gh api -X PUT "repos/$REPO/actions/permissions/artifact-and-log-retention" -F days=90 >/dev/null

password="$(openssl rand -hex 32)"
PASSWORD="$password" python3 -I - >"$tmp/verifier" <<'PY'
import base64, hashlib, hmac, os
salt, n = os.urandom(16), 4096
salted = hashlib.pbkdf2_hmac("sha256", os.environ["PASSWORD"].encode(), salt, n)
mac = lambda label: hmac.new(salted, label, hashlib.sha256).digest()
b64 = lambda b: base64.b64encode(b).decode()
print(f"SCRAM-SHA-256${n}:{b64(salt)}${b64(hashlib.sha256(mac(b'Client Key')).digest())}:{b64(mac(b'Server Key'))}", end="")
PY
python3 -I -c 'import sys; print(open(sys.argv[1]).read().replace(":verifier is", "the verifier is").replace(":verifier", open(sys.argv[2]).read()))' ops/offsite-backup/backup-role.sql "$tmp/verifier" >"$tmp/role.sql"
npx --yes supabase db query --remote="$REF" --yes -f "$tmp/role.sql" >/dev/null
printf %s "$password" | gh secret set BACKUP_DB_PASSWORD -R "$REPO"
unset password
heartbeat="$(openssl rand -hex 32)"
printf %s "$heartbeat" | gh secret set BACKUP_HEARTBEAT_SECRET -R "$REPO"
printf %s "$heartbeat" | npx --yes wrangler secret put BACKUP_HEARTBEAT_SECRET --name "$WORKER" --env="" >/dev/null 2>&1 || { echo "Could not set the alert key on $WORKER." >&2; exit 1; }
unset heartbeat

mkdir "$tmp/repo"
cp -R ops/offsite-backup/.github ops/offsite-backup/backup.sh ops/offsite-backup/due.sh ops/offsite-backup/retry.sh ops/offsite-backup/watch.sh ops/offsite-backup/supabase-ca.crt "$tmp/repo/"
echo "$recipient" >"$tmp/repo/recipient.txt"
echo "Encrypted database backups, made by the Backup workflow. Guide: docs/operations/backup-and-recovery.md in Syllabus Sync." >"$tmp/repo/README.md"
git -C "$tmp/repo" init -q -b main
git -C "$tmp/repo" remote add origin "https://github.com/$REPO.git"
if git -C "$tmp/repo" fetch -q origin main 2>/dev/null; then git -C "$tmp/repo" reset -q --soft FETCH_HEAD; fi
git -C "$tmp/repo" -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" add -A
git -C "$tmp/repo" diff --cached --quiet || git -C "$tmp/repo" -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" commit -qm "Set up encrypted backups"
git -C "$tmp/repo" push -q origin main

echo "Running the first backup (a few minutes)…"
# GitHub takes a moment to notice a new workflow.
started=
for _ in 1 2 3 4 5 6; do sleep 10; gh workflow run backup.yml -R "$REPO" >/dev/null 2>&1 && { started=1; break; }; done
[[ -n "$started" ]] || { echo "GitHub wouldn't start the backup. Run this script again." >&2; exit 1; }
sleep 15
run="$(gh run list -R "$REPO" -w backup.yml -L 1 --json databaseId -q '.[0].databaseId')"
gh run watch "$run" -R "$REPO" --exit-status >/dev/null || { echo "FAILED: https://github.com/$REPO/actions/runs/$run" >&2; exit 1; }
echo "Backed up and test-restored: https://github.com/$REPO/actions"
echo "LAST STEP: save the decryption key in your password manager. This copies it:"
echo "  security find-generic-password -s $ITEM -w | pbcopy"
