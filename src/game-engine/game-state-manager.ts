// Game State Manager - Handles game initialization and state management
import type {
  GameState,
  PlayerState,
  Card,
  User,
  FieldState,
  TurnTimerState
} from '../types/database';
import {
  BATTLEFIELD_LENGTH,
  CENTER_POSITION,
  STARTING_HP,
  MAX_HAND_SIZE,
  TURN_DURATION
} from './types';
import { generateUUID } from '../utils/uuid';

export class GameStateManager {
  
  /**
   * Initialize a new game state when both players join
   */
  initializeGameState(
    player1: User, 
    player2: User, 
    player1Deck: Card[], 
    player2Deck: Card[]
  ): GameState {
    const gameState: GameState = {
      player1: this.createPlayerState(player1, player1Deck, true),
      player2: this.createPlayerState(player2, player2Deck, false),
      field: this.createFieldState(),
      currentTurn: 'player1', // Player 1 always goes first
      turnNumber: 1,
      phase: 'SETUP',
      
      // Advanced mechanics
      tokens: [],
      activeEffects: [],
      fusionHistory: [],
      turnTimer: this.createTurnTimer('player1'),
      effectLog: []
    };

    // Deal starting hands (3 cards each)
    this.dealStartingHands(gameState);

    return gameState;
  }

  /**
   * Create initial player state
   */
  private createPlayerState(user: User, deck: Card[], _isPlayer1: boolean): PlayerState {
    return {
      id: user.id,
      username: user.username,
      hp: STARTING_HP,
      maxHp: STARTING_HP,
      position: CENTER_POSITION, // Both players start in center
      hand: [],
      deck: [...deck], // Copy the deck
      discard: [],
      armor: 0,
      
      // Turn-based restrictions
      cardsPlayedThisTurn: 0,
      canPlayAdditionalCards: false,
      
      // Advanced player state
      signatureActive: undefined,
      fusionPenalty: false
    };
  }

  /**
   * Create initial field state
   */
  private createFieldState(): FieldState {
    return {
      length: BATTLEFIELD_LENGTH
    };
  }

  /**
   * Create turn timer state
   */
  private createTurnTimer(playerId: string): TurnTimerState {
    return {
      turnStartTime: Date.now(),
      turnDuration: TURN_DURATION,
      playerId,
      timeRemaining: TURN_DURATION,
      paused: false
    };
  }

  /**
   * Deal starting hands to both players
   */
  private dealStartingHands(gameState: GameState): void {
    this.drawCards(gameState.player1, 3);
    this.drawCards(gameState.player2, 3);
  }

  /**
   * Draw cards for a player (infinite deck system)
   */
  drawCards(player: PlayerState, count: number): number {
    let drawn = 0;
    
    for (let i = 0; i < count && player.hand.length < MAX_HAND_SIZE; i++) {
      if (player.deck.length > 0) {
        // Draw random card from deck pool (infinite deck)
        const randomIndex = Math.floor(Math.random() * player.deck.length);
        const originalCard = player.deck[randomIndex];
        
        // Create deep copy of the card including effects
        const cardInstance = {
          ...originalCard,
          effects: originalCard.effects ? [...originalCard.effects] : [],
          instanceId: generateUUID()
        };
        
        console.log(`Drawing card: ${cardInstance.name} with ${cardInstance.effects.length} effects`);
        
        player.hand.push(cardInstance as Card);
        drawn++;
      }
    }
    
    return drawn;
  }

  /**
   * Start a new turn
   */
  startTurn(gameState: GameState): GameState {
    const currentPlayer = gameState.currentTurn === 'player1' ? gameState.player1 : gameState.player2;
    
    // Reset turn-based restrictions
    currentPlayer.cardsPlayedThisTurn = 0;
    currentPlayer.canPlayAdditionalCards = false;  // Always false unless a specific card effect sets it
    
    // Process turn start effects
    this.processTurnStartEffects(gameState);
    
    // Draw card (skip on first turn)
    if (gameState.turnNumber > 2) { // Both players get first turn without draw
      if (!currentPlayer.fusionPenalty) {
        this.drawCards(currentPlayer, 1);
      } else {
        // Clear fusion penalty after skipping draw
        currentPlayer.fusionPenalty = false;
      }
    }
    
    // Update turn timer
    gameState.turnTimer = {
      turnStartTime: Date.now(),
      turnDuration: TURN_DURATION,
      playerId: currentPlayer.id,
      timeRemaining: TURN_DURATION,
      paused: false
    };
    
    gameState.phase = 'MAIN';
    
    return gameState;
  }

