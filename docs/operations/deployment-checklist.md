# Production deployment checklist

Replaced on 9 December 2026 by [the handover guide](../HANDOVER.md). The old version is in Git history.

## Sylla shared authentication

Sylla is the connected AI-assisted study layer, deployed separately at `https://sylla.syllabus-sync.app`. If shared login is enabled, both apps must use the intended Supabase project and a production cookie domain of `.syllabus-sync.app`. `NEXT_PUBLIC_TRUSTED_ORIGINS` must explicitly allow the Sylla origin, and `NEXT_PUBLIC_SYLLA_URL` controls the sidebar handoff. Check the Supabase redirect allowlist and test both a permitted Sylla return URL and an untrusted URL that should fall back to `/home`. This integration is optional for a local standalone checkout.
