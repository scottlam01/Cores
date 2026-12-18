// Status Manager - Enhanced status system for game engine rework
import type { 
  GameState, 
  PlayerState, 
  Status, 
  StatusTemplate,
  EffectStep 
} from '../types/effect-system';

export const STATUS_TEMPLATES: Record<string, StatusTemplate> = {
  DAMPENED: {
    name: 'DAMPENED',
    defaultDuration: 1,
    params: { remaining_hits: 1 },
    description: 'Halve first outgoing damage then expire',
    modifyDamage: (damage: number, params: any): number => {
      if (params.remaining_hits > 0) {
        params.remaining_hits--;
        return Math.floor(damage / 2);
      }
      return damage;
    }
  },

  IMMOVABLE: {
    name: 'IMMOVABLE',
    defaultDuration: 1,
    params: { turns: 1 },
    description: 'Cannot be moved by SHOVE effects until next turn'
  },

  NEXT_CARD_DAMAGE_BONUS: {
    name: 'NEXT_CARD_DAMAGE_BONUS',
    defaultDuration: 1,
    params: { value: 1 },
    description: 'Next card deals additional damage',
    onApply: (gameState: GameState, targetId: string, params: any): void => {
      // Add damage modifier to pending modifiers
      const modifier: EffectStep = {
        type: 'DEAL_DAMAGE',
        value: params.value,
        target: 'OPPONENT'
      };
      gameState.pending_next_card_modifiers.push(modifier);
    }
  },

  NEXT_CARD_HEAL_BONUS: {
    name: 'NEXT_CARD_HEAL_BONUS',
    defaultDuration: 1,
    params: { value: 2 },
    description: 'Next card heals additional HP',
    onApply: (gameState: GameState, targetId: string, params: any): void => {
      // Add heal modifier to pending modifiers
      const modifier: EffectStep = {
        type: 'HEAL',
        value: params.value,
        target: 'SELF'
      };
      gameState.pending_next_card_modifiers.push(modifier);
    }
  },

  MOVEMENT_LOCK: {
    name: 'MOVEMENT_LOCK',
    defaultDuration: 1,
    params: {},
    description: 'Cannot be moved until next turn'
  },

  IGNORE_NEGATIVE_STATUS: {
    name: 'IGNORE_NEGATIVE_STATUS',
    defaultDuration: 1,
    params: {},
    description: 'Ignore negative status effects for this card resolution'
  }
};

export class StatusManager {
  
  /**
   * Apply a status effect to a player
   */
  applyStatus(
    gameState: GameState,
    targetId: string,
    statusName: string,
    duration?: number,
    params?: Record<string, any>,
    source?: string
  ): Status | null {
    const template = STATUS_TEMPLATES[statusName];
    if (!template) {
      console.warn(`Unknown status template: ${statusName}`);
      return null;
    }

    // Remove existing status of same type to prevent stacking
    this.removeStatus(gameState, targetId, statusName);

    const status: Status = {
      name: statusName,
      duration: duration ?? template.defaultDuration,
      params: { ...template.params, ...params },
      target: targetId === gameState.player1.id ? 'player1' : 'player2',
      source: source || 'unknown',
      appliedTurn: gameState.turnNumber
    };

    gameState.activeEffects.push(status);

    // Call onApply callback if defined
    if (template.onApply) {
      template.onApply(gameState, targetId, status.params);
    }

    console.log(`Applied status ${statusName} to ${status.target} for ${status.duration} turns`);
    return status;
  }

  /**
   * Remove a specific status from a player
   */
  removeStatus(gameState: GameState, targetId: string, statusName: string): boolean {
    const target = targetId === gameState.player1.id ? 'player1' : 'player2';
    const initialLength = gameState.activeEffects.length;
    
    gameState.activeEffects = gameState.activeEffects.filter(status => 
      !(status.target === target && status.name === statusName)
    );
    
    return gameState.activeEffects.length < initialLength;
  }

  /**
   * Check if a player has a specific status
   */
  hasStatus(gameState: GameState, playerId: string, statusName: string): boolean {
    const target = playerId === gameState.player1.id ? 'player1' : 'player2';
    return gameState.activeEffects.some(
      status => status.target === target && status.name === statusName
    );
  }

