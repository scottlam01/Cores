// Main Game Engine - Integrates all new systems
import type { GameState, Card, PlayerState } from '../types/effect-system';
import { StatusManager } from './status-manager';
import { ConditionEvaluator } from './condition-evaluator';
import { EffectResolver } from './effect-resolver';
import { TurnManager } from './turn-manager';
import { GameLogger } from './game-logger';
import { generateUUID } from '../utils/uuid';

export class GameEngine {
  private statusManager: StatusManager;
  private conditionEvaluator: ConditionEvaluator;
  private effectResolver: EffectResolver;
  private turnManager: TurnManager;
  private logger: GameLogger;
  
  constructor(enableLogging = true) {
    this.statusManager = new StatusManager();
    this.conditionEvaluator = new ConditionEvaluator();
    this.logger = new GameLogger(enableLogging);
    this.effectResolver = new EffectResolver(this.logger);
    this.turnManager = new TurnManager();
  }

  /**
   * Initialize a new game with two players
   */
  initializeGame(player1Data: Partial<PlayerState>, player2Data: Partial<PlayerState>): GameState {
    const player1: PlayerState = {
      id: '1',
      username: 'Player 1',
      hp: 20,
      maxHp: 20,
      position: 11, // Both players start at center position 11
      hand: [],
      discard: [],
      deck: [],
      armor: 0,
      cardsPlayedThisTurn: 0,
      canPlayAdditionalCards: false,
      canMulligan: true, // one mulligan per game for the starting hand
      ...player1Data
    };

    const player2: PlayerState = {
      id: '2',
      username: 'Player 2',
      hp: 20,
      maxHp: 20,
      position: 11, // Both players start at center position 11
      hand: [],
      discard: [],
      deck: [],
      armor: 0,
      cardsPlayedThisTurn: 0,
      canPlayAdditionalCards: false,
      canMulligan: true, // one mulligan per game for the starting hand
      ...player2Data
    };

    const gameState: GameState = {
      player1,
      player2,
      currentTurn: 'player1',
      turnNumber: 1,
      phase: 'SETUP',
      action_limit: 1,
      actions_used: 0,
      pending_next_card_modifiers: [],
      board: {
        positions: new Array(12).fill(null), // Two-track system: 0-11 positions
        barrier_tokens: []
      },
      activeEffects: [],
      field: {},
      tokens: [],
      fusionHistory: [],
      turnTimer: null,
      effectLog: []
    };

    // Set initial positions
    gameState.board.positions[player1.position] = player1.id;
    gameState.board.positions[player2.position] = player2.id;

    // Log game start
    this.logger.logGameStart(gameState);

    // Deal starting hands (3 cards each)
    console.log('Dealing starting hands...');
    let finalGameState = gameState;
    
    // Draw 3 cards for each player
    if (player1.deck && player1.deck.length > 0) {
      const beforeDraw = finalGameState.player1.hand.length;
      finalGameState = this.drawCards(finalGameState, player1.id, 3);
      const drewCount = finalGameState.player1.hand.length - beforeDraw;
      for (let i = beforeDraw; i < finalGameState.player1.hand.length; i++) {
        this.logger.logCardDraw(finalGameState, player1.username, finalGameState.player1.hand[i]);
      }
      console.log(`Player 1 drew ${drewCount} cards`);
    } else {
      console.warn('Player 1 has no deck to draw from');
    }
    
    if (player2.deck && player2.deck.length > 0) {
      const beforeDraw = finalGameState.player2.hand.length;
      finalGameState = this.drawCards(finalGameState, player2.id, 3);
      const drewCount = finalGameState.player2.hand.length - beforeDraw;
      for (let i = beforeDraw; i < finalGameState.player2.hand.length; i++) {
        this.logger.logCardDraw(finalGameState, player2.username, finalGameState.player2.hand[i]);
      }
      console.log(`Player 2 drew ${drewCount} cards`);
    } else {
      console.warn('Player 2 has no deck to draw from');
    }

    // Move to MAIN phase after setup
    finalGameState.phase = 'MAIN';

    console.log('Game initialized with new effect system - hands dealt');
    return finalGameState;
  }

