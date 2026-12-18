// Game Logger - Comprehensive logging for game matches
import type { GameState, Card, EffectStep, Status } from '../types/effect-system';

export interface LogEntry {
  timestamp: Date;
  turnNumber: number;
  phase: string;
  currentPlayer: string;
  eventType: string;
  details: any;
  message: string;
}

export class GameLogger {
  private logs: LogEntry[] = [];
  private enabled = true;
  
  constructor(enabled = true) {
    this.enabled = enabled;
  }
  
  // Core logging method
  private log(gameState: GameState, eventType: string, details: any, message: string) {
    if (!this.enabled) return;
    
    const entry: LogEntry = {
      timestamp: new Date(),
      turnNumber: gameState.turnNumber,
      phase: gameState.phase,
      currentPlayer: gameState.currentTurn,
      eventType,
      details,
      message
    };
    
    this.logs.push(entry);
    if (import.meta.env.DEV) {
      console.debug(`[${this.formatTimestamp(entry.timestamp)}] ${message}`);
    }
  }
  
  // Format timestamp for display
  private formatTimestamp(date: Date): string {
    return date.toISOString().substr(11, 12);
  }
  
  // Game initialization
  logGameStart(gameState: GameState) {
    const p1 = gameState.player1;
    const p2 = gameState.player2;
    
    this.log(gameState, 'GAME_START', {
      player1: { name: p1.username, hp: p1.hp, handSize: p1.hand.length },
      player2: { name: p2.username, hp: p2.hp, handSize: p2.hand.length }
    }, `
╔════════════════════════════════════════════════════════╗
║                    GAME STARTED                        ║
║  ${p1.username} (${p1.hp} HP) vs ${p2.username} (${p2.hp} HP)  ║
╚════════════════════════════════════════════════════════╝`);
  }
  
  // Turn management
  logTurnStart(gameState: GameState) {
    const player = gameState.currentTurn === 'player1' ? gameState.player1 : gameState.player2;
    
    this.log(gameState, 'TURN_START', {
      player: player.username,
      actionLimit: gameState.action_limit,
      handSize: player.hand.length,
      deckSize: player.deck.length
    }, `
┌─────────────── TURN ${gameState.turnNumber} ───────────────┐
│ ${player.username}'s turn begins                      │
│ Actions: ${gameState.actions_used}/${gameState.action_limit} | Hand: ${player.hand.length} cards | HP: ${player.hp}  │
└───────────────────────────────────────────────────────┘`);
  }
  
  logTurnEnd(gameState: GameState) {
    const player = gameState.currentTurn === 'player1' ? gameState.player1 : gameState.player2;
    
    this.log(gameState, 'TURN_END', {
      player: player.username,
      actionsUsed: gameState.actions_used
    }, `└─ ${player.username} ends turn (used ${gameState.actions_used} actions)`);
  }
  
  // Card drawing
  logCardDraw(gameState: GameState, playerName: string, card: Card | null) {
    if (!card) {
      this.log(gameState, 'DRAW_FAILED', { player: playerName }, 
        `  ✗ ${playerName} cannot draw (hand full or deck empty)`);
    } else {
      this.log(gameState, 'CARD_DRAW', { 
        player: playerName, 
        card: card.name 
      }, `  ◆ ${playerName} draws "${card.name}"`);
    }
  }
  
  // Card play
  logCardPlay(gameState: GameState, playerName: string, card: Card) {
    const cost = 0; // Core cost not in current type system
    const effects = card.effect_steps?.length || 0;
    
    this.log(gameState, 'CARD_PLAY', {
      player: playerName,
      card: card.name,
      cost,
      effects
    }, `
  ╭─ CARD PLAYED ─────────────────────────╮
  │ ${playerName} plays "${card.name}"
  │ Cost: ${cost} | Effects: ${effects} | ${card.extra_play ? '★ Extra Play' : ''}
  ╰───────────────────────────────────────╯`);
  }
  
  // Effect resolution
  logEffectStart(gameState: GameState, card: Card, step: EffectStep, stepIndex: number) {
    this.log(gameState, 'EFFECT_START', {
      card: card.name,
      effect: step.type,
      step: stepIndex + 1
    }, `    ├─ Effect ${stepIndex + 1}: ${this.getEffectDescription(step)}`);
  }
  
  logEffectResult(gameState: GameState, result: string) {
    this.log(gameState, 'EFFECT_RESULT', { result }, 
      `    │  └─ ${result}`);
  }
  
  // Damage and healing
  logDamage(gameState: GameState, target: string, damage: number, source: string) {
    this.log(gameState, 'DAMAGE', {
      target,
      damage,
      source
    }, `    │  ⚔️  ${target} takes ${damage} damage from ${source}`);
  }
  
  logHeal(gameState: GameState, target: string, amount: number) {
    this.log(gameState, 'HEAL', {
      target,
      amount
    }, `    │  💚 ${target} heals ${amount} HP`);
  }
  
  // Status effects
  logStatusApplied(gameState: GameState, target: string, status: Status) {
    this.log(gameState, 'STATUS_APPLIED', {
      target,
      status: status.name,
      duration: status.duration
    }, `    │  ⚡ ${target} gains ${status.name} (${status.duration} turns)`);
  }
  
  logStatusRemoved(gameState: GameState, target: string, statusType: string) {
    this.log(gameState, 'STATUS_REMOVED', {
      target,
      status: statusType
    }, `    │  ✗ ${target} loses ${statusType}`);
  }
  
