-- =====================================================================
-- Cores database setup (v1.4, 2026-12-18): 90 cards
-- Paste this whole file into the Supabase SQL Editor and press Run.
-- Run it once, on an empty project. It is wrapped in one transaction:
-- if any line fails, nothing is saved.
--
-- Built from the recovered June 2025 schema, changed to match what the
-- current code actually reads and writes, with new access rules.
-- =====================================================================

BEGIN;

-- 1. Types ------------------------------------------------------------
CREATE TYPE public.element_type AS ENUM ('FIRE', 'WATER', 'AIR', 'EARTH', 'SHADOW', 'LIGHTNING');
CREATE TYPE public.match_status_type AS ENUM ('WAITING_FOR_PLAYER', 'STARTING', 'IN_PROGRESS', 'FINISHED', 'ABANDONED');
CREATE TYPE public.action_type AS ENUM (
  'MATCH_CREATED', 'PLAYER_JOINED', 'MATCH_STARTED', 'TURN_STARTED',
  'CARD_PLAYED', 'CARD_EFFECT_RESOLVED', 'FUSION_PERFORMED', 'TURN_ENDED',
  'MATCH_ENDED', 'PLAYER_DISCONNECTED', 'PLAYER_RECONNECTED', 'MATCH_ABANDONED'
);

-- 2. Tables -----------------------------------------------------------

-- Player profiles. For real players the row id IS the Supabase sign-in user
-- id (the code looks players up with users.id = session.user.id). No row
-- exists until the player finishes the "create profile" screen; the app
-- relies on that to send first-time players there.
-- One extra row is the built-in bot (is_bot = true). It has no sign-in
-- account, which is why id is not a foreign key to auth.users; the access
-- rules below still only let a signed-in player create their own row.
CREATE TABLE public.users (
  id           uuid PRIMARY KEY,
  auth_user_id uuid GENERATED ALWAYS AS (id) STORED,
  username     varchar(50) NOT NULL UNIQUE,
  avatar       text,
  is_bot       boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_active  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT username_length CHECK (char_length(username) BETWEEN 1 AND 50),
  CONSTRAINT username_no_spaces CHECK (username !~ '\s'),
  CONSTRAINT avatar_known CHECK (avatar IS NULL OR avatar IN ('water', 'fire', 'air', 'earth', 'lightning', 'shadow'))
);

CREATE TABLE public.cards (
  id          integer PRIMARY KEY,
  name        varchar(100) NOT NULL UNIQUE,
  element     public.element_type NOT NULL,
  description text NOT NULL,
  extra_play  boolean NOT NULL DEFAULT false,
  CONSTRAINT card_name_not_empty CHECK (length(trim(name)) > 0)
);

-- One row per step of a card. type uses the short names the game engine
-- adapter expects (DEAL, GAIN, APPLY ...). additional_data holds a JSON
-- object of extra settings (direction, status, signature text ...).
CREATE TABLE public.card_effects (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  card_id         integer NOT NULL REFERENCES public.cards (id) ON DELETE CASCADE,
  execution_order integer NOT NULL,
  type            text NOT NULL CHECK (type IN (
                    'MOVE', 'DEAL', 'HEAL', 'SHOVE', 'DRAW', 'DISCARD', 'LOSE',
                    'GAIN', 'APPLY', 'PLACE', 'DESTROY', 'SIGNATURE', 'EXTRA_PLAY')),
  target          text CHECK (target IN ('SELF', 'OPPONENT', 'BOTH')),
  effect_value    integer,
  condition       text,
  additional_data text,
  UNIQUE (card_id, execution_order)
);

CREATE TABLE public.matches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player1_id      uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  player2_id      uuid REFERENCES public.users (id) ON DELETE SET NULL,
  player1_element public.element_type,
  player2_element public.element_type,
  status          public.match_status_type NOT NULL DEFAULT 'WAITING_FOR_PLAYER',
  current_player  varchar(20),
  winner_id       uuid REFERENCES public.users (id) ON DELETE SET NULL,
  game_state      jsonb,
  turn_number     integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT different_players CHECK (player2_id IS NULL OR player1_id <> player2_id),
  CONSTRAINT valid_current_player CHECK (current_player IS NULL OR current_player IN ('player1', 'player2')),
  CONSTRAINT turn_number_positive CHECK (turn_number >= 0),
  CONSTRAINT winner_is_player CHECK (winner_id IS NULL OR winner_id = player1_id OR winner_id = player2_id)
);

