import type { GameState, PlayerState } from '../types/database';

/**
 * Determines if it's the current player's turn
 */
export function isPlayerTurn(
  gameState: GameState,
  playerId: string
): boolean {
  const isPlayer1 = playerId === gameState.player1.id;
  return (
    (gameState.currentTurn === 'player1' && isPlayer1) ||
    (gameState.currentTurn === 'player2' && !isPlayer1)
  );
}

/**
 * Gets the current player state and opponent state
 */
export function getPlayerStates(
  gameState: GameState,
  playerId: string
): { currentPlayer: PlayerState; opponent: PlayerState; isPlayer1: boolean } {
  const isPlayer1 = playerId === gameState.player1.id;
  return {
    currentPlayer: isPlayer1 ? gameState.player1 : gameState.player2,
    opponent: isPlayer1 ? gameState.player2 : gameState.player1,
    isPlayer1
  };
}

/**
 * Gets player stats with turn information
 */
export function getPlayerStats(
  gameState: GameState,
  playerId: string
): { currentPlayer: PlayerState; opponent: PlayerState; isPlayer1: boolean; isYourTurn: boolean } {
  const states = getPlayerStates(gameState, playerId);
  return {
    ...states,
    isYourTurn: isPlayerTurn(gameState, playerId)
  };
}

/**
 * Formats a timestamp for game log entries
 */
export function formatLogTimestamp(date: Date = new Date()): string {
  return date.toLocaleTimeString();
}

/**
 * Creates a formatted log entry
 */
export function createLogEntry(message: string): string {
  return `${formatLogTimestamp()}: ${message}`;
}

/**
 * Checks if a player can play a card
 */
export function canPlayCard(
  gameState: GameState,
  playerId: string
): boolean {
  if (!isPlayerTurn(gameState, playerId)) return false;
  if (gameState.phase !== 'MAIN') return false;
  
  const { currentPlayer } = getPlayerStates(gameState, playerId);
  
  // Check if player has reached card play limit (unless they have permission)
  if (currentPlayer.cardsPlayedThisTurn >= 1 && !currentPlayer.canPlayAdditionalCards) {
    return false;
  }
  
  return currentPlayer.hand.length > 0;
}

/**
 * Gets battlefield position display character
 */
export function getPositionDisplay(
  position: number,
  player1Position: number,
  player2Position: number,
  tokens?: Array<{ position: number; type: string }>
): string {
  if (position === player1Position) return 'P1';
  if (position === player2Position) return 'P2';
  
  const token = tokens?.find(t => t.position === position);
  if (token) {
    return token.type === 'BARRIER' ? 'B' : token.type === 'TRAP' ? 'T' : 'S';
  }
  
  return '·';
}

/**
 * Generates battlefield visualization array
 */
export function generateBattlefieldArray(gameState: GameState): string[] {
  const field = Array(23).fill('·');
  
  for (let i = 0; i < field.length; i++) {
    field[i] = getPositionDisplay(
      i,
      gameState.player1.position,
      gameState.player2.position,
      gameState.tokens
    );
  }
  
  return field;
}