  /**
   * Attempt to play a card
   */
  async playCard(gameState: GameState, cardId: number): Promise<GameState> {
    const currentPlayer = this.getCurrentPlayer(gameState);
    
    // Check if player can play card
    const canPlay = this.turnManager.canPlayCard(gameState, currentPlayer.id, cardId);
    if (!canPlay.valid) {
      this.logger.logValidationError(gameState, 'Play card', canPlay.reason || 'Cannot play card');
      throw new Error(canPlay.reason || 'Cannot play card');
    }

    // Find card in player's hand
    const cardIndex = currentPlayer.hand.findIndex((c: Card) => c.id === cardId);
    if (cardIndex === -1) {
      throw new Error('Card not found in hand');
    }

    const card = currentPlayer.hand[cardIndex];
    
    // Remove card from hand and add to discard
    const newGameState = { ...gameState };
    const newCurrentPlayer = { ...currentPlayer };
    newCurrentPlayer.hand = [...currentPlayer.hand];
    newCurrentPlayer.hand.splice(cardIndex, 1);
    newCurrentPlayer.discard = [...currentPlayer.discard, card];
    
    // Update player in game state
    if (currentPlayer.id === gameState.player1.id) {
      newGameState.player1 = newCurrentPlayer;
    } else {
      newGameState.player2 = newCurrentPlayer;
    }

    // Log card play
    this.logger.logCardPlay(newGameState, currentPlayer.username, card);
    console.log(`Playing card: ${card.name}`);
    
    // Resolve card effects
    const resolvedResult = await this.effectResolver.resolveCard(card, newGameState, currentPlayer.id);
    if (!resolvedResult.success) {
      throw new Error(`Failed to resolve card effects: ${resolvedResult.logs.join(', ')}`);
    }
    
    // Process card play (increment action counter)
    const finalGameState = this.turnManager.processCardPlay(resolvedResult.gameState, card.extra_play || false);
    
    // Check for win condition
    this.checkWinCondition(finalGameState);
    
    // Log game state after card play
    this.logger.logPlayerState(finalGameState);
    
    console.log(`Card effects: ${resolvedResult.logs.join(', ')}`);
    return finalGameState;
  }

  /**
   * Mulligan: once per game, a player may swap one card in their hand for a
   * new draw, or skip the chance. Only on their own turn, before they play a
   * card. Based on Scott's July 2025 MULLIGAN action (unmerged branch
   * devDiscardFix, commit 4665180).
   */
  mulligan(gameState: GameState, playerId: string, choice: { cardId?: number; skip?: boolean }): { gameState: GameState; log: string } {
    const player = this.getPlayer(gameState, playerId);
    if (!player) throw new Error('Player not found');
    if (this.getCurrentPlayer(gameState).id !== playerId) throw new Error('Not your turn');
    if (gameState.phase !== 'MAIN') throw new Error('Wrong game phase');
    if (!player.canMulligan) throw new Error('Mulligan already used');
    if (player.cardsPlayedThisTurn > 0) throw new Error('Mulligan must happen before you play a card');

    if (choice.skip) {
      player.canMulligan = false;
      return { gameState, log: `${player.username} kept their hand.` };
    }

    const index = player.hand.findIndex(c => c.id === choice.cardId);
    if (index === -1) throw new Error('Card not in hand');
    const [card] = player.hand.splice(index, 1);
    player.discard.push(card);
    player.canMulligan = false;
    const next = this.drawCards(gameState, playerId, 1);
    return { gameState: next, log: `${player.username} mulligans "${card.name}" and draws a new card.` };
  }

  /**
   * End current player's turn
   */
  endTurn(gameState: GameState): GameState {
    const currentPlayer = this.getCurrentPlayer(gameState);
    this.logger.logTurnEnd(gameState);
    console.log(`Ending turn for ${currentPlayer.username}`);
    
    // End turn using turn manager (which will start next turn)
    const newGameState = this.turnManager.endTurn(gameState);
    
    // Log the new turn start (already handled by startTurn)
    return newGameState;
  }

