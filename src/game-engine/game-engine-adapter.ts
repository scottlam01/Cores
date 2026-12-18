// Game Engine Adapter - Converts between database types and new effect system types
import { GameEngine as NewGameEngine } from './game-engine';
import type { 
  GameState as OldGameState, 
  Card as OldCard, 
  FieldToken,
  EffectLogEntry,
  TurnTimerState
} from '../types/database';
import type { 
  GameState as NewGameState, 
  Card as NewCard, 
  PlayerState as NewPlayerState 
} from '../types/effect-system';
import type { GameAction } from './types';

// The new engine state does not declare lastPlayedCards, but the UI reads it,
// so the adapter carries it alongside the engine state.
type LastPlayedCards = NonNullable<OldGameState['lastPlayedCards']>;
type NewGameStateWithLastPlayed = NewGameState & { lastPlayedCards?: LastPlayedCards };

export class GameEngineAdapter {
  private newEngine: NewGameEngine;

  constructor() {
    this.newEngine = new NewGameEngine();
  }

  /**
   * Initialize match with new system
   */
  async initializeMatch(player1: any, player2: any, deck1: OldCard[], deck2: OldCard[]): Promise<OldGameState> {
    console.log('🆕 Initializing match with NEW Effect System');

    // Convert old cards to new format
    const newDeck1 = this.convertCardsToNewFormat(deck1);
    const newDeck2 = this.convertCardsToNewFormat(deck2);

    // Initialize with new engine
    const newGameState = this.newEngine.initializeGame(
      this.convertPlayerToNewFormat(player1, newDeck1),
      this.convertPlayerToNewFormat(player2, newDeck2)
    );

    // Convert back to old format for frontend compatibility
    return this.convertToOldGameState(newGameState);
  }

