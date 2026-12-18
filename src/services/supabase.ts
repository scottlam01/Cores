import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import type {
  User,
  Card,
  CardEffect,
  Match,
  MatchHistory,
  GameState,
  MatchStatus
} from '../types/database';

// Initialize Supabase client
const supabaseURL = import.meta.env.VITE_SUPABASE_URL || "https://ucmbotytmulpufqsawir.supabase.co";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_ANON_KEY environment variable');
}

export const supabase = createClient<Database>(supabaseURL, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});


// User Services
export const userService = {

  // get avatar by ID
  async getAvatarById(userId: string): Promise<{ data: { avatar: string } | null, error: any }> {
    const { data, error } = await supabase
      .from('users')
      .select('avatar')
      .eq('id', userId)
      .single();
    return { data, error };
  },

  // get user by ID
  async getUserById(userId: string): Promise<{ data: User | null, error: any }> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    return { data, error };
  },

  // get user by username
  async getUserByUsername(username: string): Promise<{ data: User | null, error: any }> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('username', username)
      .maybeSingle(); // <-- use maybeSingle instead of single
    return { data, error };
  },

  // update username (upsert - create if doesn't exist, update if exists)
  async updateUsername(userId: string, username: string): Promise<{ data: User | null, error: any }> {
    return supabase
      .from('users')
      .upsert({
        id: userId,
        username,
        avatar: 'water' // default avatar
      }, { onConflict: 'id' })
      .select()
      .single();
  },

  // update avatar (update existing user only)
  async updateAvatar(userId: string, avatar: string): Promise<{ data: User | null, error: any }> {
    return supabase
      .from('users')
      .update({ avatar })
      .eq('id', userId)
      .select()
      .single();
  }
};


// Card Services
export const cardService = {
  async getAllCards(): Promise<{ data: Card[] | null, error: any }> {
    const { data, error } = await supabase
      .from('cards')
      .select(`
        *,
        effects:card_effects(*)
      `)
      .order('id');

    return { data, error };
  },

  async getCardById(cardId: number): Promise<{ data: Card | null, error: any }> {
    const { data, error } = await supabase
      .from('cards')
      .select(`
        *,
        effects:card_effects(*)
      `)
      .eq('id', cardId)
      .single();

    return { data, error };
  },

  async getCardsByElement(element: string): Promise<{ data: Card[] | null, error: any }> {
    const { data, error } = await supabase
      .from('cards')
      .select(`
        *,
        effects:card_effects(*)
      `)
      .eq('element', element)
      .order('id');

    return { data, error };
  },

  async getCardEffects(cardId: number): Promise<{ data: CardEffect[] | null, error: any }> {
    const { data, error } = await supabase
      .from('card_effects')
      .select('*')
      .eq('card_id', cardId)
      .order('execution_order');

    return { data, error };
  }
};

// Match Services
export const matchService = {
  async createMatch(player1Id: string): Promise<{ data: Match | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .insert({
        player1_id: player1Id,
        status: 'WAITING_FOR_PLAYER' as MatchStatus,
        turn_number: 0
      })
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*)
      `)
      .single();

    return { data, error };
  },

  async joinMatch(matchId: string, player2Id: string): Promise<{ data: Match | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .update({
        player2_id: player2Id,
        status: 'STARTING' as MatchStatus
      })
      .eq('id', matchId)
      .eq('status', 'WAITING_FOR_PLAYER')
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*)
      `)
      .single();

    return { data, error };
  },

  async startMatch(matchId: string, gameState: GameState): Promise<{ data: Match | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .update({
        status: 'IN_PROGRESS' as MatchStatus,
        current_player: 'player1',
        game_state: gameState,
        turn_number: 1
      })
      .eq('id', matchId)
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*)
      `)
      .single();

    return { data, error };
  },

  async updateGameState(matchId: string, gameState: GameState, turnNumber?: number): Promise<{ data: Match | null, error: any }> {
    const updateData: any = { game_state: gameState };
    if (turnNumber !== undefined) {
      updateData.turn_number = turnNumber;
    }

    const { data, error } = await supabase
      .from('matches')
      .update(updateData)
      .eq('id', matchId)
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*)
      `)
      .single();

    return { data, error };
  },

  async endMatch(matchId: string, winnerId: string): Promise<{ data: Match | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .update({
        status: 'FINISHED' as MatchStatus,
        winner_id: winnerId,
        current_player: null
      })
      .eq('id', matchId)
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*),
        winner:users!matches_winner_id_fkey(*)
      `)
      .single();

    return { data, error };
  },

  async getMatch(matchId: string): Promise<{ data: Match | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*),
        winner:users!matches_winner_id_fkey(*)
      `)
      .eq('id', matchId)
      .single();

    return { data, error };
  },

  async getUserMatches(userId: string): Promise<{ data: Match[] | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*),
        player2:users!matches_player2_id_fkey(*),
        winner:users!matches_winner_id_fkey(*)
      `)
      .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
      .order('created_at', { ascending: false });

    return { data, error };
  },

  async getAvailableMatches(): Promise<{ data: Match[] | null, error: any }> {
    const { data, error } = await supabase
      .from('matches')
      .select(`
        *,
        player1:users!matches_player1_id_fkey(*)
      `)
      .eq('status', 'WAITING_FOR_PLAYER')
      .order('created_at', { ascending: true });

    return { data, error };
  },

  async subscribeToMatch(matchId: string, callback: (payload: any) => void) {
    return supabase
      .channel(`match:${matchId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'matches',
        filter: `id=eq.${matchId}`
      }, callback)
      .subscribe();
  }
};

// Match History Services
export const matchHistoryService = {
  async logAction(
    matchId: string,
    turnNumber: number,
    playerId: string,
    actionType: string,
    actionData?: any,
    gameStateBefore?: GameState,
    gameStateAfter?: GameState
  ): Promise<{ data: MatchHistory | null, error: any }> {
    const { data, error } = await supabase
      .from('match_history')
      .insert({
        match_id: matchId,
        turn_number: turnNumber,
        player_id: playerId,
        action_type: actionType as any,
        action_data: actionData,
        game_state_before: gameStateBefore,
        game_state_after: gameStateAfter
      })
      .select(`
        *,
        match:matches(*),
        player:users(*)
      `)
      .single();

    return { data, error };
  },

  async getMatchHistory(matchId: string): Promise<{ data: MatchHistory[] | null, error: any }> {
    const { data, error } = await supabase
      .from('match_history')
      .select(`
        *,
        match:matches(*),
        player:users(*)
      `)
      .eq('match_id', matchId)
      .order('created_at');

    return { data, error };
  },

  async getPlayerActions(matchId: string, playerId: string): Promise<{ data: MatchHistory[] | null, error: any }> {
    const { data, error } = await supabase
      .from('match_history')
      .select(`
        *,
        match:matches(*),
        player:users(*)
      `)
      .eq('match_id', matchId)
      .eq('player_id', playerId)
      .order('created_at');

    return { data, error };
  }
};

// Real-time Services
export const realtimeService = {
  subscribeToTable(table: string, callback: (payload: any) => void) {
    return supabase
      .channel(`public:${table}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: table
      }, callback)
      .subscribe();
  },

  unsubscribe(channel: any) {
    return supabase.removeChannel(channel);
  }
};