CREATE TABLE public.match_history (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id          uuid NOT NULL REFERENCES public.matches (id) ON DELETE CASCADE,
  turn_number       integer NOT NULL CHECK (turn_number >= 0),
  player_id         uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  action_type       public.action_type NOT NULL,
  action_data       jsonb,
  game_state_before jsonb,
  game_state_after  jsonb,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_card_effects_card ON public.card_effects (card_id, execution_order);
CREATE INDEX idx_cards_element ON public.cards (element);
CREATE INDEX idx_matches_player1 ON public.matches (player1_id);
CREATE INDEX idx_matches_player2 ON public.matches (player2_id);
CREATE INDEX idx_matches_status ON public.matches (status, created_at);
CREATE INDEX idx_match_history_match ON public.match_history (match_id, turn_number);

-- 3. Triggers -----------------------------------------------------------

CREATE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER matches_set_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Guards the parts of a match a player must never change, even though
-- players can still write game_state (the game runs in the browser for now).
CREATE FUNCTION public.guard_match_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.player1_id <> OLD.player1_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'match id, host and creation time cannot change';
  END IF;
  IF OLD.player2_id IS NOT NULL AND NEW.player2_id IS DISTINCT FROM OLD.player2_id THEN
    RAISE EXCEPTION 'player 2 cannot change once set';
  END IF;
  IF OLD.player2_id IS NULL AND NEW.player2_id IS NOT NULL
     AND auth.uid() IS NOT NULL AND NEW.player2_id <> auth.uid()
     AND NOT (NEW.player2_id = '00000000-0000-4000-8000-000000000b07' AND OLD.player1_id = auth.uid()) THEN
    RAISE EXCEPTION 'you can only join a match as yourself';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER matches_guard_update
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.guard_match_update();

-- When a sign-in account is deleted, delete that player's profile too.
CREATE FUNCTION public.delete_profile_for_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.users WHERE id = OLD.id AND NOT is_bot;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_auth_user_deleted
  AFTER DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.delete_profile_for_auth_user();

-- 4. Access rules (Row Level Security) ---------------------------------

ALTER TABLE public.users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_effects  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_history ENABLE ROW LEVEL SECURITY;

-- Table permissions: signed-out visitors can only read cards.
REVOKE ALL ON public.users, public.cards, public.card_effects, public.matches, public.match_history FROM anon, authenticated;
GRANT SELECT ON public.cards, public.card_effects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.matches TO authenticated;
GRANT SELECT, INSERT ON public.match_history TO authenticated;

-- users: anyone signed in can see usernames and avatars (lobby, opponents);
-- you can only create or change your own profile.
CREATE POLICY users_select ON public.users
  FOR SELECT TO authenticated USING (true);
CREATE POLICY users_insert_own ON public.users
  FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()) AND NOT is_bot);
CREATE POLICY users_update_own ON public.users
  FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- cards: read-only for everyone. No one can change them from the app.
CREATE POLICY cards_read ON public.cards
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY card_effects_read ON public.card_effects
  FOR SELECT TO anon, authenticated USING (true);

-- matches: you see open games (lobby) and games you are in.
CREATE POLICY matches_select ON public.matches
  FOR SELECT TO authenticated
  USING (
    status = 'WAITING_FOR_PLAYER'
    OR player1_id = (SELECT auth.uid())
    OR player2_id = (SELECT auth.uid())
  );
-- You can only host a game as yourself. It starts either empty and open,
-- or already filled by the built-in bot.
CREATE POLICY matches_insert_host ON public.matches
  FOR INSERT TO authenticated
  WITH CHECK (
    player1_id = (SELECT auth.uid())
    AND winner_id IS NULL
    AND (
      (player2_id IS NULL AND status = 'WAITING_FOR_PLAYER')
      OR (player2_id = '00000000-0000-4000-8000-000000000b07' AND status = 'STARTING')
    )
  );
-- Players in a game can update it; anyone can fill the empty seat of an
-- open game (the trigger above makes sure they join as themselves).
CREATE POLICY matches_update_players ON public.matches
  FOR UPDATE TO authenticated
  USING (
    player1_id = (SELECT auth.uid())
    OR player2_id = (SELECT auth.uid())
    OR (status = 'WAITING_FOR_PLAYER' AND player2_id IS NULL)
  )
  WITH CHECK (
    player1_id = (SELECT auth.uid())
    OR player2_id = (SELECT auth.uid())
  );
-- Only the host can cancel, and only while nobody has joined.
CREATE POLICY matches_delete_host ON public.matches
  FOR DELETE TO authenticated
  USING (player1_id = (SELECT auth.uid()) AND status = 'WAITING_FOR_PLAYER');

-- match_history: players of a game can read its log and add their own moves.
CREATE POLICY history_select ON public.match_history
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.id = match_id
      AND (m.player1_id = (SELECT auth.uid()) OR m.player2_id = (SELECT auth.uid()))
  ));
CREATE POLICY history_insert_own ON public.match_history
  FOR INSERT TO authenticated
  WITH CHECK (
    player_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_id
        AND (m.player1_id = (SELECT auth.uid()) OR m.player2_id = (SELECT auth.uid()))
    )
  );

-- 5. Server functions the app calls -------------------------------------
-- All run with the caller's permissions (SECURITY INVOKER), so the access
-- rules above still apply. Only the three functions the code calls exist;
-- the risky "run any SQL" function from 2025 is deliberately not recreated.

