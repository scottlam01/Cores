// Condition Evaluator - Handles all conditional patterns for effect resolution
import type { GameState, ConditionContext, BarrierToken } from '../types/effect-system';

export class ConditionEvaluator {
  
  /**
   * Evaluate a condition string against the current game state
   */
  async evaluate(
    condition: string | undefined, 
    gameState: GameState, 
    context: ConditionContext
  ): Promise<boolean> {
    if (!condition) return true;
    
    // Normalize condition string
    const normalizedCondition = condition.trim();
    
    // Check each condition pattern
    if (this.matchesPattern(normalizedCondition, 'if adjacent')) {
      return this.checkAdjacent(gameState, context.playerId);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if opponent hp ≤ (\\d+)')) {
      const match = /if opponent hp ≤ (\d+)/i.exec(normalizedCondition);
      const threshold = match ? parseInt(match[1]) : 10;
      return this.checkOpponentHPThreshold(gameState, context.playerId, threshold);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if opponent played damage last turn')) {
      return this.checkOpponentPlayedDamageLastTurn(gameState, context.playerId);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if opponent is (\\d+) or more spaces away')) {
      const match = /if opponent is (\d+) or more spaces away/i.exec(normalizedCondition);
      const distance = match ? parseInt(match[1]) : 3;
      return this.checkMinimumDistance(gameState, context.playerId, distance);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if there is a barrier between you and the opponent')) {
      return this.checkBarrierBetweenPlayers(gameState, context.playerId);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if adjacent after movement')) {
      // This condition is evaluated after movement effects
      // For now, check current adjacency (would be enhanced with movement tracking)
      return this.checkAdjacent(gameState, context.playerId);
    }
    
    if (this.matchesPattern(normalizedCondition, 'if (\\d+) or more spaces away from you')) {
      const match = /if (\d+) or more spaces away from you/i.exec(normalizedCondition);
      const distance = match ? parseInt(match[1]) : 3;
      return this.checkMinimumDistance(gameState, context.playerId, distance);
    }
    
    // Additional condition patterns from Cards.md
    if (this.matchesPattern(normalizedCondition, 'if each other card in your hand')) {
      return this.checkHandSize(gameState, context.playerId);
    }
    
    // Default to true for unknown conditions (with warning)
    console.warn(`Unknown condition pattern: "${condition}"`);
    return true;
  }

  /**
   * Check if condition matches a pattern (case-insensitive)
   */
  private matchesPattern(condition: string, pattern: string): boolean {
    const regex = new RegExp(pattern.replace(/\s+/g, '\\s+'), 'i');
    return regex.test(condition);
  }

  /**
   * Board layout: each player has their own track, numbered from 0 (their
   * edge) up to 11 (the centre), and the two 11s touch in the middle. On one
   * shared line, player 1's square is `position` and player 2's square is
   * `LAST_SQUARE - position`, so players side by side at 11 and 11 are 1 apart.
   */
  private static readonly LAST_SQUARE = 23;

  private boardSquare(gameState: GameState, playerId: string, position: number): number {
    const isPlayer1 = playerId === gameState.player1.id || playerId === 'player1';
    return isPlayer1 ? position : ConditionEvaluator.LAST_SQUARE - position;
  }

  /** Steps from one player to the other along the board (1 = side by side). */
  private distanceBetween(gameState: GameState, playerId: string): number {
    const player = this.getPlayer(gameState, playerId);
    const opponent = this.getOpponent(gameState, playerId);
    return Math.abs(
      this.boardSquare(gameState, player.id, player.position) -
      this.boardSquare(gameState, opponent.id, opponent.position));
  }

  /**
   * Check if players are adjacent (side by side, distance 1)
   */
  private checkAdjacent(gameState: GameState, playerId: string): boolean {
    return this.distanceBetween(gameState, playerId) === 1;
  }

