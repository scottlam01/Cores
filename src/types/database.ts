// Database types for Supabase integration
// Generated from the Cores game schema

export type Element = 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING';

export type MatchStatus = 
  | 'WAITING_FOR_PLAYER' 
  | 'STARTING' 
  | 'IN_PROGRESS' 
  | 'FINISHED' 
  | 'ABANDONED';

export type ActionType = 
  | 'MATCH_CREATED'
  | 'PLAYER_JOINED'
  | 'MATCH_STARTED'
  | 'TURN_STARTED'
  | 'CARD_PLAYED'
  | 'CARD_EFFECT_RESOLVED'
  | 'FUSION_PERFORMED'
  | 'TURN_ENDED'
  | 'MATCH_ENDED'
  | 'PLAYER_DISCONNECTED'
  | 'PLAYER_RECONNECTED'
  | 'MATCH_ABANDONED';

export type EffectType = 
  | 'MOVE'
  | 'DEAL'
  | 'HEAL'
  | 'SHOVE'
  | 'DRAW'
  | 'DISCARD'
  | 'LOSE'
  | 'GAIN'
  | 'APPLY'
  | 'PLACE'
  | 'DESTROY'
  | 'SIGNATURE';

export type EffectTarget = 'SELF' | 'OPPONENT' | 'BOTH';

export type Direction = 'TOWARDS_OPPONENT' | 'AWAY_FROM_OPPONENT' | 'ANY';

export interface User {
  id: string;
  auth_user_id: string;
  username: string;
  created_at: string;
  last_active: string;
  avatar: string;
}

export interface Card {
  id: number;
  name: string;
  element: Element;
  description: string;
  effects?: CardEffect[];
}

export interface CardEffect {
  id: number;
  card_id: number;
  type: EffectType;
  target?: EffectTarget;
  effect_value?: number;
  direction?: Direction;
  execution_order: number;
  condition?: string;
  additional_data?: string;
}

export interface Match {
  id: string;
  player1_id: string;
  player2_id?: string;
  status: MatchStatus;
  current_player?: 'player1' | 'player2';
  winner_id?: string;
  game_state?: GameState;
  turn_number: number;
  created_at: string;
  updated_at: string;
  
  // Element selection
  player1_element?: Element;
  player2_element?: Element;
  
  // Relations
  player1?: User;
  player2?: User;
  winner?: User;
}

export interface MatchHistory {
  id: string;
  match_id: string;
  turn_number: number;
  player_id: string;
  action_type: ActionType;
  action_data?: any;
  game_state_before?: GameState;
  game_state_after?: GameState;
  created_at: string;
  
  // Relations
  match?: Match;
  player?: User;
}

// Game State Types - Enhanced for Advanced Mechanics
export interface GameState {
  player1: PlayerState;
  player2: PlayerState;
  field: FieldState;
  currentTurn: 'player1' | 'player2';
  turnNumber: number;
  phase: GamePhase;
  
  // Advanced mechanics stored in JSONB
  tokens: FieldToken[];              // Barriers, traps, summons
  activeEffects: ActiveEffect[];     // Status effects, signatures
  fusionHistory: FusionRecord[];     // Track fusions this game
  turnTimer: TurnTimerState;         // Timer info
  effectLog: EffectLogEntry[];       // Debug/replay data
  // Game-engine state that has no old-format equivalent (statuses, next-card
  // bonuses, plays allowed/used this turn). Saved so it survives between moves.
  engine?: {
    activeEffects: unknown[];
    pending_next_card_modifiers: unknown[];
    action_limit: number;
    actions_used: number;
    damage_plays?: { playerId: string; turn: number }[];
  };
  lastPlayedCards?: {                // Track last played card for each player
    player1?: Card;
    player2?: Card;
  };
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
  canMulligan?: boolean; // true until the player uses or skips their one mulligan
  