  // Game state changes
  logStateChange(gameState: GameState, changeType: string, details: any) {
    const messages: Record<string, string> = {
      'ACTION_LIMIT_INCREASE': `    │  ★ Action limit increased to ${details.newLimit}`,
      'PHASE_CHANGE': `  ► Phase changed to ${details.newPhase}`,
      'CARD_DISCARDED': `    │  🗑️  ${details.player} discards "${details.card}"`,
      'DECK_SHUFFLE': `    │  🔀 ${details.player}'s deck shuffled`,
      'FUSION': `    │  🔮 ${details.player} fuses cards!`,
      'CORES_GAIN': `    │  💎 ${details.player} gains ${details.amount} cores`,
      'CORES_SPEND': `    │  💸 ${details.player} spends ${details.amount} cores`,
      'ARMOR_GAINED': `    │  🛡️  ${details.player} gains ${details.amount} armor (total: ${details.newTotal})`,
      'ARMOR_ABSORBED': `    │  🛡️  ${details.player}'s armor absorbs ${details.damageAbsorbed} damage (${details.armorRemaining} armor left)`,
      'POSITION_CHANGE': `  ● POSITION_CHANGE: ${JSON.stringify(details)}`
    };
    
    const message = messages[changeType] || `  ● ${changeType}: ${JSON.stringify(details)}`;
    this.log(gameState, changeType, details, message);
  }
  
  // Player state summary
  logPlayerState(gameState: GameState) {
    const p1 = gameState.player1;
    const p2 = gameState.player2;
    
    const p1Status = p1.statusEffects?.map((s: any) => `${s.type || s.name}(${s.duration})`).join(', ') || 'none';
    const p2Status = p2.statusEffects?.map((s: any) => `${s.type || s.name}(${s.duration})`).join(', ') || 'none';
    
    const p1Armor = p1.armor > 0 ? ` | ${p1.armor} armor` : '';
    const p2Armor = p2.armor > 0 ? ` | ${p2.armor} armor` : '';
    
    this.log(gameState, 'STATE_SUMMARY', {
      player1: { hp: p1.hp, hand: p1.hand.length, armor: p1.armor, status: p1Status },
      player2: { hp: p2.hp, hand: p2.hand.length, armor: p2.armor, status: p2Status }
    }, `
  ┌─── GAME STATE ─────────────────────────────┐
  │ ${p1.username}: ${p1.hp} HP | ${p1.hand.length} cards${p1Armor} | ${p1Status}
  │ ${p2.username}: ${p2.hp} HP | ${p2.hand.length} cards${p2Armor} | ${p2Status}
  └─────────────────────────────────────────────┘`);
  }
  
  // Game end
  logGameEnd(gameState: GameState, winner: string, reason: string) {
    this.log(gameState, 'GAME_END', { winner, reason }, `
╔════════════════════════════════════════════════════════╗
║                    GAME OVER                           ║
║  Winner: ${winner.padEnd(20)}                  ║
║  Reason: ${reason.padEnd(20)}                  ║
║  Total Turns: ${String(gameState.turnNumber).padEnd(17)}             ║
╚════════════════════════════════════════════════════════╝`);
  }
  
  // Validation errors
  logValidationError(gameState: GameState, action: string, reason: string) {
    this.log(gameState, 'VALIDATION_ERROR', { action, reason }, 
      `  ⚠️  ${action} failed: ${reason}`);
  }
  
  // Get effect description
  private getEffectDescription(step: EffectStep): string {
    const effectDescriptions: Record<string, (step: EffectStep) => string> = {
      'DEAL_DAMAGE': (s) => `Deal ${s.value} damage to ${s.target || 'OPPONENT'}`,
      'HEAL': (s) => `Heal ${s.value} HP`,
      'MOVE': (s) => `MOVE ${s.value} space${s.value !== 1 ? 's' : ''} ${s.modifiers?.direction || 'FORWARD'}`,
      'SHOVE': (s) => `SHOVE ${s.value} space${s.value !== 1 ? 's' : ''}`,
      'DRAW': (s) => `Draw ${s.value || 1} card${(s.value || 1) > 1 ? 's' : ''}`,
      'GAIN_ARMOR': (s) => {
        let desc = `GAIN ${s.value} Armor`;
        if (s.modifiers?.perCardInHand) {
          desc += ' per card in hand';
        }
        if (s.modifiers?.onBreak) {
          desc += ' (breaks for damage)';
        }
        return desc;
      },
      'PLACE_BARRIER': () => `PLACE a Barrier token`,
      'APPLY_STATUS': (s) => `Apply ${s.modifiers?.statusName || 'status'} (${s.value || 1} turns)`,
      'EXTRA_PLAY': () => `Grant extra action`,
      'DISCARD': (s) => `Discard ${s.value || 1} card${(s.value || 1) > 1 ? 's' : ''}`,
      'GAIN_CORES': (s) => `Gain ${s.value} cores`,
      'SPEND_CORES': (s) => `Spend ${s.value} cores`,
      'MODIFY_NEXT_DAMAGE': (s) => `${s.modifiers?.operation === 'MULTIPLY' ? 'Multiply' : 'Add'} ${s.value} to next damage`,
      'SIGNATURE_BUFF': () => `Apply signature effect`,
      'RANDOM_DISCARD': (s) => `Force opponent to discard ${s.value || 1} random card${(s.value || 1) > 1 ? 's' : ''}`
    };
    
    const description = effectDescriptions[step.type];
    return description ? description(step) : `${step.type} (${JSON.stringify(step)})`;
  }
  
  // Export logs
  exportLogs(): LogEntry[] {
    return [...this.logs];
  }
  
  // Export as formatted text
  exportAsText(): string {
    return this.logs.map(entry => entry.message).join('\n');
  }
  
  // Clear logs
  clear() {
    this.logs = [];
  }
  
  // Enable/disable logging
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }
}