  /**
   * Process action with new system
   */
  async processAction(gameState: OldGameState, action: GameAction): Promise<{ success: boolean; gameState: OldGameState; logs: string[] }> {
    console.log('🆕 Processing action with NEW Effect System:', action.type);

    try {
      // Convert to new format
      const newGameState = this.convertToNewGameState(gameState);
      let result;

      switch (action.type) {
        case 'PLAY_CARD': {
          const cardId = action.data?.cardId;
          if (!cardId) {
            return { success: false, gameState, logs: ['No card ID provided'] };
          }
          
          // Find the card being played to track it
          const playerId = action.playerId;
          
          // Correctly identify which player is playing
          let player;
          let playerKey: 'player1' | 'player2';
          if (playerId === newGameState.player1.id) {
            player = newGameState.player1;
            playerKey = 'player1';
          } else if (playerId === newGameState.player2.id) {
            player = newGameState.player2;
            playerKey = 'player2';
          } else {
            console.error('❌ Unknown player ID:', playerId);
            return { success: false, gameState, logs: ['Unknown player ID'] };
          }
          
          const cardBeingPlayed = player.hand.find(card => card.id === cardId);
          
          result = await this.newEngine.playCard(newGameState, cardId);
          
          // Track the last played card if the play was successful and we found the card
          if (result && cardBeingPlayed) {
            // Always preserve existing lastPlayedCards from current game state, then add new card
            const existingLastPlayed: LastPlayedCards = (newGameState as NewGameStateWithLastPlayed).lastPlayedCards ?? {};
            const updatedLastPlayed: LastPlayedCards = {
              ...existingLastPlayed,
              [playerKey]: this.convertCardToOldFormat(cardBeingPlayed),
            };
            (result as NewGameStateWithLastPlayed).lastPlayedCards = updatedLastPlayed;
            console.log('🎯 Tracked last played card:', playerKey, cardBeingPlayed.name, 'Player ID:', playerId);
            console.log('🎯 Existing cards:', existingLastPlayed);
            console.log('🎯 Updated lastPlayedCards:', updatedLastPlayed);
          }
          break;
        }

        case 'END_TURN':
          result = this.newEngine.endTurn(newGameState);
          break;

        case 'FORFEIT':
          result = { ...newGameState, phase: 'GAME_OVER' as const };
          break;
        
        case 'DISCARD_CARD': {
          const cardId = action.data?.cardId;
          const playerId = action.playerId;
        
          const newGS = this.convertToNewGameState(gameState);
          const player = this.newEngine.getPlayer(newGS, playerId);
        
          if (!player) {
            return { success: false, gameState, logs: ['Player not found'] };
          }
        
          const cardIndex = player.hand.findIndex(c => c.id === cardId);
          if (cardIndex === -1) {
            return { success: false, gameState, logs: ['Card not found in hand'] };
          }
        
          const [discardedCard] = player.hand.splice(cardIndex, 1);
          player.discard.push(discardedCard);
        
          const updatedGS = this.convertToOldGameState(newGS);
          return {
            success: true,
            gameState: updatedGS,
            logs: [`🗑️ ${player.username} discarded ${discardedCard.name}`]
          };
        }
        
        case 'DRAW_CARD': {
          const { count } = action.data || {};
          const playerId = action.playerId;
        
          const newGS = this.convertToNewGameState(gameState);
          const updatedGS = this.newEngine.drawCards(newGS, playerId, count || 1);
          const converted = this.convertToOldGameState(updatedGS);
        
          return {
            success: true,
            gameState: converted,
            logs: [`Drew ${count || 1} card(s)`]
          };
        }

        default:
          return { success: false, gameState, logs: [`Unknown action: ${action.type}`] };
      }

      // Convert back to old format
      const convertedGameState = this.convertToOldGameState(result);
      
      // For logging purposes: getting player and card being played
      // get player
      let player;
      if (action.playerId === newGameState.player1.id) {
        player = newGameState.player1;
      } else if (action.playerId === newGameState.player2.id) {
        player = newGameState.player2;
      }
      // get card being played
      const cardBeingPlayed = player?.hand.find(card => card.id === action.data?.cardId);

      // --- Log PLAY_CARD action ---
      if (action.type === 'PLAY_CARD' && player && cardBeingPlayed) {
        // return card played by player
        return {
          success: true,
          gameState: convertedGameState,
          logs: [`🃏 ${player.username} played <b>${cardBeingPlayed.name}</b>:<br/><i>${cardBeingPlayed.description}</i>`]
        };
      }
      // --- Log END_TURN action ---
      if(action.type === 'END_TURN'  && player ) {
        return {
        success: true,
        gameState: convertedGameState,
        logs: [`🔄 ${player.username} ended their turn`]
        };
      }
      // --- Log FORFEIT action ---
      if(action.type === 'FORFEIT'  && player ) {
        return {
          success: true,
          gameState: convertedGameState,
          logs: [`🏳️ ${player.username} forfeited the game`]
        };
      }
      // --- Log all other actions ---
      return {
        success: true,
        gameState: convertedGameState,
        logs: [`✅ NEW Effect System: ${action.type} completed`]
      };

    } catch (error) {
      console.error('New effect system error:', error);
      return {
        success: false,
        gameState,
        logs: [`❌ NEW Effect System error: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  /**
   * Get available actions
   */
  getAvailableActions(gameState: OldGameState, playerId: string): string[] {
    const newGameState = this.convertToNewGameState(gameState);
    return this.newEngine.getAvailableActions(newGameState, playerId);
  }

  /**
   * Get game status
   */
  getGameStatus(gameState: OldGameState): any {
    const newGameState = this.convertToNewGameState(gameState);
    
    // Check win conditions
    if (newGameState.player1.hp <= 0) {
      return {
        phase: 'GAME_OVER',
        winner: newGameState.player2.username,
        winReason: `${newGameState.player1.username} HP depleted`
      };
    }
    
    if (newGameState.player2.hp <= 0) {
      return {
        phase: 'GAME_OVER',
        winner: newGameState.player1.username,
        winReason: `${newGameState.player2.username} HP depleted`
      };
    }

    return {
      phase: newGameState.phase,
      winner: null,
      winReason: null
    };
  }

  /**
   * Convert old cards to new effect_steps format
   */
  private convertCardsToNewFormat(oldCards: OldCard[]): NewCard[] {
    return oldCards.map(card => {
      let effectSteps = this.convertEffectsToSteps(card.effects || []);
      
      // Fix known incorrect cards based on their descriptions
      if (card.name === 'Fortify' && card.description.includes('GAIN 2 Armor')) {
        // Fortify should be: "GAIN 2 Armor. When this Armor breaks from damage, DEAL 1 DAMAGE to the Opponent."
        effectSteps = [
          {
            type: 'GAIN_ARMOR',
            value: 2,
            target: 'SELF',
            modifiers: {
              onBreak: {
                type: 'DEAL_DAMAGE',
                value: 1,
                target: 'OPPONENT'
              }
            }
          }
        ];
      } else if (card.name === 'Steady Stance' && card.description.includes('GAIN 1 Armor')) {
        // Steady Stance: SIGNATURE that adds armor to next card
        effectSteps = [
          {
            type: 'SIGNATURE_BUFF',
            modifiers: {
              description: 'Your next card this turn gains: "GAIN 1 Armor that deals 1 DAMAGE back when broken."'
            }
          }
        ];
      } else if (card.name === 'Patient Defense' && card.description.includes('GAIN 1 Armor for each card')) {
        // Patient Defense: GAIN 1 Armor for each card in hand
        effectSteps = [
          {
            type: 'GAIN_ARMOR',
            value: 1, // This will be multiplied by hand size in the effect resolver
            target: 'SELF',
            modifiers: {
              perCardInHand: true,
              onBreak: {
                type: 'DEAL_DAMAGE',
                value: 0, // Will be calculated as half the armor gained
                target: 'OPPONENT',
                modifiers: {
                  halfArmorGained: true
                }
              }
            }
          }
        ];
      }
      
      return {
        id: card.id,
        name: card.name,
        element: card.element,
        description: card.description,
        effect_steps: effectSteps,
        extra_play: (card as any).extra_play || false
      };
    });
  }

  /**
   * Convert old effects to new effect_steps
   */
  private convertEffectsToSteps(oldEffects: any[]): any[] {
    const steps = oldEffects.map(effect => {
      // Parse additional_data if it's a string
      let modifiers = {};
      if (effect.additional_data) {
        try {
          // The additional_data field might be a JSON string
          if (typeof effect.additional_data === 'string') {
            // Try to parse as JSON first
            try {
              modifiers = JSON.parse(effect.additional_data);
            } catch {
              // If JSON parsing fails, handle legacy text formats
              modifiers = this.parseLegacyAdditionalData(effect.additional_data);
            }
          } else {
            modifiers = effect.additional_data;
          }
        } catch (e) {
          console.error('Failed to parse additional_data:', effect.additional_data, e);
          modifiers = {};
        }
      } else if (effect.metadata) {
        modifiers = effect.metadata;
      }

      const effectType = this.mapEffectType(effect.effect_type || effect.type);
      const step = {
        type: effectType,
        value: effect.value || effect.effect_value,
        target: this.mapTarget(effect.target),
        condition: effect.condition,
        modifiers
      };
      
      // Debug logging for armor effects
      if (effectType === 'GAIN_ARMOR') {
        console.log('Converting armor effect:', { effect, step });
      }
      
      return step;
    });
    
    return steps;
  }

  /**
   * Parse legacy text-based additional_data into proper modifier objects
   */
  private parseLegacyAdditionalData(textData: string): any {
    const modifiers: any = {};
    
    // Map common legacy text patterns to modifier objects
    switch (textData.trim().toLowerCase()) {
      // Movement modifiers
      case 'back':
      case 'backward':
        modifiers.direction = 'BACKWARD';
        break;
      
      case 'forward':
      case 'towards':
        modifiers.direction = 'TOWARDS_OPPONENT';
        break;
      
      // Status effects
      case 'immovable':
        modifiers.status = 'IMMOVABLE';
        modifiers.duration = 1;
        break;
      
      // Lightning card effects
      case 'next_card_move_2_towards':
        modifiers.nextCardModifier = {
          type: 'MOVE',
          value: 2,
          direction: 'TOWARDS_OPPONENT'
        };
        break;
      
      case 'next_card_deals_2_damage':
        modifiers.nextCardModifier = {
          type: 'DEAL_DAMAGE',
          value: 2
        };
        break;
      
      case 'next_card_deals_1_damage':
        modifiers.nextCardModifier = {
          type: 'DEAL_DAMAGE',
          value: 1
        };
        break;
      
      case 'next_card_damage+1':
        modifiers.nextCardModifier = {
          type: 'DAMAGE_BOOST',
          value: 1
        };
        break;
      
      case 'next_card_gains_armor_thorns':
        modifiers.nextCardModifier = {
          type: 'GAIN_ARMOR',
          value: 1,
          onBreak: {
            type: 'DEAL_DAMAGE',
            value: 1,
            target: 'OPPONENT'
          }
        };
        break;
      
      case 'next_card_ignores_negative_status':
        modifiers.nextCardModifier = {
          type: 'IGNORE_STATUS',
          statusType: 'negative'
        };
        break;
      
      // Shadow card effects
      case 'cannot_move':
        modifiers.preventMovement = true;
        break;
      
      case 'next_card_places_barrier':
        modifiers.nextCardModifier = {
          type: 'PLACE_BARRIER'
        };
        break;
      
      case 'barrier':
        modifiers.placeBarrier = true;
        break;
      
      case 'per_card_in_hand':
        modifiers.perCardInHand = true;
        break;
      
      case 'half_armor_when_breaks':
        modifiers.halfArmorOnBreak = true;
        break;
      
      case 'when_armor_breaks':
        modifiers.triggerOnArmorBreak = true;
        break;
      
      case 'immune_to_shove':
        modifiers.immuneToShove = true;
        break;
      
      default:
        console.warn(`Unknown legacy additional_data format: "${textData}"`);
        // Store the raw text as a fallback
        modifiers.rawText = textData;
    }
    
    return modifiers;
  }

  /**
   * Map old effect types to new ones
   */
  private mapEffectType(oldType: string): string {
    const mapping: Record<string, string> = {
      // New engine names map to themselves. Cards saved in a match's game
      // state already use these names, so without them a saved armor,
      // status, barrier or lose-HP step turned into damage on the next move.
      'DEAL_DAMAGE': 'DEAL_DAMAGE',
      'GAIN_ARMOR': 'GAIN_ARMOR',
      'PLACE_BARRIER': 'PLACE_BARRIER',
      'APPLY_STATUS': 'APPLY_STATUS',
      'LOSE_HP': 'LOSE_HP',
      'DEAL': 'DEAL_DAMAGE',
      'damage': 'DEAL_DAMAGE',
      'HEAL': 'HEAL',
      'heal': 'HEAL',
      'MOVE': 'MOVE',
      'move': 'MOVE',
      'SHOVE': 'SHOVE',
      'shove': 'SHOVE',
      'DRAW': 'DRAW',
      'draw': 'DRAW',
      'DISCARD': 'DISCARD',
      'discard': 'DISCARD',
      'GAIN': 'GAIN_ARMOR',
      'armor': 'GAIN_ARMOR',
      'PLACE': 'PLACE_BARRIER',
      'barrier': 'PLACE_BARRIER',
      'APPLY': 'APPLY_STATUS',
      'status': 'APPLY_STATUS',
      'EXTRA_PLAY': 'EXTRA_PLAY',
      'extra_play': 'EXTRA_PLAY',
      'SIGNATURE_BUFF': 'SIGNATURE_BUFF',
      'signature_buff': 'SIGNATURE_BUFF',
      'SIGNATURE': 'SIGNATURE_BUFF',
      'signature': 'SIGNATURE_BUFF',
      'LOSE': 'LOSE_HP',
      'lose': 'LOSE_HP',
      'DESTROY': 'DESTROY',
      'destroy': 'DESTROY'
    };
    return mapping[oldType] || 'DEAL_DAMAGE';
  }

  /**
   * Map old targets to new ones
   */
  private mapTarget(oldTarget: string): string {
    const mapping: Record<string, string> = {
      'self': 'SELF',
      'SELF': 'SELF',
      'opponent': 'OPPONENT',
      'OPPONENT': 'OPPONENT',
      'both': 'BOTH',
      'BOTH': 'BOTH'
    };
    return mapping[oldTarget] || 'OPPONENT';
  }

  /**
   * Convert old player to new format
   */
  private convertPlayerToNewFormat(oldPlayer: any, deck: NewCard[]): Partial<NewPlayerState> {
    return {
      id: oldPlayer.id,
      username: oldPlayer.username,
      hp: 20,
      maxHp: 20,
      position: 11, // Both players start at center position 11
      deck: deck,
      hand: [],
      discard: [],
      armor: 0
    };
  }

  /**
   * Convert new GameState to old format for frontend compatibility
   */
  private convertToOldGameState(newGameState: NewGameState): OldGameState {
    // Create compatible turn timer
    const turnTimer: TurnTimerState = {
      turnStartTime: Date.now(),
      turnDuration: 60,
      playerId: newGameState.currentTurn
    };

    // Create compatible effect log
    const effectLog: EffectLogEntry[] = (newGameState.effectLog || []).map((entry, index) => ({
      id: `effect-${index}`,
      turn: newGameState.turnNumber,
      playerId: newGameState.currentTurn,
      effectType: 'GAME_EVENT',
      description: typeof entry === 'string' ? entry : JSON.stringify(entry),
      timestamp: Date.now()
    }));

    // Create compatible field tokens
    const tokens: FieldToken[] = newGameState.board.barrier_tokens.map(barrier => ({
      id: barrier.id,
      type: 'BARRIER' as const,
      position: barrier.position,
      owner: barrier.owner as 'player1' | 'player2',
      health: barrier.health,
      createdTurn: barrier.createdTurn
    }));

    return {
      // Core game state
      turnNumber: newGameState.turnNumber,
      currentTurn: newGameState.currentTurn,
      phase: this.mapPhaseToOld(newGameState.phase),
      
      // Players (convert new format back to old)
      player1: {
        ...newGameState.player1,
        hand: this.convertCardsToOldFormat(newGameState.player1.hand),
        deck: this.convertCardsToOldFormat(newGameState.player1.deck),
        discard: this.convertCardsToOldFormat(newGameState.player1.discard),
        cardsPlayedThisTurn: newGameState.player1.cardsPlayedThisTurn || 0,
        canPlayAdditionalCards: newGameState.actions_used < newGameState.action_limit
      },
      player2: {
        ...newGameState.player2,
        hand: this.convertCardsToOldFormat(newGameState.player2.hand),
        deck: this.convertCardsToOldFormat(newGameState.player2.deck),
        discard: this.convertCardsToOldFormat(newGameState.player2.discard),
        cardsPlayedThisTurn: newGameState.player2.cardsPlayedThisTurn || 0,
        canPlayAdditionalCards: newGameState.actions_used < newGameState.action_limit
      },

      // Field and tokens
      field: { length: 23 },
      tokens,

      // Last played cards tracking
      lastPlayedCards: (newGameState as any).lastPlayedCards,

      // Engine-only state, kept so statuses and bonuses last between moves
      engine: {
        activeEffects: newGameState.activeEffects,
        pending_next_card_modifiers: newGameState.pending_next_card_modifiers,
        action_limit: newGameState.action_limit,
        actions_used: newGameState.actions_used
      },

      // Legacy fields for compatibility
      activeEffects: [],
      fusionHistory: newGameState.fusionHistory || [],
      turnTimer,
      effectLog
    };
  }

  /**
   * Convert old GameState to new format
   */
  private convertToNewGameState(oldGameState: OldGameState): NewGameState {
    const newGameState = {
      // Players
      player1: {
        ...oldGameState.player1,
        hand: this.convertCardsToNewFormat(oldGameState.player1.hand),
        deck: this.convertCardsToNewFormat(oldGameState.player1.deck),
        discard: this.convertCardsToNewFormat(oldGameState.player1.discard),
        cardsPlayedThisTurn: oldGameState.player1.cardsPlayedThisTurn || 0,
        canPlayAdditionalCards: oldGameState.player1.canPlayAdditionalCards || false
      },
      player2: {
        ...oldGameState.player2,
        hand: this.convertCardsToNewFormat(oldGameState.player2.hand),
        deck: this.convertCardsToNewFormat(oldGameState.player2.deck),
        discard: this.convertCardsToNewFormat(oldGameState.player2.discard),
        cardsPlayedThisTurn: oldGameState.player2.cardsPlayedThisTurn || 0,
        canPlayAdditionalCards: oldGameState.player2.canPlayAdditionalCards || false
      },

      // Turn management
      currentTurn: oldGameState.currentTurn,
      turnNumber: oldGameState.turnNumber,
      phase: this.mapPhaseToNew(oldGameState.phase),

      // New action system (derive from old system)
      // Use the current player's state, not always player1
      // Action limit should always be 1 unless modified by effects
      // Restore engine-only state saved by convertToOldGameState. Older saves
      // without it fall back to the base rules (1 play per turn).
      action_limit: oldGameState.engine?.action_limit ?? 1,
      actions_used: oldGameState.engine?.actions_used ?? (oldGameState[oldGameState.currentTurn].cardsPlayedThisTurn || 0),
      pending_next_card_modifiers: (oldGameState.engine?.pending_next_card_modifiers ?? []) as NewGameState['pending_next_card_modifiers'],

      // Board state
      board: {
        positions: new Array(23).fill(null),
        barrier_tokens: oldGameState.tokens?.filter(t => t.type === 'BARRIER').map(t => ({
          id: t.id,
          position: t.position,
          health: t.health || 3,
          owner: t.owner,
          createdTurn: t.createdTurn
        })) || []
      },
      activeEffects: (oldGameState.engine?.activeEffects ?? []) as NewGameState['activeEffects'],

      // Legacy compatibility
      field: oldGameState.field,
      tokens: oldGameState.tokens || [],
      fusionHistory: oldGameState.fusionHistory || [],
      turnTimer: oldGameState.turnTimer,
      effectLog: (oldGameState.effectLog || []).map(entry => entry.description)
    };

    // Preserve last played cards if they exist
    if (oldGameState.lastPlayedCards) {
      (newGameState as any).lastPlayedCards = oldGameState.lastPlayedCards;
    }

    return newGameState;
  }

  /**
   * Convert new cards to old format
   */
  private convertCardsToOldFormat(newCards: NewCard[]): OldCard[] {
    return newCards.map(card => this.convertCardToOldFormat(card));
  }

  /**
   * Convert a single new card to old format
   */
  private convertCardToOldFormat(card: NewCard): OldCard {
    return {
      id: card.id,
      name: card.name,
      element: card.element,
      description: card.description,
      extra_play: card.extra_play || false,
      effects: card.effect_steps?.map((step, index) => ({
        id: index,
        card_id: card.id,
        type: step.type as any,
        target: step.target as any,
        effect_value: step.value,
        execution_order: index,
        condition: step.condition,
        additional_data: JSON.stringify(step.modifiers || {})
      }))
    } as any;
  }

  /**
   * Map new phase to old phase
   */
  private mapPhaseToOld(newPhase: string): any {
    const mapping: Record<string, string> = {
      'SETUP': 'SETUP',
      'MAIN': 'MAIN',
      'END': 'END',
      'GAME_OVER': 'GAME_OVER'
    };
    return mapping[newPhase] || 'MAIN';
  }

  /**
   * Map old phase to new phase
   */
  private mapPhaseToNew(oldPhase: string): any {
    const mapping: Record<string, string> = {
      'SETUP': 'SETUP',
      'DRAW': 'MAIN',
      'MAIN': 'MAIN',
      'END': 'END',
      'OPPONENT_TURN': 'MAIN',
      'GAME_OVER': 'GAME_OVER'
    };
    return mapping[oldPhase] || 'MAIN';
  }
}