  /**
   * Start a new turn
   */
  startTurn(gameState: GameState): GameState {
    const newGameState = this.turnManager.startTurn(gameState);
    this.logger.logTurnStart(newGameState);
    return newGameState;
  }

  /**
   * Draw cards for a player
   */
  drawCards(gameState: GameState, playerId: string, count: number): GameState {
    const newGameState = { ...gameState };
    const player = this.getPlayer(newGameState, playerId);
    
    if (!player) {
      throw new Error('Player not found');
    }

    const newPlayer = { ...player };
    
    for (let i = 0; i < count; i++) {
      if (newPlayer.hand.length >= 5) break; // MAX_HAND_SIZE
      
      if (newPlayer.deck.length === 0) {
        // Shuffle discard pile into deck if deck is empty
        if (newPlayer.discard.length > 0) {
          newPlayer.deck = [...newPlayer.discard];
          newPlayer.discard = [];
          this.shuffleDeck(newPlayer.deck);
        } else {
          console.warn(`Player ${playerId} has no cards to draw`);
          break;
        }
      }
      
      if (newPlayer.deck.length > 0) {
        // Draw random card from deck (infinite deck system)
        const randomIndex = Math.floor(Math.random() * newPlayer.deck.length);
        const originalCard = newPlayer.deck[randomIndex];
        
        // Create instance with unique ID
        const cardInstance = {
          ...originalCard,
          instanceId: generateUUID()
        };
        
        newPlayer.hand.push(cardInstance);
      }
    }
    
    // Update player in game state
    if (playerId === newGameState.player1.id) {
      newGameState.player1 = newPlayer;
    } else {
      newGameState.player2 = newPlayer;
    }
    
    console.log(`Player ${playerId} drew ${count} cards`);
    return newGameState;
  }

  /**
   * Check if game is over
   */
  private checkWinCondition(gameState: GameState): void {
    // Check HP depletion
    if (gameState.player1.hp <= 0) {
      gameState.phase = 'GAME_OVER';
      this.logger.logGameEnd(gameState, gameState.player2.username, `${gameState.player1.username} HP depleted`);
      console.log(`Game over! ${gameState.player2.username} wins - ${gameState.player1.username} HP depleted`);
      return;
    }
    if (gameState.player2.hp <= 0) {
      gameState.phase = 'GAME_OVER';
      this.logger.logGameEnd(gameState, gameState.player1.username, `${gameState.player2.username} HP depleted`);
      console.log(`Game over! ${gameState.player1.username} wins - ${gameState.player2.username} HP depleted`);
      return;
    }
    
    // Check knocked off board - in two-track system, reaching position 0 or below means losing
    if (gameState.player1.position <= 0) {
      gameState.phase = 'GAME_OVER';
      this.logger.logGameEnd(gameState, gameState.player2.username, `${gameState.player1.username} reached the edge`);
      console.log(`Game over! ${gameState.player2.username} wins - ${gameState.player1.username} reached the edge`);
      return;
    }
    if (gameState.player2.position <= 0) {
      gameState.phase = 'GAME_OVER';
      this.logger.logGameEnd(gameState, gameState.player1.username, `${gameState.player2.username} reached the edge`);
      console.log(`Game over! ${gameState.player1.username} wins - ${gameState.player2.username} reached the edge`);
      return;
    }
  }

  /**
   * Get current player
   */
  private getCurrentPlayer(gameState: GameState): PlayerState {
    return gameState.currentTurn === 'player1' ? gameState.player1 : gameState.player2;
  }

  /**
   * Get player by ID
   */
  getPlayer(gameState: GameState, playerId: string): PlayerState | null {
    if (gameState.player1.id === playerId) return gameState.player1;
    if (gameState.player2.id === playerId) return gameState.player2;
    return null;
  }

  /**
   * Get opponent of specified player
   */
  private getOpponent(gameState: GameState, playerId: string): PlayerState | null {
    if (gameState.player1.id === playerId) return gameState.player2;
    if (gameState.player2.id === playerId) return gameState.player1;
    return null;
  }

