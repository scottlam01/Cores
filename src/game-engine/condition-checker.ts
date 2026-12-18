// Condition Checker - Evaluates card effect conditions
import type { GameState } from '../types/database';
import type { EffectContext } from './types';

export class ConditionChecker {
  private conditions = new Map<string, (gameState: GameState, context: EffectContext) => boolean>([
    ['IF_ADJACENT', this.checkAdjacent.bind(this)],
    ['IF_OPPONENT_HP_LE_10', this.checkOpponentHPThreshold.bind(this)],
    ['IF_ADJACENT_AFTER_MOVEMENT', this.checkAdjacentAfterMove.bind(this)],
    ['IF_DISTANCE_GE_3', this.checkDistance.bind(this)],
    ['IF_BARRIER_ON_FIELD', this.checkBarrierOnField.bind(this)],
    ['IF_AFTER_MOVEMENT', this.checkAfterMovement.bind(this)],
    ['IF_DISTANCE_LE_1', this.checkDistanceLE1.bind(this)],
  ]);

  async evaluate(
    condition: string | undefined,
    gameState: GameState,
    context: EffectContext
  ): Promise<boolean> {
    if (!condition) return true;

    const handler = this.conditions.get(condition);
    return handler ? handler(gameState, context) : true;
  }

  private checkAdjacent(gameState: GameState, context: EffectContext): boolean {
    const player = context.playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    const opponent = context.playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
    
    return Math.abs(player.position - opponent.position) === 1;
  }

  private checkOpponentHPThreshold(gameState: GameState, context: EffectContext): boolean {
    const opponent = context.playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
    return opponent.hp <= 10;
  }

  private checkAdjacentAfterMove(gameState: GameState, context: EffectContext): boolean {
    // This would need to be checked after movement effects are processed
    // For now, we'll check current adjacency
    return this.checkAdjacent(gameState, context);
  }

  private checkDistance(gameState: GameState, context: EffectContext): boolean {
    const player = context.playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    const opponent = context.playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
    
    return Math.abs(player.position - opponent.position) >= 3;
  }

  private checkBarrierOnField(gameState: GameState, _context: EffectContext): boolean {
    // Check if there are any barriers on the field
    return gameState.tokens.some(token => token.type === 'BARRIER');
  }

  private checkAfterMovement(_gameState: GameState, _context: EffectContext): boolean {
    // This condition is always true - it's used to indicate timing
    // The actual movement tracking would be handled by the effect chain
    return true;
  }

  private checkDistanceLE1(gameState: GameState, context: EffectContext): boolean {
    const player = context.playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    const opponent = context.playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
    
    return Math.abs(player.position - opponent.position) <= 1;
  }

  getSupportedConditions(): string[] {
    return Array.from(this.conditions.keys());
  }
}