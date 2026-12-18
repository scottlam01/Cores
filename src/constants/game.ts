// Game constants
export const BATTLEFIELD_LENGTH = 12; // Two-track system: positions 0-11 for each player
export const CENTER_POSITION = 11; // Both players start at position 11
export const EDGE_POSITION = 0; // Both players lose if they reach position 0
export const MAX_HAND_SIZE = 5;
export const STARTING_HP = 20;
export const TURN_DURATION = 60; // seconds

// Built-in bot opponent. This id matches the bot row created by
// supabase/cores-setup.sql. The bot has no sign-in account; the host's
// browser plays its turns.
export const BOT_USER_ID = '00000000-0000-4000-8000-000000000b07';
export const BOT_THINK_MS = 1500;
export const BOT_ELEMENTS = ['FIRE', 'WATER', 'EARTH', 'AIR', 'SHADOW', 'LIGHTNING'] as const;

// Match status constants
export const MATCH_STATUS = {
  WAITING_FOR_PLAYER: 'WAITING_FOR_PLAYER',
  STARTING: 'STARTING',
  IN_PROGRESS: 'IN_PROGRESS',
  FINISHED: 'FINISHED',
  ABANDONED: 'ABANDONED'
} as const;

// Game phase constants
export const GAME_PHASE = {
  SETUP: 'SETUP',
  DRAW: 'DRAW',
  MAIN: 'MAIN',
  END: 'END',
  OPPONENT_TURN: 'OPPONENT_TURN',
  GAME_OVER: 'GAME_OVER'
} as const;

// Alias for backward compatibility
export const GAME_PHASES = GAME_PHASE;

// Action type constants
export const ACTION_TYPE = {
  PLAY_CARD: 'PLAY_CARD',
  END_TURN: 'END_TURN',
  FORFEIT: 'FORFEIT',
  PERFORM_FUSION: 'PERFORM_FUSION'
} as const;

// Element constants
export const ELEMENTS = {
  FIRE: 'FIRE',
  WATER: 'WATER',
  AIR: 'AIR',
  EARTH: 'EARTH',
  SHADOW: 'SHADOW',
  LIGHTNING: 'LIGHTNING'
} as const;

// Element color mappings for UI
export const ELEMENT_COLORS: Record<string, string> = {
  FIRE: 'bg-red-700 text-white',
  WATER: 'bg-blue-700 text-white',
  AIR: 'bg-gray-400 text-black',
  EARTH: 'bg-yellow-700 text-white',
  SHADOW: 'bg-purple-700 text-white',
  LIGHTNING: 'bg-yellow-400 text-black',
  NEUTRAL: 'bg-gray-700 text-white'
};

// UI constants
export const REFRESH_INTERVAL = 5000; // 5 seconds for lobby refresh
export const AUTO_SCROLL_DELAY = 100; // milliseconds