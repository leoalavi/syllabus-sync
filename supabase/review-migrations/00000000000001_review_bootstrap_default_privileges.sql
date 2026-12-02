-- REVIEW PROJECT ONLY (applied by scripts/review/apply-review-migrations.sh;
-- never part of supabase/migrations, never applied to production).
--
-- The review project was created with "automatic API grants" OFF. The
-- production migration chain was written for Supabase's classic defaults and
-- several migrations verify themselves by querying as `authenticated`. To run
-- the chain exactly as it ran in production, this temporarily restores the
-- classic default privileges for objects created by `postgres` in `public`.
-- 99999999999999_review_least_privilege.sql removes them again at the end and
-- replaces them with policy-derived least-privilege grants.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;
