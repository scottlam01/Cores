import type { Match, GameState, Card, CardEffect } from '../types/database';

/**
 * Type guard to check if a value is defined (not null or undefined)
 */
export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/**
 * Type guard to check if a match is in progress
 */
export function isMatchInProgress(match: Match): boolean {
  return match.status === 'IN_PROGRESS' && isDefined(match.game_state);
}

/**
 * Type guard to check if a match is ready to start
 */
export function isMatchReady(match: Match): boolean {
  return (
    match.status === 'WAITING_FOR_PLAYER' &&
    isDefined(match.player1_id) &&
    isDefined(match.player2_id)
  );
}

/**
 * Type guard to check if a game state is valid
 */
export function isValidGameState(gameState: unknown): gameState is GameState {
  if (!gameState || typeof gameState !== 'object') return false;
  
  const state = gameState as GameState;
  return (
    isDefined(state.player1) &&
    isDefined(state.player2) &&
    isDefined(state.field) &&
    isDefined(state.currentTurn) &&
    isDefined(state.turnNumber) &&
    isDefined(state.phase)
  );
}

/**
 * Type guard to check if a card has effects
 */
export function hasCardEffects(card: Card): card is Card & { effects: CardEffect[] } {
  return isDefined(card.effects) && card.effects.length > 0;
}

/**
 * Type guard for error objects
 */
export function isError(error: unknown): error is Error {
  return error instanceof Error;
}

/**
 * Type guard for Supabase error responses
 */
export function isSupabaseError(error: unknown): error is { message: string; code?: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as any).message === 'string'
  );
}

/**
 * Safe JSON parse with type guard
 */
export function safeJsonParse<T>(json: string, validator: (data: unknown) => data is T): T | null {
  try {
    const parsed = JSON.parse(json);
    return validator(parsed) ? parsed : null;
  } catch {
    return null;
  }
}