  /**
   * Check if opponent HP is at or below threshold
   */
  private checkOpponentHPThreshold(gameState: GameState, playerId: string, threshold: number): boolean {
    const opponent = this.getOpponent(gameState, playerId);
    return opponent.hp <= threshold;
  }

  /**
   * Check if opponent played a damage effect on their last turn
   */
  private checkOpponentPlayedDamageLastTurn(gameState: GameState, playerId: string): boolean {
    const opponent = this.getOpponent(gameState, playerId);
    const lastTurn = gameState.turnNumber - 1;
    
    // Check effect log for damage effects from opponent on last turn
    return (gameState.damagePlays ?? []).some(
      play => play.turn === lastTurn && play.playerId === opponent.id);
  }

  /**
   * Check if players are at least the specified distance apart
   */
  private checkMinimumDistance(gameState: GameState, playerId: string, minDistance: number): boolean {
    return this.distanceBetween(gameState, playerId) >= minDistance;
  }

  /**
   * Check if there's a barrier between the two players
   */
  private checkBarrierBetweenPlayers(gameState: GameState, playerId: string): boolean {
    const player = this.getPlayer(gameState, playerId);
    const opponent = this.getOpponent(gameState, playerId);
    
    const a = this.boardSquare(gameState, player.id, player.position);
    const b = this.boardSquare(gameState, opponent.id, opponent.position);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);

    // A barrier is placed on its owner's square, on the owner's track, so it
    // counts as between the players while it sits from one player to the other.
    return gameState.board.barrier_tokens.some((barrier: BarrierToken) => {
      const square = this.boardSquare(gameState, barrier.owner, barrier.position);
      return square >= lo && square <= hi;
    });
  }

  /**
   * Check hand size for conditions like "for each other card in your hand"
   */
  private checkHandSize(gameState: GameState, playerId: string): boolean {
    const player = this.getPlayer(gameState, playerId);
    // Return true if player has cards in hand (excluding the card being played)
    return player.hand.length > 0;
  }

  /**
   * Get player by ID
   */
  private getPlayer(gameState: GameState, playerId: string) {
    if (gameState.player1.id === playerId) return gameState.player1;
    if (gameState.player2.id === playerId) return gameState.player2;
    throw new Error(`Player not found: ${playerId}`);
  }

  /**
   * Get opponent of the specified player
   */
  private getOpponent(gameState: GameState, playerId: string) {
    if (gameState.player1.id === playerId) return gameState.player2;
    if (gameState.player2.id === playerId) return gameState.player1;
    throw new Error(`Player not found: ${playerId}`);
  }

  /**
   * Check if condition should be evaluated after movement
   * (for conditions like "If adjacent after movement")
   */
  isPostMovementCondition(condition: string | undefined): boolean {
    if (!condition) return false;
    return this.matchesPattern(condition, 'if adjacent after movement');
  }

  /**
   * Get all supported condition patterns for debugging/validation
   */
  getSupportedPatterns(): string[] {
    return [
      'If adjacent',
      'If opponent HP ≤ X',
      'If opponent played damage last turn',
      'If opponent is X or more spaces away',
      'If there is a Barrier between you and the Opponent',
      'If adjacent after movement',
      'If X or more spaces away from you',
      'If each other card in your hand'
    ];
  }

  /**
   * Validate a condition string
   */
  validateCondition(condition: string): { valid: boolean; message?: string } {
    if (!condition) return { valid: true };
    
    const supportedPatterns = this.getSupportedPatterns();
    const normalizedCondition = condition.trim();
    
    // Check if condition matches any supported pattern
    for (const pattern of supportedPatterns) {
      const regexPattern = pattern
        .replace(/X/g, '\\d+')
        .replace(/\s+/g, '\\s+');
      
      if (new RegExp(regexPattern, 'i').test(normalizedCondition)) {
        return { valid: true };
      }
    }
    
    return { 
      valid: false, 
      message: `Unknown condition pattern: "${condition}". Supported patterns: ${supportedPatterns.join(', ')}` 
    };
  }
}