  /**
   * End current turn and switch to opponent
   */
  endTurn(gameState: GameState): GameState {
    // Process end of turn effects
    this.processTurnEndEffects(gameState);
    
    // Switch turns
    gameState.currentTurn = gameState.currentTurn === 'player1' ? 'player2' : 'player1';
    gameState.turnNumber += 1;
    gameState.phase = 'END';
    
    return gameState;
  }

  /**
   * Process effects that trigger at turn start
   */
  private processTurnStartEffects(gameState: GameState): void {
    // Reduce duration of active effects
    gameState.activeEffects = gameState.activeEffects.map(effect => ({
      ...effect,
      duration: effect.duration - 1
    })).filter(effect => effect.duration > 0);
    
    // Process token turn start effects
    for (const token of gameState.tokens) {
      if (token.effect?.trigger === 'ON_TURN_START') {
        // Process token effect (simplified)
        console.log(`Token ${token.type} at position ${token.position} triggers`);
      }
    }
  }

  /**
   * Process effects that trigger at turn end
   */
  private processTurnEndEffects(gameState: GameState): void {
    // Remove expired tokens
    gameState.tokens = gameState.tokens.filter(token => {
      if (token.duration !== undefined) {
        token.duration -= 1;
        return token.duration > 0;
      }
      return true;
    });
    
    // Process token turn end effects
    for (const token of gameState.tokens) {
      if (token.effect?.trigger === 'ON_TURN_END') {
        // Process token effect (simplified)
        console.log(`Token ${token.type} at position ${token.position} triggers at turn end`);
      }
    }
  }

  /**
   * Check win conditions
   */
  checkWinConditions(gameState: GameState): { winner?: string; reason?: string } | null {
    // Check HP depletion
    if (gameState.player1.hp <= 0) {
      return { winner: gameState.player2.id, reason: 'HP depleted' };
    }
    if (gameState.player2.hp <= 0) {
      return { winner: gameState.player1.id, reason: 'HP depleted' };
    }
    
    // Check if players are knocked off the board - in two-track system, reaching position 0 or below means losing
    if (gameState.player1.position <= 0) {
      return { winner: gameState.player2.id, reason: 'Player 1 reached the edge' };
    }
    if (gameState.player2.position <= 0) {
      return { winner: gameState.player1.id, reason: 'Player 2 reached the edge' };
    }
    
    return null;
  }

  /**
   * Validate if a card can be played
   */
  canPlayCard(gameState: GameState, playerId: string, cardId: number): { valid: boolean; reason?: string } {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    // Check if it's player's turn
    const isPlayerTurn = (gameState.currentTurn === 'player1' && playerId === gameState.player1.id) ||
                        (gameState.currentTurn === 'player2' && playerId === gameState.player2.id);
    
    if (!isPlayerTurn) {
      return { valid: false, reason: 'Not your turn' };
    }
    
    // Check if card is in hand
    const cardInHand = player.hand.find(card => card.id === cardId);
    if (!cardInHand) {
      return { valid: false, reason: 'Card not in hand' };
    }
    
    // Check if game is in correct phase
    if (gameState.phase !== 'MAIN') {
      return { valid: false, reason: 'Wrong game phase' };
    }
    
    // Enforce "one card per turn" rule unless player can play additional cards
    if (player.cardsPlayedThisTurn >= 1 && !player.canPlayAdditionalCards) {
      return { valid: false, reason: 'You can only play one card per turn' };
    }
    
    // If player has canPlayAdditionalCards, they can play exactly 2 cards total
    if (player.canPlayAdditionalCards && player.cardsPlayedThisTurn >= 2) {
      return { valid: false, reason: 'You have already used your additional card play' };
    }
    
    return { valid: true };
  }

  /**
   * Remove a card from player's hand
   */
  removeCardFromHand(gameState: GameState, playerId: string, cardId: number): Card | null {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    const cardIndex = player.hand.findIndex(card => card.id === cardId);
    if (cardIndex === -1) return null;
    
    const [card] = player.hand.splice(cardIndex, 1);
    player.discard.push(card);
    
    return card;
  }

  /**
   * Get current turn time remaining
   */
  getTurnTimeRemaining(gameState: GameState): number {
    if (gameState.turnTimer.paused) {
      return gameState.turnTimer.timeRemaining || 0;
    }
    
    const elapsed = (Date.now() - gameState.turnTimer.turnStartTime) / 1000;
    const remaining = Math.max(0, gameState.turnTimer.turnDuration - elapsed);
    
    return remaining;
  }

  /**
   * Check if turn timer has expired
   */
  isTurnTimerExpired(gameState: GameState): boolean {
    return this.getTurnTimeRemaining(gameState) <= 0;
  }

  /**
   * Create a deep copy of game state for safe mutations
   */
  cloneGameState(gameState: GameState): GameState {
    return JSON.parse(JSON.stringify(gameState));
  }
}