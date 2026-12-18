// Game Service - Integrates Game Engine with Supabase
import { supabase } from './supabase';
import { GameEngineAdapter } from '../game-engine/game-engine-adapter';
import type {
  Match,
  GameState,
  Card,
  Element
} from '../types/database';
import type { GameAction } from '../game-engine/types';
import { BOT_USER_ID, BOT_ELEMENTS } from '../constants/game';

export class GameService {
  private gameEngine: GameEngineAdapter;
  private currentMatchId: string | null = null;
  private realTimeChannel: any = null;

  constructor() {
    // Always use the new game engine
    this.gameEngine = new GameEngineAdapter();
  }

  /**
   * Create a new match and wait for opponent
   */
  async createMatch(playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }> {
    try {
      const { data: match, error } = await supabase
        .from('matches')
        .insert({
          player1_id: playerId,
          player1_element: element,
          status: 'WAITING_FOR_PLAYER',
          turn_number: 0
        })
        .select(`
          *,
          player1:player1_id(id, username),
          player2:player2_id(id, username)
        `)
        .single();

      if (error) {
        console.error('Error creating match:', error);
        return { success: false, error: error.message };
      }

      this.currentMatchId = match.id;
      return { success: true, match };
    } catch (error) {
      console.error('Error creating match:', error);
      return { success: false, error: 'Failed to create match' };
    }
  }

  /**
   * Create a match against the built-in bot and start it right away.
   * The bot gets a random element that has cards.
   */
  async createBotMatch(playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }> {
    try {
      const botElement = BOT_ELEMENTS[Math.floor(Math.random() * BOT_ELEMENTS.length)];
      const { data: match, error } = await supabase
        .from('matches')
        .insert({
          player1_id: playerId,
          player1_element: element,
          player2_id: BOT_USER_ID,
          player2_element: botElement,
          status: 'STARTING',
          turn_number: 0
        })
        .select(`
          *,
          player1:player1_id(id, username),
          player2:player2_id(id, username)
        `)
        .single();

      if (error) {
        console.error('Error creating bot match:', error);
        return { success: false, error: error.message };
      }

      this.currentMatchId = match.id;
      const init = await this.initializeGame(match);
      if (!init.success) {
        return { success: false, error: init.error ?? 'Failed to start bot match' };
      }
      return { success: true, match };
    } catch (error) {
      console.error('Error creating bot match:', error);
      return { success: false, error: 'Failed to create bot match' };
    }
  }

  /**
   * Join an existing match
   */
  async joinMatch(matchId: string, playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }> {
    try {
      // Check if can join
      const { data: canJoin } = await supabase.rpc('can_join_match', {
        p_match_id: matchId,
        p_player_id: playerId
      });

      if (!canJoin) {
        return { success: false, error: 'Cannot join this match' };
      }

      // Join the match
      const { data: match, error } = await supabase
        .from('matches')
        .update({
          player2_id: playerId,
          player2_element: element,
          status: 'STARTING'
        })
        .eq('id', matchId)
        .select(`
          *,
          player1:player1_id(id, username),
          player2:player2_id(id, username)
        `)
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      this.currentMatchId = matchId;
      
      // Initialize the game
      await this.initializeGame(match);
      
      return { success: true, match };
    } catch (error) {
      console.error('Error joining match:', error);
      return { success: false, error: 'Failed to join match' };
    }
  }