  // Turn-based restrictions
  cardsPlayedThisTurn: number; // Track cards played this turn
  canPlayAdditionalCards: boolean; // Set by SIGNATURE effects
  
  // Advanced player state
  signatureActive?: SignatureEffect;
  fusionPenalty?: boolean; // Skip next draw phase
  
  // Deprecated - moved to activeEffects
  statusEffects?: StatusEffect[];
}

export interface FieldState {
  length: number;
  
  // Deprecated - moved to tokens array
  barriers?: BarrierPosition[];
  effects?: FieldEffect[];
}

// Advanced Mechanics Types
export interface FieldToken {
  id: string;
  type: 'BARRIER' | 'TRAP' | 'SUMMON';
  position: number;
  owner: 'player1' | 'player2';
  health?: number;
  effect?: TokenEffect;
  duration?: number;
  createdTurn: number;
}

export interface TokenEffect {
  trigger: 'ON_ENTER' | 'ON_DESTROY' | 'ON_TURN_START' | 'ON_TURN_END';
  action: 'DEAL_DAMAGE' | 'HEAL' | 'BLOCK_MOVEMENT' | 'APPLY_EFFECT';
  value?: number;
  target?: 'SELF' | 'OPPONENT' | 'TRIGGERER';
}

export interface ActiveEffect {
  id: string;
  type: 'DAMPENED' | 'ARMOR' | 'SIGNATURE' | 'MOVEMENT_LOCK' | 'DAMAGE_BUFF' | 'CUSTOM';
  target: 'player1' | 'player2';
  value?: number;
  duration: number;
  source: string;
  appliedTurn: number;
  data?: any;
}

export interface SignatureEffect {
  effect: string;
  appliedToNextCard: boolean;
  source: string;
}

export interface FusionRecord {
  id: string;
  cardId: number;
  playerId: string;
  turn: number;
  fusedCards: number[]; // IDs of the 3 cards used
}

export interface TurnTimerState {
  turnStartTime: number;
  turnDuration: number; // in seconds
  playerId: string;
  timeRemaining?: number;
  paused?: boolean;
}

export interface EffectLogEntry {
  id: string;
  turn: number;
  playerId: string;
  cardId?: number;
  effectType: string;
  description: string;
  timestamp: number;
  gameStateBefore?: Partial<GameState>;
  gameStateAfter?: Partial<GameState>;
}

// Legacy types for backward compatibility
export interface BarrierPosition {
  position: number;
  hp: number;
}

export interface FieldEffect {
  type: string;
  position?: number;
  duration: number;
  data: any;
}

export interface StatusEffect {
  type: string;
  duration: number;
  value?: number;
  data?: any;
}

export type GamePhase = 
  | 'SETUP'
  | 'DRAW'
  | 'MAIN'
  | 'END'
  | 'OPPONENT_TURN'
  | 'GAME_OVER';

// Database table definitions for Supabase
export interface Database {
  public: {
    Tables: {
      users: {
        Row: User;
        Insert: Omit<User, 'id' | 'created_at' | 'last_active'>;
        Update: Partial<Omit<User, 'id' | 'created_at'>>;
      };
      cards: {
        Row: Card;
        Insert: Omit<Card, 'id'>;
        Update: Partial<Omit<Card, 'id'>>;
      };
      card_effects: {
        Row: CardEffect;
        Insert: Omit<CardEffect, 'id'>;
        Update: Partial<Omit<CardEffect, 'id'>>;
      };
      matches: {
        Row: Match;
        Insert: Omit<Match, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Match, 'id' | 'created_at'>>;
      };
      match_history: {
        Row: MatchHistory;
        Insert: Omit<MatchHistory, 'id' | 'created_at'>;
        Update: Partial<Omit<MatchHistory, 'id' | 'created_at'>>;
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: {
      element_type: Element;
      match_status_type: MatchStatus;
      action_type: ActionType;
      effect_type: EffectType;
      effect_target_type: EffectTarget;
      direction_type: Direction;
    };
  };
}