// New Effect System Types for Game Engine Rework
// Based on the specification for sequential effect resolution

export type EffectType =
  | 'DEAL_DAMAGE'
  | 'HEAL'
  | 'MOVE'
  | 'SHOVE'
  | 'DRAW'
  | 'DISCARD'
  | 'GAIN_ARMOR'
  | 'PLACE_BARRIER'
  | 'APPLY_STATUS'
  | 'EXTRA_PLAY'
  | 'SIGNATURE_BUFF'
  | 'LOSE_HP'
  | 'DESTROY';

export type EffectTarget = 'SELF' | 'OPPONENT' | 'BOTH';

export interface EffectStep {
  type: EffectType;
  value?: number;
  target?: EffectTarget;
  condition?: string;
  modifiers?: Record<string, any>;
}

export interface Card {
  id: number;
  name: string;
  element: 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING';
  description: string;
  effect_steps: EffectStep[];
  extra_play?: boolean;
}

export interface Status {
  name: string;
  duration: number;
  params: Record<string, any>;
  target: 'player1' | 'player2';
  source: string;
  appliedTurn: number;
}

export interface BarrierToken {
  id: string;
  position: number;
  health: number;
  owner: string;
  createdTurn: number;
}

export interface BoardState {
  positions: (string | null)[]; // 12 positions per track, player IDs or null
  barrier_tokens: BarrierToken[];
}

export interface GameState {
  // Player states
  player1: PlayerState;
  player2: PlayerState;
  
  // Turn management
  currentTurn: 'player1' | 'player2';
  turnNumber: number;
  phase: 'SETUP' | 'MAIN' | 'END' | 'GAME_OVER';
  
  // New action system
  action_limit: number;
  actions_used: number;
  pending_next_card_modifiers: EffectStep[]; // FIFO queue
  
  // Board and effects
  board: BoardState;
  activeEffects: Status[];
  // Turns on which each player played a card that damages the opponent.
  // Read by "If opponent played damage last turn".
  damagePlays?: { playerId: string; turn: number }[];
  
  // Legacy compatibility
  field: any;
  tokens: any[];
  fusionHistory: any[];
  turnTimer: any;
  effectLog: any[];
}

export interface PlayerState {
  id: string;
  username: string;
  hp: number;
  maxHp: number;
  position: number;
  hand: Card[];
  deck: Card[];
  discard: Card[];
  armor: number;
  armorBreakEffect?: EffectStep; // On-break payload for armor
  canMulligan?: boolean; // true until the player uses or skips their one mulligan
  
  // Legacy fields for compatibility
  cardsPlayedThisTurn: number;
  canPlayAdditionalCards: boolean;
  signatureActive?: any;
  fusionPenalty?: boolean;
  statusEffects?: any[];
}

export interface EffectExecutionResult {
  success: boolean;
  gameState: GameState;
  logs: string[];
  triggeredEffects?: EffectStep[];
}

export interface ConditionContext {
  sourceCard: Card;
  playerId: string;
  turnNumber: number;
  phase: string;
  gameState: GameState;
}

// Status Template definitions
export interface StatusTemplate {
  name: string;
  defaultDuration: number;
  params: Record<string, any>;
  description: string;
  
  onApply?(gameState: GameState, targetId: string, params: any): void;
  onTick?(gameState: GameState, targetId: string, params: any): void;
  onExpire?(gameState: GameState, targetId: string, params: any): void;
  modifyDamage?(damage: number, params: any): number;
  modifyHealing?(healing: number, params: any): number;
}

// Recognized condition patterns
export type ConditionPattern = 
  | 'If adjacent'
  | 'If opponent HP ≤ X'
  | 'If opponent played damage last turn'
  | 'If opponent is 3 or more spaces away'
  | 'If there is a Barrier between you and the Opponent'
  | 'If adjacent after movement'
  | 'You cannot be moved until next turn'
  | 'Ignore negative status';

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  warnings?: string[];
}

export interface EffectParams {
  step: EffectStep;
  sourceCard: Card;
  playerId: string;
  gameState: GameState;
  context: ConditionContext;
}