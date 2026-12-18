// Turn Manager - New action limit system for game engine rework
import type { GameState, ValidationResult } from '../types/effect-system';
import { StatusManager } from './status-manager';
import { generateUUID } from '../utils/uuid';

export class TurnManager {
  private statusManager: StatusManager;

  constructor() {
    this.statusManager = new StatusManager();
  }

  /**
   * Start a new turn - implements the core turn structure from specification
   */
  startTurn(gameState: GameState): GameState {
    const currentPlayer = this.getCurrentPlayer(gameState);
    
    // Each turn starts with action_limit = 1 (user)
    gameState.action_limit = 1;
    gameState.actions_used = 0;
    
    // Clear pending_next_card_modifiers at start of turn
    gameState.pending_next_card_modifiers = [];
    
    // Reset legacy fields for compatibility
    currentPlayer.cardsPlayedThisTurn = 0;
    currentPlayer.canPlayAdditionalCards = false;
    
    // Process turn start status effects
    this.statusManager.processTurnStartEffects(gameState);
    
    // Draw card (skip on first few turns)
    if (gameState.turnNumber > 2) { // Both players get first turn without draw
      if (!currentPlayer.fusionPenalty) {
        this.drawCard(currentPlayer);
      } else {
        // Clear fusion penalty after skipping draw
        currentPlayer.fusionPenalty = false;
      }
    }
    
    gameState.phase = 'MAIN';
    
    console.log(`Turn ${gameState.turnNumber} started for ${currentPlayer.username}`);
    console.log(`Action limit: ${gameState.action_limit}, Actions used: ${gameState.actions_used}`);
    
    return gameState;
  }

  /**
   * End current turn and switch to opponent
   */
  endTurn(gameState: GameState): GameState {
    console.log(`Ending turn for ${this.getCurrentPlayer(gameState).username}`);
    
    // Clear pending_next_card_modifiers at end of turn
    this.statusManager.clearPendingModifiers(gameState);
    
    // Reset action_limit = 1 for next turn
    gameState.action_limit = 1;
    gameState.actions_used = 0;
    
    // Tick status durations, remove expired
    this.statusManager.tickStatusEffects(gameState);
    
    // Switch turns
    gameState.currentTurn = gameState.currentTurn === 'player1' ? 'player2' : 'player1';
    gameState.turnNumber += 1;
    
    console.log(`Status summary: ${this.statusManager.getStatusSummary(gameState)}`);
    
    // Automatically start the next player's turn
    return this.startTurn(gameState);
  }

  /**
   * Validate if a player can play a card based on new action limit system
   */
  canPlayCard(gameState: GameState, playerId: string, cardId?: number): ValidationResult {
    const currentPlayer = this.getCurrentPlayer(gameState);
    
    // Check if it's player's turn
    if (currentPlayer.id !== playerId) {
      return { valid: false, reason: 'Not your turn' };
    }
    
    // Check if game is in correct phase
    if (gameState.phase !== 'MAIN') {
      return { valid: false, reason: 'Wrong game phase' };
    }
    
    // Check action limit - A player may play further cards until actions_used >= action_limit
    if (gameState.actions_used >= gameState.action_limit) {
      return { valid: false, reason: `No actions remaining (${gameState.actions_used}/${gameState.action_limit})` };
    }
    
    // Check if card exists in hand (if cardId provided)
    if (cardId !== undefined) {
      const cardInHand = currentPlayer.hand.find(card => card.id === cardId);
      if (!cardInHand) {
        return { valid: false, reason: 'Card not in hand' };
      }
    }
    
    return { valid: true };
  }

  /**
   * Process a card play - increment actions used
   */
  processCardPlay(gameState: GameState, cardHasExtraPlay: boolean = false): GameState {
    // A player may play further cards on that turn until actions_used >= action_limit
    const newGameState = { ...gameState };
    newGameState.actions_used += 1;
    
    // Update legacy field for compatibility
    const currentPlayer = this.getCurrentPlayer(newGameState);
    currentPlayer.cardsPlayedThisTurn += 1;
    
    // EXTRA_PLAY is handled by the EffectResolver when the effect executes
    // We don't increment action_limit here to avoid double-counting
    
    console.log(`Card played. Actions used: ${newGameState.actions_used}/${newGameState.action_limit}`);
    return newGameState;
  }

  /**
   * Check if player has remaining actions
   */
  hasRemainingActions(gameState: GameState): boolean {
    return gameState.actions_used < gameState.action_limit;
  }

  /**
   * Get remaining actions for current player
   */
  getRemainingActions(gameState: GameState): number {
    return Math.max(0, gameState.action_limit - gameState.actions_used);
  }