CREATE FUNCTION public.can_join_match(p_match_id uuid, p_player_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.id = p_match_id
      AND m.status = 'WAITING_FOR_PLAYER'
      AND m.player2_id IS NULL
      AND m.player1_id <> p_player_id
      AND p_player_id = (SELECT auth.uid())
  );
$$;

CREATE FUNCTION public.get_match_details(p_match_id uuid)
RETURNS TABLE (
  match_id uuid, status public.match_status_type, current_player varchar(20),
  turn_number integer, game_state jsonb, created_at timestamptz, updated_at timestamptz,
  player1_id uuid, player1_username varchar(50),
  player2_id uuid, player2_username varchar(50),
  winner_id uuid, winner_username varchar(50)
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT m.id, m.status, m.current_player, m.turn_number, m.game_state,
         m.created_at, m.updated_at,
         m.player1_id, u1.username, m.player2_id, u2.username,
         m.winner_id, u3.username
  FROM public.matches m
  LEFT JOIN public.users u1 ON u1.id = m.player1_id
  LEFT JOIN public.users u2 ON u2.id = m.player2_id
  LEFT JOIN public.users u3 ON u3.id = m.winner_id
  WHERE m.id = p_match_id;
$$;

-- Records a card play in the match log after checking it is the caller's
-- turn in that match.
CREATE FUNCTION public.play_card(
  p_match_id uuid, p_player_id uuid, p_card_id bigint,
  p_game_state_before jsonb, p_game_state_after jsonb
)
RETURNS TABLE (success boolean, message text, history_id uuid)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  m public.matches%ROWTYPE;
  seat text;
  new_id uuid;
BEGIN
  IF p_player_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RETURN QUERY SELECT false, 'You can only play as yourself', NULL::uuid; RETURN;
  END IF;

  SELECT * INTO m FROM public.matches WHERE id = p_match_id AND status = 'IN_PROGRESS';
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Match not found or not in progress', NULL::uuid; RETURN;
  END IF;

  seat := CASE WHEN m.player1_id = p_player_id THEN 'player1'
               WHEN m.player2_id = p_player_id THEN 'player2' END;
  IF seat IS NULL THEN
    RETURN QUERY SELECT false, 'Player not in this match', NULL::uuid; RETURN;
  END IF;
  IF m.current_player IS DISTINCT FROM seat THEN
    RETURN QUERY SELECT false, 'Not your turn', NULL::uuid; RETURN;
  END IF;

  INSERT INTO public.match_history
    (match_id, turn_number, player_id, action_type, action_data, game_state_before, game_state_after)
  VALUES
    (p_match_id, m.turn_number, p_player_id, 'CARD_PLAYED',
     jsonb_build_object('card_id', p_card_id), p_game_state_before, p_game_state_after)
  RETURNING id INTO new_id;

  RETURN QUERY SELECT true, 'Card played', new_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.can_join_match(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_match_details(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.play_card(uuid, uuid, bigint, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_join_match(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_match_details(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.play_card(uuid, uuid, bigint, jsonb, jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_match_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_profile_for_auth_user() FROM PUBLIC, anon, authenticated;

-- 6. Live updates -------------------------------------------------------
-- The battle screen listens for changes to its match row.
ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;

-- Newer Supabase projects add a helper, rls_auto_enable(), that turns on
-- Row Level Security for new tables. It runs by itself; nobody needs to
-- call it through the API, so the Security Advisor asks for this revoke.
DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated, public;
  END IF;
END $$;

-- 7. Built-in bot opponent ----------------------------------------------
-- The id must match BOT_USER_ID in src/constants/game.ts.
INSERT INTO public.users (id, username, avatar, is_bot)
VALUES ('00000000-0000-4000-8000-000000000b07', 'CoreBot', 'earth', true);

-- 8. Cards --------------------------------------------------------------
-- (generated from cards.py)
-- 4. Starting cards: 60 recovered cards (Fire, Water, Earth, Air) and 30 new (Shadow, Lightning)
INSERT INTO public.cards (id, name, element, description) VALUES
  (1, 'Blazing Dash', 'FIRE', 'MOVE Self 2 spaces Towards Opponent. DEAL 2 DAMAGE to Opponent.'),
  (2, 'Flame Burst', 'FIRE', 'DEAL 3 DAMAGE to Opponent. DEAL 1 DAMAGE to Self.'),
  (3, 'Inferno Uppercut', 'FIRE', 'If adjacent, SHOVE 1. DEAL 3 DAMAGE to Opponent.'),
  (4, 'Scorching Aura', 'FIRE', 'SIGNATURE: Your next card this turn gains: "DEAL 2 DAMAGE to Opponent."'),
  (5, 'Immolate', 'FIRE', 'DRAW 2 cards, then DISCARD 1 card at random.'),
  (6, 'Phoenix Dive', 'FIRE', 'MOVE Self 3 spaces Towards Opponent. If adjacent, DEAL 4 DAMAGE to Opponent. DEAL 2 DAMAGE to Self.'),
  (7, 'Cauterize', 'FIRE', 'DEAL 2 DAMAGE to Opponent. HEAL 2 HP to Self.'),
  (8, 'Combustion Surge', 'FIRE', 'DEAL 2 DAMAGE to Opponent. DRAW 1 card. LOSE 1 HP.'),
  (9, 'Finishing Blow', 'FIRE', 'DEAL 2 DAMAGE to Opponent. If Opponent HP ≤ 10, DEAL 3 additional DAMAGE.'),
  (10, 'Lava Leap', 'FIRE', 'MOVE Self 4 spaces Towards Opponent. If adjacent after movement, SHOVE 1.'),
  (11, 'Stoke the Flames', 'FIRE', 'DRAW 1 card. Your next card this turn DEALS +1 DAMAGE.'),
  (12, 'Flashfire', 'FIRE', 'DEAL 2 DAMAGE to Opponent. SIGNATURE: Your next card this turn gains: "DEAL 1 DAMAGE to Opponent."'),
  (13, 'Furious Charge', 'FIRE', 'MOVE Self 3 spaces Towards Opponent.'),
  (14, 'Volcanic Eruption', 'FIRE', 'DEAL 5 DAMAGE to Opponent. SHOVE 1. DEAL 2 DAMAGE to Self.'),
  (15, 'Adrenaline Blaze', 'FIRE', 'DRAW 1 card. SIGNATURE: Your next card this turn gains: "MOVE Self 2 spaces Towards Opponent."'),
  (16, 'High Tide', 'WATER', 'SIGNATURE: Your next card this turn gains: "HEAL 2 HP to Self."'),
  (17, 'Healing Wave', 'WATER', 'HEAL 4 HP to Self.'),
  (18, 'Crashing Wave', 'WATER', 'SHOVE 2. DEAL 2 DAMAGE to Opponent.'),
  (19, 'Deep Reserves', 'WATER', 'DRAW 2 cards.'),
  (20, 'Currents of Renewal', 'WATER', 'HEAL 2 HP to Self. DRAW 1 card.'),
  (21, 'Reactive Current', 'WATER', 'HEAL 1 HP to Self. If the Opponent played a card with a DAMAGE effect on their last turn, DRAW 1 card.'),
  (22, 'Drench', 'WATER', 'APPLY Dampened to Opponent for 1 turn. (The next time Opponent deals damage, halve it.)'),
  (23, 'Undertow', 'WATER', 'SHOVE 1. DEAL 2 DAMAGE to Opponent.'),
  (24, 'Calm Waters', 'WATER', 'SIGNATURE: Your next card this turn gains: "APPLY Dampened to Opponent for 1 turn."'),
  (25, 'Meditate', 'WATER', 'DRAW 1 card. HEAL 1 HP to Self.'),
  (26, 'Whirlpool', 'WATER', 'SHOVE 2. DEAL 1 DAMAGE to Opponent.'),
  (27, 'Flow State', 'WATER', 'DRAW 1 card. SIGNATURE: Your next card this turn gains: "DRAW 1 card."'),
  (28, 'Soothing Current', 'WATER', 'HEAL 2 HP to Self. SHOVE 1.'),
  (29, 'Ebb Tide', 'WATER', 'SIGNATURE: Your next card this turn gains: "SHOVE 2."'),
  (30, 'Tidal Surge', 'WATER', 'DEAL 2 DAMAGE to Opponent. Then, DEAL 1 additional DAMAGE for each other card in your hand.'),
  (31, 'Stone Fist', 'EARTH', 'DEAL 2 DAMAGE to Opponent.'),
  (32, 'Tremor', 'EARTH', 'SHOVE 2.'),
  (33, 'Fortify', 'EARTH', 'GAIN 2 Armor. When this Armor breaks from damage, DEAL 1 DAMAGE to the Opponent.'),
  (34, 'Rock Wall', 'EARTH', 'PLACE a Barrier token. (Barriers block movement. If destroyed by an Opponent, they take 1 DAMAGE).'),
  (35, 'Earthen Grasp', 'EARTH', 'DEAL 1 DAMAGE to Opponent. The Opponent cannot MOVE on their next turn.'),
  (36, 'Steady Stance', 'EARTH', 'SIGNATURE: Your next card this turn gains: "GAIN 1 Armor that deals 1 DAMAGE back when broken."'),
  (37, 'Landslide', 'EARTH', 'SHOVE 3. DEAL 1 DAMAGE to Opponent.'),
  (38, 'Root Down', 'EARTH', 'HEAL 2 HP to Self. You cannot be moved by SHOVE effects until your next turn.'),
  (39, 'Crumble', 'EARTH', 'Destroy one Barrier on the field. DRAW 1 card.'),
  (40, 'Tectonic Shift', 'EARTH', 'MOVE Self 1 space. Then, SHOVE 1.'),
  (41, 'Unbreakable', 'EARTH', 'SIGNATURE: Your next card this turn ignores any negative status effects on you (like Dampened).'),
  (42, 'Boulder Toss', 'EARTH', 'DEAL 3 DAMAGE to Opponent. If there is a Barrier between you and the Opponent, DEAL 2 additional DAMAGE.'),
  (43, 'Earthquake', 'EARTH', 'DEAL 1 DAMAGE to both players. SHOVE 1.'),
  (44, 'Stonewall', 'EARTH', 'SIGNATURE: Your next card this turn gains: "PLACE a Barrier token."'),
  (45, 'Patient Defense', 'EARTH', 'GAIN 1 Armor for each card in your hand. When this Armor breaks, DEAL X DAMAGE to the Opponent, where X is half the Armor gained (rounded up).'),
  (46, 'Zephyr''s Gale', 'AIR', 'SIGNATURE: Your next card this turn gains: "MOVE Self 3 spaces Towards Opponent"'),
  (47, 'Cutting Wind', 'AIR', 'If adjacent, DEAL 2 DAMAGE to Opponent.'),
  (48, 'Forceful Gust', 'AIR', 'If adjacent, DEAL 3 DAMAGE to Opponent. Then, SHOVE 1.'),
  (49, 'Swift Strike', 'AIR', 'DEAL 1 DAMAGE to Opponent. SIGNATURE: Your next card this turn gains: "MOVE Self 3 spaces Towards Opponent"'),
  (50, 'Pushing Gale', 'AIR', 'DEAL 1 DAMAGE to Opponent. SHOVE 1.'),
  (51, 'Ranged Squall', 'AIR', 'DEAL 2 DAMAGE to Opponent. If Opponent is 3 or more spaces away from you, DRAW 1 card.'),
  (52, 'Retreating Draft', 'AIR', 'MOVE Self 1 space back. DRAW 2 cards.'),
  (53, 'Step Back', 'AIR', 'MOVE Self 2 spaces back. DRAW 1 card.'),
  (54, 'Advancing Breeze', 'AIR', 'MOVE Self 3 spaces toward Opponent. DRAW 1 card.'),
  (55, 'Dispersing Winds', 'AIR', 'MOVE Self and Opponent 2 spaces away from each other.'),
  (56, 'Sudden Gust', 'AIR', 'MOVE Self 3 spaces Towards Opponent. If you are adjacent to Opponent after movement, SHOVE 1.'),
  (57, 'Tailwind', 'AIR', 'MOVE Self 4 spaces Towards Opponent.'),
  (58, 'Gentle Push', 'AIR', 'SHOVE 1. DRAW 1 card.'),
  (59, 'Strong Push', 'AIR', 'SHOVE 2. DRAW 1 card.'),
  (60, 'Howling Gale', 'AIR', 'SHOVE 3.'),
  (400, 'Blood Pact', 'SHADOW', 'LOSE 2 HP. DEAL 4 DAMAGE to Opponent.'),
  (401, 'Grave Whisper', 'SHADOW', 'DRAW 2 cards. LOSE 1 HP.'),
  (402, 'Creeping Dark', 'SHADOW', 'DEAL 1 DAMAGE to Opponent. SIGNATURE: Your next card this turn gains: "DEAL 2 DAMAGE to Opponent."'),
  (403, 'Life Siphon', 'SHADOW', 'If adjacent, DEAL 3 DAMAGE to Opponent. If adjacent, HEAL 2 HP to Self.'),
  (404, 'Veil of Night', 'SHADOW', 'GAIN 3 Armor. MOVE Self 1 space Away from Opponent.'),
  (405, 'Soul Rend', 'SHADOW', 'LOSE 3 HP. DEAL 6 DAMAGE to Opponent.'),
  (406, 'Reaper''s Mark', 'SHADOW', 'DEAL 1 DAMAGE to Opponent. If Opponent HP ≤ 8, DEAL 4 additional DAMAGE.'),
  (407, 'Shadow Step', 'SHADOW', 'MOVE Self 3 spaces Towards Opponent. If adjacent after movement, DEAL 2 DAMAGE to Opponent.'),
  (408, 'Hollow Hunger', 'SHADOW', 'DISCARD 1 card at random. DEAL 3 DAMAGE to Opponent.'),
  (409, 'Siphon Light', 'SHADOW', 'APPLY Dampened to Opponent for 1 turn. DEAL 1 DAMAGE to Opponent. (The next time Opponent deals damage, halve it.)'),
  (410, 'Night Terror', 'SHADOW', 'SHOVE 2. LOSE 1 HP.'),
  (411, 'Dark Offering', 'SHADOW', 'LOSE 2 HP. SIGNATURE: Your next card this turn gains: "DEAL 3 DAMAGE to Opponent."'),
  (412, 'Wither', 'SHADOW', 'DEAL 1 DAMAGE to Opponent. SIGNATURE: Your next card this turn gains: "HEAL 2 HP to Self."'),
  (413, 'Eclipse', 'SHADOW', 'DESTROY all Barriers. DEAL 2 DAMAGE to Opponent.'),
  (414, 'Final Sacrifice', 'SHADOW', 'LOSE 3 HP. DEAL 4 DAMAGE to Opponent. If Opponent HP ≤ 10, DEAL 3 additional DAMAGE.'),
  (500, 'Static Jab', 'LIGHTNING', 'DEAL 1 DAMAGE to Opponent. SIGNATURE: Your next card this turn gains: "DEAL 1 DAMAGE to Opponent."'),
  (501, 'Chain Lightning', 'LIGHTNING', 'DEAL 1 DAMAGE to Opponent. DEAL 1 DAMAGE to Opponent. DEAL 1 DAMAGE to Opponent.'),
  (502, 'Long Arc', 'LIGHTNING', 'If Opponent is 3 or more spaces away, DEAL 3 DAMAGE to Opponent. DRAW 1 card.'),
  (503, 'Thunderclap', 'LIGHTNING', 'DEAL 1 DAMAGE to Opponent. SHOVE 1. If adjacent, SHOVE 1.'),
  (504, 'Overcharge', 'LIGHTNING', 'SIGNATURE: Your next card this turn gains: "SHOVE 1."'),
  (505, 'Counterstrike', 'LIGHTNING', 'DEAL 1 DAMAGE to Opponent. If the Opponent played a card with a DAMAGE effect on their last turn, DEAL 3 additional DAMAGE.'),
  (506, 'Lightning Rod', 'LIGHTNING', 'GAIN 2 Armor. When this Armor breaks, DEAL 2 DAMAGE to Opponent.'),
  (507, 'Surge Step', 'LIGHTNING', 'MOVE Self 2 spaces Towards Opponent. SIGNATURE: Your next card this turn gains: "DEAL 1 DAMAGE to Opponent."'),
  (508, 'Voltage Spike', 'LIGHTNING', 'DEAL 3 DAMAGE to Opponent. DISCARD 1 card at random.'),
  (509, 'Paralyze', 'LIGHTNING', 'DEAL 1 DAMAGE to Opponent. APPLY Movement Lock to Opponent for 1 turn. (Opponent can''t move or be moved.)'),
  (510, 'Storm Fence', 'LIGHTNING', 'PLACE a Barrier token. DEAL 1 DAMAGE to Opponent.'),
  (511, 'Rapid Fire', 'LIGHTNING', 'DRAW 1 card. EXTRA PLAY: You may play another card this turn.'),
  (512, 'Ball Lightning', 'LIGHTNING', 'DEAL 2 DAMAGE to Opponent. If adjacent, DEAL 2 additional DAMAGE.'),
  (513, 'Flash Retreat', 'LIGHTNING', 'MOVE Self 2 spaces Away from Opponent. DEAL 2 DAMAGE to Opponent.'),
  (514, 'Thunderstorm', 'LIGHTNING', 'DEAL 2 DAMAGE to Opponent. SHOVE 1. SIGNATURE: Your next card this turn gains: "DEAL 2 DAMAGE to Opponent."');

INSERT INTO public.card_effects (card_id, execution_order, type, target, effect_value, condition, additional_data) VALUES
  (1, 1, 'MOVE', 'SELF', 2, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (1, 2, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (2, 1, 'DEAL', 'OPPONENT', 3, NULL, NULL),
  (2, 2, 'DEAL', 'SELF', 1, NULL, NULL),
  (3, 1, 'SHOVE', 'OPPONENT', 1, 'If adjacent', NULL),
  (3, 2, 'DEAL', 'OPPONENT', 3, NULL, NULL),
  (4, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 2 DAMAGE to Opponent.\""}'),
  (5, 1, 'DRAW', 'SELF', 2, NULL, NULL),
  (5, 2, 'DISCARD', 'SELF', 1, NULL, NULL),
  (6, 1, 'MOVE', 'SELF', 3, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (6, 2, 'DEAL', 'OPPONENT', 4, 'If adjacent', NULL),
  (6, 3, 'DEAL', 'SELF', 2, NULL, NULL),
  (7, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (7, 2, 'HEAL', 'SELF', 2, NULL, NULL),
  (8, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (8, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (8, 3, 'LOSE', 'SELF', 1, NULL, NULL),
  (9, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (9, 2, 'DEAL', 'OPPONENT', 3, 'If opponent HP ≤ 10', NULL),
  (10, 1, 'MOVE', 'SELF', 4, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (10, 2, 'SHOVE', 'OPPONENT', 1, 'If adjacent after movement', NULL),
  (11, 1, 'DRAW', 'SELF', 1, NULL, NULL),
  (11, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"nextCardModifier": {"type": "DAMAGE_BOOST", "value": 1}}'),
  (12, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (12, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 1 DAMAGE to Opponent.\""}'),
  (13, 1, 'MOVE', 'SELF', 3, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (14, 1, 'DEAL', 'OPPONENT', 5, NULL, NULL),
  (14, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (14, 3, 'DEAL', 'SELF', 2, NULL, NULL),
  (15, 1, 'DRAW', 'SELF', 1, NULL, NULL),
  (15, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"MOVE Self 2 spaces Towards Opponent.\""}'),
  (16, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"HEAL 2 HP to Self.\""}'),
  (17, 1, 'HEAL', 'SELF', 4, NULL, NULL),
  (18, 1, 'SHOVE', 'OPPONENT', 2, NULL, NULL),
  (18, 2, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (19, 1, 'DRAW', 'SELF', 2, NULL, NULL),
  (20, 1, 'HEAL', 'SELF', 2, NULL, NULL),
  (20, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (21, 1, 'HEAL', 'SELF', 1, NULL, NULL),
  (21, 2, 'DRAW', 'SELF', 1, 'If opponent played damage last turn', NULL),
  (22, 1, 'APPLY', 'OPPONENT', 1, NULL, '{"status": "DAMPENED", "duration": 2}'),
  (23, 1, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (23, 2, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (24, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"nextCardModifier": {"type": "MULTI_EFFECT", "effects": [{"type": "APPLY_STATUS", "value": 1, "target": "OPPONENT", "modifiers": {"status": "DAMPENED", "duration": 2}}]}}'),
  (25, 1, 'DRAW', 'SELF', 1, NULL, NULL),
  (25, 2, 'HEAL', 'SELF', 1, NULL, NULL),
  (26, 1, 'SHOVE', 'OPPONENT', 2, NULL, NULL),
  (26, 2, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (27, 1, 'DRAW', 'SELF', 1, NULL, NULL),
  (27, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"nextCardModifier": {"type": "MULTI_EFFECT", "effects": [{"type": "DRAW", "value": 1, "target": "SELF"}]}}'),
  (28, 1, 'HEAL', 'SELF', 2, NULL, NULL),
  (28, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (29, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"SHOVE 2.\""}'),
  (30, 1, 'DEAL', 'OPPONENT', 2, NULL, '{"plusPerCardInHand": 1}'),
  (31, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (32, 1, 'SHOVE', 'OPPONENT', 2, NULL, NULL),
  (33, 1, 'GAIN', 'SELF', 2, NULL, '{"onBreak": {"type": "DEAL_DAMAGE", "value": 1, "target": "OPPONENT"}}'),
  (34, 1, 'PLACE', 'SELF', 1, NULL, NULL),
  (35, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (35, 2, 'APPLY', 'OPPONENT', 1, NULL, '{"status": "MOVEMENT_LOCK", "duration": 2}'),
  (36, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"GAIN 1 Armor that deals 1 DAMAGE back when broken.\""}'),
  (37, 1, 'SHOVE', 'OPPONENT', 3, NULL, NULL),
  (37, 2, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (38, 1, 'HEAL', 'SELF', 2, NULL, NULL),
  (38, 2, 'APPLY', 'SELF', 1, NULL, '{"status": "IMMOVABLE", "duration": 2}'),
  (39, 1, 'DESTROY', 'BOTH', 1, NULL, NULL),
  (39, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (40, 1, 'MOVE', 'SELF', 1, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (40, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (41, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"nextCardModifier": {"type": "IGNORE_STATUS", "statusType": "negative"}}'),
  (42, 1, 'DEAL', 'OPPONENT', 3, NULL, NULL),
  (42, 2, 'DEAL', 'OPPONENT', 2, 'If there is a barrier between you and the opponent', NULL),
  (43, 1, 'DEAL', 'BOTH', 1, NULL, NULL),
  (43, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (44, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"PLACE a Barrier token.\""}'),
  (45, 1, 'GAIN', 'SELF', 1, NULL, '{"perCardInHand": true, "onBreak": {"type": "DEAL_DAMAGE", "value": 0, "target": "OPPONENT", "modifiers": {"halfArmorGained": true}}}'),
  (46, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"MOVE Self 3 spaces Towards Opponent\""}'),
  (47, 1, 'DEAL', 'OPPONENT', 2, 'If adjacent', NULL),
  (48, 1, 'DEAL', 'OPPONENT', 3, 'If adjacent', NULL),
  (48, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (49, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (49, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"MOVE Self 3 spaces Towards Opponent\""}'),
  (50, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (50, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (51, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (51, 2, 'DRAW', 'SELF', 1, 'If opponent is 3 or more spaces away', NULL),
  (52, 1, 'MOVE', 'SELF', 1, NULL, '{"direction": "back"}'),
  (52, 2, 'DRAW', 'SELF', 2, NULL, NULL),
  (53, 1, 'MOVE', 'SELF', 2, NULL, '{"direction": "back"}'),
  (53, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (54, 1, 'MOVE', 'SELF', 3, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (54, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (55, 1, 'MOVE', 'BOTH', 2, NULL, '{"direction": "AWAY_FROM_OPPONENT"}'),
  (56, 1, 'MOVE', 'SELF', 3, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (56, 2, 'SHOVE', 'OPPONENT', 1, 'If adjacent after movement', NULL),
  (57, 1, 'MOVE', 'SELF', 4, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (58, 1, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (58, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (59, 1, 'SHOVE', 'OPPONENT', 2, NULL, NULL),
  (59, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (60, 1, 'SHOVE', 'OPPONENT', 3, NULL, NULL),
  (400, 1, 'LOSE', 'SELF', 2, NULL, NULL),
  (400, 2, 'DEAL', 'OPPONENT', 4, NULL, NULL),
  (401, 1, 'DRAW', 'SELF', 2, NULL, NULL),
  (401, 2, 'LOSE', 'SELF', 1, NULL, NULL),
  (402, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (402, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 2 DAMAGE to Opponent.\""}'),
  (403, 1, 'DEAL', 'OPPONENT', 3, 'If adjacent', NULL),
  (403, 2, 'HEAL', 'SELF', 2, 'If adjacent', NULL),
  (404, 1, 'GAIN', 'SELF', 3, NULL, NULL),
  (404, 2, 'MOVE', 'SELF', 1, NULL, '{"direction": "AWAY_FROM_OPPONENT"}'),
  (405, 1, 'LOSE', 'SELF', 3, NULL, NULL),
  (405, 2, 'DEAL', 'OPPONENT', 6, NULL, NULL),
  (406, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (406, 2, 'DEAL', 'OPPONENT', 4, 'If opponent HP ≤ 8', NULL),
  (407, 1, 'MOVE', 'SELF', 3, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (407, 2, 'DEAL', 'OPPONENT', 2, 'If adjacent after movement', NULL),
  (408, 1, 'DISCARD', 'SELF', 1, NULL, NULL),
  (408, 2, 'DEAL', 'OPPONENT', 3, NULL, NULL),
  (409, 1, 'APPLY', 'OPPONENT', 1, NULL, '{"status": "DAMPENED", "duration": 2}'),
  (409, 2, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (410, 1, 'SHOVE', 'OPPONENT', 2, NULL, NULL),
  (410, 2, 'LOSE', 'SELF', 1, NULL, NULL),
  (411, 1, 'LOSE', 'SELF', 2, NULL, NULL),
  (411, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 3 DAMAGE to Opponent.\""}'),
  (412, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (412, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"HEAL 2 HP to Self.\""}'),
  (413, 1, 'DESTROY', 'BOTH', NULL, NULL, NULL),
  (413, 2, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (414, 1, 'LOSE', 'SELF', 3, NULL, NULL),
  (414, 2, 'DEAL', 'OPPONENT', 4, NULL, NULL),
  (414, 3, 'DEAL', 'OPPONENT', 3, 'If opponent HP ≤ 10', NULL),
  (500, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (500, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 1 DAMAGE to Opponent.\""}'),
  (501, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (501, 2, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (501, 3, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (502, 1, 'DEAL', 'OPPONENT', 3, 'If opponent is 3 or more spaces away', NULL),
  (502, 2, 'DRAW', 'SELF', 1, NULL, NULL),
  (503, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (503, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (503, 3, 'SHOVE', 'OPPONENT', 1, 'If adjacent', NULL),
  (504, 1, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"SHOVE 1.\""}'),
  (505, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (505, 2, 'DEAL', 'OPPONENT', 3, 'If opponent played damage last turn', NULL),
  (506, 1, 'GAIN', 'SELF', 2, NULL, '{"onBreak": {"type": "DEAL_DAMAGE", "value": 2, "target": "OPPONENT"}}'),
  (507, 1, 'MOVE', 'SELF', 2, NULL, '{"direction": "TOWARDS_OPPONENT"}'),
  (507, 2, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 1 DAMAGE to Opponent.\""}'),
  (508, 1, 'DEAL', 'OPPONENT', 3, NULL, NULL),
  (508, 2, 'DISCARD', 'SELF', 1, NULL, NULL),
  (509, 1, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (509, 2, 'APPLY', 'OPPONENT', 1, NULL, '{"status": "MOVEMENT_LOCK", "duration": 2}'),
  (510, 1, 'PLACE', 'SELF', 1, NULL, NULL),
  (510, 2, 'DEAL', 'OPPONENT', 1, NULL, NULL),
  (511, 1, 'DRAW', 'SELF', 1, NULL, NULL),
  (511, 2, 'EXTRA_PLAY', 'SELF', NULL, NULL, NULL),
  (512, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (512, 2, 'DEAL', 'OPPONENT', 2, 'If adjacent', NULL),
  (513, 1, 'MOVE', 'SELF', 2, NULL, '{"direction": "AWAY_FROM_OPPONENT"}'),
  (513, 2, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (514, 1, 'DEAL', 'OPPONENT', 2, NULL, NULL),
  (514, 2, 'SHOVE', 'OPPONENT', 1, NULL, NULL),
  (514, 3, 'SIGNATURE', 'SELF', NULL, NULL, '{"description": "Your next card this turn gains: \"DEAL 2 DAMAGE to Opponent.\""}');

COMMIT;
