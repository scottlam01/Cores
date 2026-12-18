-- =====================================================================
-- Cores database RESET. Deletes every Cores table, function and type,
-- including all players, matches and cards, so the setup script can run
-- again on a clean slate. Only use this on a project with no real data.
-- =====================================================================
BEGIN;
DROP TABLE IF EXISTS public.match_history CASCADE;
DROP TABLE IF EXISTS public.matches CASCADE;
DROP TABLE IF EXISTS public.card_effects CASCADE;
DROP TABLE IF EXISTS public.cards CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP FUNCTION IF EXISTS public.can_join_match(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_match_details(uuid);
DROP FUNCTION IF EXISTS public.play_card(uuid, uuid, bigint, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.set_updated_at() CASCADE;
DROP FUNCTION IF EXISTS public.guard_match_update() CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;
DROP FUNCTION IF EXISTS public.delete_profile_for_auth_user() CASCADE;
DROP TYPE IF EXISTS public.action_type;
DROP TYPE IF EXISTS public.match_status_type;
DROP TYPE IF EXISTS public.element_type;
COMMIT;