  /**
   * Force end turn (for timeout or forfeit)
   */
  forceEndTurn(gameState: GameState, reason: string = 'forced'): GameState {
    console.log(`Force ending turn: ${reason}`);
    return this.endTurn(gameState);
  }

  /**
   * Get current player
   */
  getCurrentPlayer(gameState: GameState) {
    return gameState.currentTurn === 'player1' ? gameState.player1 : gameState.player2;
  }

  /**
   * Get opponent of current player
   */
  getCurrentOpponent(gameState: GameState) {
    return gameState.currentTurn === 'player1' ? gameState.player2 : gameState.player1;
  }

  /**
   * Check if it's a specific player's turn
   */
  isPlayerTurn(gameState: GameState, playerId: string): boolean {
    return this.getCurrentPlayer(gameState).id === playerId;
  }

  /**
   * Draw a card for a player (infinite deck system)
   */
  private drawCard(player: any): void {
    if (player.hand.length >= 5) return; // MAX_HAND_SIZE
    
    if (player.deck.length > 0) {
      // Draw random card from deck pool (infinite deck system)
      const randomIndex = Math.floor(Math.random() * player.deck.length);
      const originalCard = player.deck[randomIndex];
      
      // Create instance with unique ID
      const cardInstance = {
        ...originalCard,
        instanceId: generateUUID()
      };
      
      player.hand.push(cardInstance);
      console.log(`${player.username} draws ${originalCard.name}`);
    }
  }

  /**
   * Get turn summary for debugging
   */
  getTurnSummary(gameState: GameState): string {
    const currentPlayer = this.getCurrentPlayer(gameState);
    const remainingActions = this.getRemainingActions(gameState);
    const statusSummary = this.statusManager.getStatusSummary(gameState);
    
    return `Turn ${gameState.turnNumber} - ${currentPlayer.username} (${remainingActions} actions left) - Status: ${statusSummary}`;
  }

  /**
   * Validate turn state integrity
   */
  validateTurnState(gameState: GameState): ValidationResult {
    const errors: string[] = [];
    
    // Check action limits
    if (gameState.action_limit < 1) {
      errors.push('Action limit cannot be less than 1');
    }
    
    if (gameState.actions_used < 0) {
      errors.push('Actions used cannot be negative');
    }
    
    if (gameState.actions_used > gameState.action_limit + 5) { // Allow some buffer for extra plays
      errors.push(`Actions used (${gameState.actions_used}) exceeds reasonable limit`);
    }
    
    // Check pending modifiers
    if (gameState.pending_next_card_modifiers.length > 10) {
      errors.push('Too many pending modifiers (possible infinite loop)');
    }
    
    // Check turn number
    if (gameState.turnNumber < 1) {
      errors.push('Turn number must be positive');
    }
    
    return {
      valid: errors.length === 0,
      reason: errors.length > 0 ? errors.join('; ') : undefined
    };
  }

  /**
   * Reset turn state (for testing or game restart)
   */
  resetTurnState(gameState: GameState): void {
    gameState.action_limit = 1;
    gameState.actions_used = 0;
    gameState.pending_next_card_modifiers = [];
    gameState.turnNumber = 1;
    gameState.currentTurn = 'player1';
    gameState.phase = 'SETUP';
    
    // Reset player turn state
    gameState.player1.cardsPlayedThisTurn = 0;
    gameState.player1.canPlayAdditionalCards = false;
    gameState.player2.cardsPlayedThisTurn = 0;
    gameState.player2.canPlayAdditionalCards = false;
    
    console.log('Turn state reset');
  }

  /**
   * Handle special turn events (like fusion penalty)
   */
  applyTurnPenalty(gameState: GameState, playerId: string, penaltyType: 'skipDraw' | 'skipTurn'): void {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    switch (penaltyType) {
      case 'skipDraw':
        player.fusionPenalty = true;
        console.log(`${player.username} will skip next draw phase`);
        break;
      case 'skipTurn':
        // Force end current turn if it's this player's turn
        if (this.isPlayerTurn(gameState, playerId)) {
          this.forceEndTurn(gameState, 'turn penalty');
        }
        break;
    }
  }

  /**
   * Get available actions for a player (for UI)
   */
  getAvailableActions(gameState: GameState, playerId: string): string[] {
    const actions: string[] = [];
    
    if (gameState.phase === 'GAME_OVER') {
      return [];
    }
    
    if (this.isPlayerTurn(gameState, playerId)) {
      const canPlay = this.canPlayCard(gameState, playerId);
      
      if (canPlay.valid) {
        actions.push('PLAY_CARD');
      }
      
      actions.push('END_TURN');
    }
    
    actions.push('FORFEIT');
    
    return actions;
  }
}