  /**
   * Get available matches to join
   */
  async getAvailableMatches(): Promise<Match[]> {
    try {
      const { data: matches, error } = await supabase
        .from('matches')
        .select(`
          *,
          player1:player1_id(id, username)
        `)
        .eq('status', 'WAITING_FOR_PLAYER')
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        console.error('Error fetching matches:', error);
        return [];
      }

      return matches || [];
    } catch (error) {
      console.error('Error fetching matches:', error);
      return [];
    }
  }

  /**
   * Initialize game state when both players join (or single player for testing)
   */
  async initializeGame(match: Match): Promise<{ success: boolean; gameState?: GameState; error?: string }> {
    try {
      if (!match.player1) {
        console.error('Missing player1 in match:', { player1: match.player1, player2: match.player2 });
        return { success: false, error: 'Missing player1' };
      }

      // For testing, allow single player initialization with a mock player2
      let player2 = match.player2;
      if (!player2) {
        player2 = {
          id: 'mock-player-2',
          username: 'Test Player 2',
          auth_user_id: 'mock-player-2',
          created_at: new Date().toISOString(),
          last_active: new Date().toISOString(),
          avatar: ''
        };
      }
// Create decks for both players using their selected elements
const player1Element = match.player1_element || 'WATER'; // Default to WATER if not selected
const player2Element = match.player2_element || 'EARTH'; // Default to EARTH if not selected

      
      const deck1 = await this.createDeck(player1Element);
      const deck2 = await this.createDeck(player2Element);

      if (deck1.length === 0 || deck2.length === 0) {
        console.error('Failed to create decks:', { deck1Length: deck1.length, deck2Length: deck2.length });
        return { success: false, error: 'Failed to create player decks' };
      }

      // Initialize game state
      const gameState = await this.gameEngine.initializeMatch(
        match.player1,
        player2,
        deck1,
        deck2
      );
      
      // Update match with game state
      const { error: updateError } = await supabase
        .from('matches')
        .update({
          status: 'IN_PROGRESS',
          current_player: 'player1',
          game_state: gameState
        })
        .eq('id', match.id);

      if (updateError) {
        console.error('Failed to update match with game state:', updateError);
        return { success: false, error: updateError.message };
      }

      return { success: true, gameState };
    } catch (error) {
      console.error('Error initializing game:', error);
      return { success: false, error: 'Failed to initialize game: ' + (error instanceof Error ? error.message : String(error)) };
    }
  }

  /**
   * Execute a game action
   */
  async executeAction(action: GameAction): Promise<{ success: boolean; gameState?: GameState; logs?: string[]; error?: string }> {
    try {
      if (!this.currentMatchId) {
        return { success: false, error: 'No active match' };
      }

      // Get current match state
      const { data: match, error: fetchError } = await supabase
        .from('matches')
        .select('*')
        .eq('id', this.currentMatchId)
        .single();

      if (fetchError || !match) {
        return { success: false, error: 'Match not found' };
      }

      const currentGameState = match.game_state as GameState;
      
      // Process action with game engine
      const result = await this.gameEngine.processAction(currentGameState, action);

      if (!result.success) {
        return { success: false, error: result.logs?.join(', ') || 'Action failed' };
      }

      // Determine new current player if turn ended
      let newCurrentPlayer = match.current_player;
      if (action.type === 'END_TURN') {
        newCurrentPlayer = match.current_player === 'player1' ? 'player2' : 'player1';
      }

      // Handle card play logging
      // The bot has no sign-in account, so its moves aren't written to the
      // match log (the server only logs moves made by the signed-in player).
      if (action.type === 'PLAY_CARD' && action.playerId !== BOT_USER_ID) {
        await supabase.rpc('play_card', {
          p_match_id: this.currentMatchId,
          p_player_id: action.playerId,
          p_card_id: action.data.cardId,
          p_game_state_before: currentGameState,
          p_game_state_after: result.gameState
        });
      }

      // Update match with new state
      const { error: updateError } = await supabase
        .from('matches')
        .update({
          game_state: result.gameState,
          current_player: newCurrentPlayer,
          turn_number: result.gameState.turnNumber,
          status: result.gameState.phase === 'GAME_OVER' ? 'FINISHED' : 'IN_PROGRESS',
          winner_id: result.gameState.phase === 'GAME_OVER' ? this.getWinnerId(result.gameState) : null
        })
        .eq('id', this.currentMatchId);

      if (updateError) {
        return { success: false, error: updateError.message };
      }

      // Broadcast update via real-time
      if (this.realTimeChannel) {
        this.realTimeChannel.send({
          type: 'broadcast',
          event: 'game_action',
          payload: {
            action,
            gameState: result.gameState,
            logs: result.logs
          }
        });
      }

      return { 
        success: true, 
        gameState: result.gameState, 
        logs: result.logs 
      };
    } catch (error) {
      console.error('Error executing action:', error);
      return { success: false, error: 'Failed to execute action' };
    }
  }

  /**
   * Subscribe to real-time match updates
   */
  subscribeToMatch(matchId: string, onUpdate: (payload: any) => void): void {
    if (this.realTimeChannel) {
      this.realTimeChannel.unsubscribe();
    }

    this.realTimeChannel = supabase.channel(`match:${matchId}`)
      .on('broadcast', { event: 'game_action' }, onUpdate)
      .on('postgres_changes', 
        { 
          event: 'UPDATE', 
          schema: 'public', 
          table: 'matches',
          filter: `id=eq.${matchId}`
        }, 
        onUpdate
      )
      .subscribe();
  }

  /**
   * Unsubscribe from real-time updates
   */
  unsubscribeFromMatch(): void {
    if (this.realTimeChannel) {
      this.realTimeChannel.unsubscribe();
      this.realTimeChannel = null;
    }
    this.currentMatchId = null;
  }

  /**
   * Get detailed match information and auto-initialize if needed
   */
  async getMatchDetails(matchId: string): Promise<Match | null> {
    try {
      // Set the current match ID for this service instance
      this.currentMatchId = matchId;
      
      // First try to get match details using the RPC function
      const { data: matchData, error: rpcError } = await supabase.rpc('get_match_details', {
        p_match_id: matchId
      });

      if (rpcError) {
        console.error('RPC error fetching match details:', rpcError);
        
        // Fallback to direct query if RPC fails
        const { data: match, error: queryError } = await supabase
          .from('matches')
          .select(`
            *,
            player1:player1_id(id, username),
            player2:player2_id(id, username)
          `)
          .eq('id', matchId)
          .single();

        if (queryError) {
          console.error('Direct query error:', queryError);
          this.currentMatchId = null; // Reset on error
          return null;
        }

        // Only auto-initialize if this is an old match that should have been initialized already
        // Don't auto-initialize new matches that are legitimately waiting for a second player
        const matchAge = Date.now() - new Date(match.created_at).getTime();
        const isOldMatch = matchAge > 30000; // 30 seconds old
        
        if (match && !match.game_state && match.status === 'WAITING_FOR_PLAYER' && isOldMatch) {
          const initResult = await this.initializeGame(match);
          if (initResult.success) {
            // Re-fetch the updated match
            const { data: updatedMatch } = await supabase
              .from('matches')
              .select(`
                *,
                player1:player1_id(id, username),
                player2:player2_id(id, username)
              `)
              .eq('id', matchId)
              .single();
            return updatedMatch || match;
          }
        }

        return match;
      }

      // Handle RPC response - it returns an array
      if (!matchData || !Array.isArray(matchData) || matchData.length === 0) {
        console.error('No match data returned');
        this.currentMatchId = null; // Reset on error
        return null;
      }

      // Transform the RPC response to match our Match type
      const rpcMatch = matchData[0];
      const match = {
        id: rpcMatch.match_id,
        status: rpcMatch.status,
        current_player: rpcMatch.current_player,
        turn_number: rpcMatch.turn_number,
        game_state: rpcMatch.game_state,
        created_at: rpcMatch.created_at,
        updated_at: rpcMatch.updated_at,
        player1_id: rpcMatch.player1_id,
        player2_id: rpcMatch.player2_id,
        winner_id: rpcMatch.winner_id,
        player1: rpcMatch.player1_username ? {
          id: rpcMatch.player1_id,
          username: rpcMatch.player1_username,
          auth_user_id: rpcMatch.player1_id, // Use the same ID for test users
          created_at: rpcMatch.created_at || new Date().toISOString(),
          last_active: new Date().toISOString(),
          avatar: '',
        } : undefined,
        player2: rpcMatch.player2_username ? {
          id: rpcMatch.player2_id,
          username: rpcMatch.player2_username,
          auth_user_id: rpcMatch.player2_id, // Use the same ID for test users
          created_at: rpcMatch.created_at || new Date().toISOString(),
          last_active: new Date().toISOString(),
          avatar: '',
        } : undefined
      };

      // Only auto-initialize if this is an old match that should have been initialized already
      // Don't auto-initialize new matches that are legitimately waiting for a second player
      const matchAge = Date.now() - new Date(match.created_at).getTime();
      const isOldMatch = matchAge > 30000; // 30 seconds old
      
      if (match && !match.game_state && match.status === 'WAITING_FOR_PLAYER' && isOldMatch) {
        const initResult = await this.initializeGame(match);
        if (initResult.success) {
          // Update the match object with the new game state
          const { data: updatedMatch } = await supabase
            .from('matches')
            .select(`
              *,
              player1:player1_id(id, username),
              player2:player2_id(id, username)
            `)
            .eq('id', matchId)
            .single();
          return updatedMatch || match;
        }
      }

      return match;
    } catch (error) {
      console.error('Error fetching match details:', error);
      this.currentMatchId = null; // Reset on error
      return null;
    }
  }

  /**
   * Set the current match ID (useful when loading a match in GameBoard)
   */
  setCurrentMatchId(matchId: string | null): void {
    this.currentMatchId = matchId;
  }

  /**
   * Get the current match ID
   */
  getCurrentMatchId(): string | null {
    return this.currentMatchId;
  }

  /**
   * Get available actions for current player
   */
  getAvailableActions(gameState: GameState, playerId: string): string[] {
    return this.gameEngine.getAvailableActions(gameState, playerId);
  }

  /**
   * Get game status
   */
  getGameStatus(gameState: GameState): any {
    return this.gameEngine.getGameStatus(gameState);
  }

  /**
   * Create a deck for a player (all 15 cards from the element)
   */
  private async createDeck(element: Element): Promise<Card[]> {
    try {
      // Get all 15 cards for the element
      const { data: elementCards, error } = await supabase
        .from('cards')
        .select('*')
        .eq('element', element)
        .order('id');

      if (error) {
        console.error('Database error fetching cards:', error);
        return this.createMockDeck(element);
      }

      if (!elementCards || elementCards.length === 0) {
        return this.createMockDeck(element);
      }

      // Get effects for these cards
      const cardIds = elementCards.map((card: any) => card.id);
      const { data: effects } = await supabase
        .from('card_effects')
        .select('*')
        .in('card_id', cardIds)
        .order('execution_order');

      // Attach effects to cards
      const deck: Card[] = elementCards.map((card: any) => {
        const cardEffects = effects?.filter(effect => effect.card_id === card.id) || [];
        return {
          ...card,
          effects: cardEffects
        };
      });

      // Shuffle deck
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }

      return deck;
    } catch (error) {
      console.error('Error creating deck:', error);
      return this.createMockDeck(element);
    }
  }

  /**
   * Create mock deck for testing
   */
  private createMockDeck(element: 'WATER' | 'EARTH' | 'FIRE' | 'AIR' | 'SHADOW' | 'LIGHTNING'): Card[] {

    // For mock data, we'll just return 15 cards based on element
    // In the real implementation, all 15 unique cards would be fetched from DB
    let deck: Card[] = [];
    
    if (element === 'WATER') {
      // Return a simplified mock deck of 15 water cards
      deck = Array(15).fill(null).map((_, index) => ({
        id: 16 + index,
        name: `Water Card ${index + 1}`,
        element: 'WATER' as const,
        description: 'Mock water card',
        effects: []
      }));
    } else if (element === 'EARTH') {
      // Return a simplified mock deck of 15 earth cards
      deck = Array(15).fill(null).map((_, index) => ({
        id: 31 + index,
        name: `Earth Card ${index + 1}`,
        element: 'EARTH' as const,
        description: 'Mock earth card',
        effects: []
      }));
    } else if (element === 'FIRE') {
      // Return a simplified mock deck of 15 fire cards
      deck = Array(15).fill(null).map((_, index) => ({
        id: 1 + index,
        name: `Fire Card ${index + 1}`,
        element: 'FIRE' as const,
        description: 'Mock fire card',
        effects: []
      }));
    } else if (element === 'AIR') {
      // Return a simplified mock deck of 15 air cards
      deck = Array(15).fill(null).map((_, index) => ({
        id: 46 + index,
        name: `Air Card ${index + 1}`,
        element: 'AIR' as const,
        description: 'Mock air card',
        effects: []
      }));
    } else if (element === 'SHADOW') {
      // Return a simplified mock deck of 15 shadow cards
      return Array.from({ length: 15 }, (_, index) => ({
        id: 400 + index + 1,
        name: `Shadow Card ${index + 1}`,
        element: 'SHADOW' as const,
        description: 'Mock shadow card',
        effects: []
      }));
    } else if (element === 'LIGHTNING') {
      // Return a simplified mock deck of 15 lightning cards
      return Array.from({ length: 15 }, (_, index) => ({
        id: 500 + index + 1,
        name: `Lightning Card ${index + 1}`,
        element: 'LIGHTNING' as const,
        description: 'Mock lightning card',
        effects: []
      }));
    }

    // Shuffle deck
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    return deck;
  }

  /**
   * Get winner ID from game state
   */
  private getWinnerId(gameState: GameState): string | null {
    if (gameState.phase !== 'GAME_OVER') return null;
    
    if (gameState.player1.hp <= 0) return gameState.player2.id;
    if (gameState.player2.hp <= 0) return gameState.player1.id;
    if (gameState.player1.position < 0 || gameState.player1.position >= 23) return gameState.player2.id;
    if (gameState.player2.position < 0 || gameState.player2.position >= 23) return gameState.player1.id;
    
    return null;
  }
}

// Export singleton instance
export const gameService = new GameService();