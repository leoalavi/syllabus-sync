#!/usr/bin/env bash
# Store monitoring settings for a production build without pasting them into
# chat, the shell history or Git.
#
#   scripts/configure-monitoring.sh both                  # Syllabus Sync, then Sylla
#   scripts/configure-monitoring.sh                       # Syllabus Sync (.env.production.local)
#   scripts/configure-monitoring.sh ../Sylla/.env.production.local   # Sylla
#
# Prompts (input hidden) for:
#   NEXT_PUBLIC_SENTRY_DSN               Sentry project DSN  (leave blank to skip)
#   NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN   Cloudflare Web Analytics site token (blank to skip)
#
# Both are build-time values that end up in the public bundle, so they are not
# secrets in the strict sense, but they are kept out of Git and chat anyway.
# Values are validated, then written (replacing any previous line) to the target
# file with mode 600. Nothing is printed except which variables were set.
# Activation still requires a rebuild and an approved deploy.
set -euo pipefail

if [ "${1:-}" = both ]; then
  for app in "Syllabus Sync:.env.production.local" "Sylla:../Sylla/.env.production.local"; do
    echo "== ${app%%:*} (its own Sentry project and analytics site)" >&2
    "$0" "${app#*:}"
  done
  exit 0
fi

TARGET="${1:-.env.production.local}"
case "$TARGET" in
  *.env.production.local|*.env.local) ;;
  *) echo "Refusing: target must be a gitignored .env.production.local or .env.local file" >&2; exit 1 ;;
esac
if git -C "$(dirname "$TARGET")" check-ignore -q "$(basename "$TARGET")" 2>/dev/null; then :; else
  echo "Refusing: $TARGET is not ignored by Git" >&2; exit 1
fi

read_hidden() { local prompt="$1" var; IFS= read -r -s -p "$prompt" var; echo >&2; printf '%s' "$var"; }

set_var() {
  local name="$1" value="$2" tmp
  touch "$TARGET"; chmod 600 "$TARGET"
  tmp="$(mktemp)"; chmod 600 "$tmp"
  grep -v "^${name}=" "$TARGET" > "$tmp" || true
  printf '%s=%s\n' "$name" "$value" >> "$tmp"
  mv "$tmp" "$TARGET"; chmod 600 "$TARGET"
  echo "Set $name in $TARGET" >&2
}

dsn="$(read_hidden 'Sentry DSN (hidden, blank to skip): ')"
if [ -n "$dsn" ]; then
  if [[ "$dsn" =~ ^https://[a-fA-F0-9]{32}@o[0-9]+\.ingest(\.[a-z]{2})?\.sentry\.io/[0-9]+$ ]]; then
    set_var NEXT_PUBLIC_SENTRY_DSN "$dsn"
  else
    echo "Not a valid Sentry DSN; nothing written." >&2; exit 1
  fi
fi

# Visitor analytics: only asked for when requested (finish-monitoring.sh
# --with-analytics), i.e. once the privacy policy describing it is published.
token=""
if [ "${ANALYTICS:-1}" = 1 ]; then
  token="$(read_hidden 'Cloudflare Web Analytics token (hidden, blank to skip): ')"
fi
if [ -n "$token" ]; then
  if [[ "$token" =~ ^[a-fA-F0-9]{32}$ ]]; then
    set_var NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN "$token"
  else
    echo "Not a valid analytics token (32 hex characters); nothing written." >&2; exit 1
  fi
fi

unset dsn token
echo "Done. Rebuild (scripts/deploy-production.sh) and deploy only with approval." >&2
