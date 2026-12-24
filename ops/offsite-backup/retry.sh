#!/usr/bin/env bash
# Runs a command up to three times, so a blip doesn't send an email. Prints only
# the output of the try that worked.
set -u
for wait in 20 60 0; do
  if out="$("$@")"; then [[ -z "$out" ]] || printf '%s\n' "$out"; exit 0; fi
  sleep "$wait"
done
echo "Failed three times: $1" >&2
exit 1
