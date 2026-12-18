// Game Engine Types
import type { GameState, Card, CardEffect } from '../types/database';

export interface EffectParams {
  effect: CardEffect;
  sourceCard: Card;
  playerId: string;
  targetId?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings?: string[];
}

export interface EffectContext {
  sourceCard: Card;
  playerId: string;
  targetId?: string;
  turnNumber: number;
  phase: string;
}

export interface GameAction {
  type: 'PLAY_CARD' | 'END_TURN' | 'FORFEIT' | 'PERFORM_FUSION' | "DISCARD_CARD" | "DRAW_CARD";
  matchId: string;
  playerId: string;
  data?: any;
}

export interface CardPlayAction extends GameAction {
  type: 'PLAY_CARD';
  data: {
    cardId: number;
    targetData?: any;
  };
}

export interface FusionAction extends GameAction {
  type: 'PERFORM_FUSION';
  data: {
    cardIds: number[];
  };
}

export interface WinCondition {
  type: 'HP_DEPLETED' | 'KNOCKED_OFF_BOARD' | 'FORFEIT';
  winnerId: string;
  loserId: string;
  description: string;
}

export interface EffectExecutionResult {
  success: boolean;
  gameState: GameState;
  logs: string[];
  triggeredEffects?: EffectParams[];
}

export interface KeywordHandler {
  keyword: string;
  validate(params: EffectParams, gameState: GameState): ValidationResult;
  execute(params: EffectParams, gameState: GameState): EffectExecutionResult;
}

export interface GameEngineError extends Error {
  code: string;
  context?: any;
}

export interface FusionRecord {
  id: string;
  cardId: number;
  playerId: string;
  turn: number;
  fusedCards: number[];
}

// Constants
export const BATTLEFIELD_LENGTH = 12; // Two-track system: positions 0-11 for each player
export const CENTER_POSITION = 11; // Both players start at position 11
export const EDGE_POSITION = 0; // Both players lose if they reach position 0
export const MAX_HAND_SIZE = 5;
export const STARTING_HP = 20;
export const TURN_DURATION = 60; // seconds