  /**
   * Shuffle deck using Fisher-Yates algorithm
   */
  private shuffleDeck(deck: Card[]): void {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }

  /**
   * Get game state summary for debugging
   */
  getGameSummary(gameState: GameState): string {
    const player1 = gameState.player1;
    const player2 = gameState.player2;
    
    return `
=== GAME STATE ===
Turn ${gameState.turnNumber} - ${this.getCurrentPlayer(gameState).username}'s turn
Actions: ${gameState.actions_used}/${gameState.action_limit}
Phase: ${gameState.phase}

${player1.username}: ${player1.hp}/${player1.maxHp} HP, Position ${player1.position}
  Hand: ${player1.hand.length} cards
  Armor: ${player1.armor}
  Statuses: ${gameState.activeEffects.filter(s => s.target === 'player1').map(s => s.name).join(', ') || 'None'}

${player2.username}: ${player2.hp}/${player2.maxHp} HP, Position ${player2.position}
  Hand: ${player2.hand.length} cards
  Armor: ${player2.armor}
  Statuses: ${gameState.activeEffects.filter(s => s.target === 'player2').map(s => s.name).join(', ') || 'None'}

Barriers: ${gameState.board.barrier_tokens.length}
Pending Modifiers: ${gameState.pending_next_card_modifiers.length}
==================
    `.trim();
  }

  /**
   * Validate game state integrity
   */
  validateGameState(gameState: GameState): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    // Check player states
    const players = [gameState.player1, gameState.player2];
    for (const player of players) {
      if (player.position < 0 || player.position > 11) {
        errors.push(`Player ${player.id} position ${player.position} is out of bounds`);
      }
      
      if (player.hp < 0) {
        errors.push(`Player ${player.id} has negative HP`);
      }
      
      if (player.armor < 0) {
        errors.push(`Player ${player.id} has negative armor`);
      }
      
      if (player.hand.length > 5) {
        errors.push(`Player ${player.id} has too many cards in hand`);
      }
    }
    
    // Check turn state
    if (gameState.actions_used > gameState.action_limit + 5) { // Allow buffer for extra plays
      errors.push('Actions used exceeds reasonable limit');
    }
    
    // Check current turn validity
    if (!['player1', 'player2'].includes(gameState.currentTurn)) {
      errors.push('Invalid current turn value');
    }
    
    // Check phase
    if (!['SETUP', 'MAIN', 'END', 'GAME_OVER'].includes(gameState.phase)) {
      errors.push('Invalid game phase');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Get available actions for a player
   */
  getAvailableActions(gameState: GameState, playerId: string): string[] {
    return this.turnManager.getAvailableActions(gameState, playerId);
  }

  /**
   * Check if a player can play a card
   */
  canPlayCard(gameState: GameState, playerId: string, cardId?: number): { valid: boolean; reason?: string } {
    const result = this.turnManager.canPlayCard(gameState, playerId, cardId);
    return { valid: result.valid, reason: result.reason };
  }

  /**
   * Get remaining actions for current player
   */
  getRemainingActions(gameState: GameState): number {
    return this.turnManager.getRemainingActions(gameState);
  }

  /**
   * Apply status effect to a player
   */
  applyStatus(gameState: GameState, targetId: string, statusName: string, duration: number, params?: any): void {
    this.statusManager.applyStatus(gameState, targetId, statusName, duration, params);
  }

  /**
   * Get status effects for a player
   */
  getPlayerStatuses(gameState: GameState, playerId: string): any[] {
    return gameState.activeEffects.filter(effect => effect.target === (playerId === gameState.player1.id ? 'player1' : 'player2'));
  }

  /**
   * Create a copy of game state for safe mutations
   */
  cloneGameState(gameState: GameState): GameState {
    return JSON.parse(JSON.stringify(gameState));
  }

  /**
   * Get game logger instance
   */
  getLogger(): GameLogger {
    return this.logger;
  }

  /**
   * Export game logs
   */
  exportLogs(): string {
    return this.logger.exportAsText();
  }
}