  /**
   * Get a specific status for a player
   */
  getStatus(gameState: GameState, playerId: string, statusName: string): Status | undefined {
    const target = playerId === gameState.player1.id ? 'player1' : 'player2';
    return gameState.activeEffects.find(
      status => status.target === target && status.name === statusName
    );
  }

  /**
   * Get all statuses for a player
   */
  getPlayerStatuses(gameState: GameState, playerId: string): Status[] {
    const target = playerId === gameState.player1.id ? 'player1' : 'player2';
    return gameState.activeEffects.filter(status => status.target === target);
  }

  /**
   * Process status effects at turn start (tick durations and call callbacks)
   */
  processTurnStartEffects(gameState: GameState): void {
    for (const status of gameState.activeEffects) {
      const template = STATUS_TEMPLATES[status.name];
      if (template?.onTick) {
        const playerId = status.target === 'player1' ? gameState.player1.id : gameState.player2.id;
        template.onTick(gameState, playerId, status.params);
      }
    }
  }

  /**
   * Tick status durations and remove expired statuses (called at end of turn)
   */
  tickStatusEffects(gameState: GameState): void {
    const expiredStatuses: Status[] = [];

    // Reduce duration and collect expired statuses
    gameState.activeEffects = gameState.activeEffects.map(status => {
      const newStatus = { ...status, duration: status.duration - 1 };
      if (newStatus.duration <= 0) {
        expiredStatuses.push(newStatus);
      }
      return newStatus;
    }).filter(status => status.duration > 0);

    // Call onExpire callbacks for expired statuses
    for (const expiredStatus of expiredStatuses) {
      const template = STATUS_TEMPLATES[expiredStatus.name];
      if (template?.onExpire) {
        const playerId = expiredStatus.target === 'player1' ? gameState.player1.id : gameState.player2.id;
        template.onExpire(gameState, playerId, expiredStatus.params);
      }
      console.log(`Status ${expiredStatus.name} expired on ${expiredStatus.target}`);
    }
  }

  /**
   * Modify damage based on status effects
   */
  modifyDamage(gameState: GameState, targetId: string, damage: number): number {
    let modifiedDamage = damage;
    const target = targetId === gameState.player1.id ? 'player1' : 'player2';
    
    for (const status of gameState.activeEffects) {
      if (status.target === target) {
        const template = STATUS_TEMPLATES[status.name];
        if (template?.modifyDamage) {
          modifiedDamage = template.modifyDamage(modifiedDamage, status.params);
        }
      }
    }
    
    return modifiedDamage;
  }

  /**
   * Modify healing based on status effects
   */
  modifyHealing(gameState: GameState, targetId: string, healing: number): number {
    let modifiedHealing = healing;
    const target = targetId === gameState.player1.id ? 'player1' : 'player2';
    
    for (const status of gameState.activeEffects) {
      if (status.target === target) {
        const template = STATUS_TEMPLATES[status.name];
        if (template?.modifyHealing) {
          modifiedHealing = template.modifyHealing(modifiedHealing, status.params);
        }
      }
    }
    
    return modifiedHealing;
  }

  /**
   * Check if player can be moved (not IMMOVABLE or MOVEMENT_LOCK)
   */
  canPlayerMove(gameState: GameState, playerId: string): boolean {
    return !this.hasStatus(gameState, playerId, 'IMMOVABLE') && 
           !this.hasStatus(gameState, playerId, 'MOVEMENT_LOCK');
  }

  /**
   * Check if player should ignore negative status effects
   */
  shouldIgnoreNegativeStatus(gameState: GameState, playerId: string): boolean {
    return this.hasStatus(gameState, playerId, 'IGNORE_NEGATIVE_STATUS');
  }

  /**
   * Clear all pending modifiers (called at end of turn)
   */
  clearPendingModifiers(gameState: GameState): void {
    gameState.pending_next_card_modifiers = [];
  }

  /**
   * Debug: Get status summary for logging
   */
  getStatusSummary(gameState: GameState): string {
    const statusCounts = gameState.activeEffects.reduce((acc, status) => {
      const key = `${status.target}:${status.name}`;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(statusCounts)
      .map(([key, count]) => `${key}(${count})`)
      .join(', ') || 'none';
  }
}