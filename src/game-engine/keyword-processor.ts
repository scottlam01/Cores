// Keyword Processor - Handles all card effect keywords
import type { GameState, PlayerState } from '../types/database';
import type {
  KeywordHandler,
  EffectParams,
  ValidationResult,
  EffectExecutionResult
} from './types';
import { BATTLEFIELD_LENGTH, MAX_HAND_SIZE } from './types';
import { generateUUID } from '../utils/uuid';

// Individual keyword handlers
class DealHandler implements KeywordHandler {
  keyword = 'DEAL';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Deal effect must have positive damage value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const damage = effect.effect_value!;
    const target = effect.target || 'OPPONENT';
    const logs: string[] = [];

    try {
      if (target === 'OPPONENT') {
        const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
        const actualDamage = this.applyDamage(opponent, damage);
        logs.push(`${opponent.username} takes ${actualDamage} damage`);
      } else if (target === 'SELF') {
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const actualDamage = this.applyDamage(player, damage);
        logs.push(`${player.username} takes ${actualDamage} damage`);
      } else if (target === 'BOTH') {
        // Deal damage to both players
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
        
        const playerDamage = this.applyDamage(player, damage);
        const opponentDamage = this.applyDamage(opponent, damage);
        
        logs.push(`${player.username} takes ${playerDamage} damage`);
        logs.push(`${opponent.username} takes ${opponentDamage} damage`);
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying damage: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  private applyDamage(player: PlayerState, damage: number): number {
    let actualDamage = damage;

    // Check for dampened effect
    const dampenedEffect = player.signatureActive?.effect.includes('DAMPENED');
    if (dampenedEffect) {
      actualDamage = Math.floor(damage / 2);
    }

    // Apply armor
    if (player.armor > 0) {
      const armorDamage = Math.min(player.armor, actualDamage);
      player.armor -= armorDamage;
      actualDamage -= armorDamage;
    }

    // Apply remaining damage to HP
    player.hp = Math.max(0, player.hp - actualDamage);
    return damage; // Return original damage for logging
  }
}

class HealHandler implements KeywordHandler {
  keyword = 'HEAL';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Heal effect must have positive value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const healing = effect.effect_value!;
    const target = effect.target || 'SELF';
    const logs: string[] = [];

    try {
      if (target === 'SELF') {
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const actualHealing = Math.min(healing, player.maxHp - player.hp);
        player.hp += actualHealing;
        logs.push(`${player.username} heals ${actualHealing} HP`);
      } else if (target === 'OPPONENT') {
        const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
        const actualHealing = Math.min(healing, opponent.maxHp - opponent.hp);
        opponent.hp += actualHealing;
        logs.push(`${opponent.username} heals ${actualHealing} HP`);
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying healing: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class MoveHandler implements KeywordHandler {
  keyword = 'MOVE';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Move effect must have positive movement value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const spaces = effect.effect_value!;
    const direction = effect.direction || 'TOWARDS_OPPONENT';
    const target = effect.target || 'SELF';
    const logs: string[] = [];

    try {
      if (target === 'SELF') {
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
        
        const newPosition = this.calculateNewPosition(
          player.position,
          opponent.position,
          spaces,
          direction,
          playerId === gameState.player1.id
        );
        
        const actualSpaces = Math.abs(newPosition - player.position);
        player.position = newPosition;
        logs.push(`${player.username} moves ${actualSpaces} spaces to position ${newPosition}`);
      } else if (target === 'BOTH') {
        // Move both players away from each other (for Dispersing Winds)
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
        
        // Check if additional_data specifies the movement type
        const moveType = effect.additional_data || 'away_from_each_other';
        
        if (moveType === 'away_from_each_other') {
          // In two-track system, moving away from each other means both move backward (towards 11)
          const playerNewPos = Math.min(11, player.position + spaces);
          const opponentNewPos = Math.min(11, opponent.position + spaces);
          
          const playerMoved = Math.abs(playerNewPos - player.position);
          const opponentMoved = Math.abs(opponentNewPos - opponent.position);
          
          player.position = playerNewPos;
          opponent.position = opponentNewPos;
          
          logs.push(`${player.username} moves ${playerMoved} spaces backward to position ${playerNewPos}`);
          logs.push(`${opponent.username} moves ${opponentMoved} spaces backward to position ${opponentNewPos}`);
        }
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying movement: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  private calculateNewPosition(
    currentPos: number,
    _opponentPos: number,
    spaces: number,
    direction: string,
    _isPlayer1: boolean
  ): number {
    // In two-track system:
    // - FORWARD means towards position 0 (risky, towards losing)
    // - BACKWARD means away from position 0 (safe, back towards 11)
    // - TOWARDS_OPPONENT means moving towards center (position 11) where players meet
    // - AWAY_FROM_OPPONENT means moving away from center (towards position 0)
    
    // BUG FIX: If player is already at position 11 and trying to move TOWARDS_OPPONENT,
    // they should stay at 11 (can't move further towards center)
    if (direction === 'TOWARDS_OPPONENT' && currentPos >= 11) {
      // Already at center or beyond, can't move further towards opponent
      return currentPos;
    }
    
    if (direction === 'FORWARD' || direction === 'AWAY_FROM_OPPONENT') {
      // Move forward/away means decreasing position (towards edge at 0)
      return Math.max(0, currentPos - spaces);
    } else if (direction === 'BACKWARD' || direction === 'TOWARDS_OPPONENT') {
      // Move backward/towards opponent means increasing position (back towards center at 11)
      return Math.min(11, currentPos + spaces);
    }
    
    // Default to backward movement (safer)
    return Math.min(11, currentPos + spaces);
  }
}

class ShoveHandler implements KeywordHandler {
  keyword = 'SHOVE';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    
    // SHOVE works from any distance - no adjacency required
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Shove effect must have positive value'] };
    }
    
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const spaces = effect.effect_value!;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      const opponent = playerId === gameState.player1.id ? gameState.player2 : gameState.player1;
      
      // In two-track system, shove always pushes opponent forward (towards their position 0)
      const newPosition = Math.max(0, opponent.position - spaces);
      
      // Check if opponent gets knocked off the board
      if (newPosition === 0) {
        // This will be handled by win condition checker
        logs.push(`${opponent.username} is pushed to the edge of the battlefield!`);
      }
      
      const actualSpaces = Math.abs(newPosition - opponent.position);
      opponent.position = newPosition;
      logs.push(`${opponent.username} is shoved ${actualSpaces} spaces to position ${newPosition}`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying shove: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class DrawHandler implements KeywordHandler {
  keyword = 'DRAW';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Draw effect must have positive value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const cardsToDraw = effect.effect_value!;
    const target = effect.target || 'SELF';
    const logs: string[] = [];

    try {
      if (target === 'SELF') {
        const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
        const actualDrawn = this.drawCards(player, cardsToDraw);
        logs.push(`${player.username} draws ${actualDrawn} cards`);
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error drawing cards: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  private drawCards(player: PlayerState, count: number): number {
    let drawn = 0;
    for (let i = 0; i < count && player.hand.length < MAX_HAND_SIZE; i++) {
      if (player.deck.length > 0) {
        // Draw random card from deck pool (infinite deck system)
        const randomIndex = Math.floor(Math.random() * player.deck.length);
        const originalCard = player.deck[randomIndex];
        
        // Create deep copy of the card including effects
        const cardInstance = {
          ...originalCard,
          effects: originalCard.effects ? [...originalCard.effects] : [],
          instanceId: generateUUID()
        };
        
        player.hand.push(cardInstance as any);
        drawn++;
      }
    }
    return drawn;
  }

}

class SignatureHandler implements KeywordHandler {
  keyword = 'SIGNATURE';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.additional_data) {
      return { isValid: false, errors: ['Signature effect must have additional_data'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const signatureEffect = effect.additional_data!;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      
      player.signatureActive = {
        effect: signatureEffect,
        appliedToNextCard: false,
        source: params.sourceCard.name
      };
      
      // DO NOT automatically allow additional cards for signature effects
      // This should only be set by specific card effects that explicitly grant this ability
      
      logs.push(`${player.username} gains signature effect: ${signatureEffect}`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying signature: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class DestroyHandler implements KeywordHandler {
  keyword = 'DESTROY';

  validate(_params: EffectParams, _gameState: GameState): ValidationResult {
    // DESTROY is valid even if no barriers exist - it just won't do anything
    return { isValid: true, errors: [] };
  }

  execute(_params: EffectParams, gameState: GameState): EffectExecutionResult {
    const logs: string[] = [];

    try {
      // Find barriers on the field
      const barriers = gameState.tokens.filter(token => token.type === 'BARRIER');
      
      if (barriers.length === 0) {
        logs.push('No barriers on the field to destroy');
      } else {
        // Destroy the first barrier found (could be enhanced to choose)
        const barrierToDestroy = barriers[0];
        const index = gameState.tokens.indexOf(barrierToDestroy);
        if (index > -1) {
          gameState.tokens.splice(index, 1);
          logs.push(`Destroyed a barrier at position ${barrierToDestroy.position}`);
        }
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error destroying barrier: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class PlaceHandler implements KeywordHandler {
  keyword = 'PLACE';

  validate(_params: EffectParams, _gameState: GameState): ValidationResult {
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { playerId } = params;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      
      // Place a barrier at the player's current position
      const barrier = {
        id: generateUUID(),
        type: 'BARRIER' as const,
        position: player.position,
        owner: playerId === gameState.player1.id ? 'player1' as const : 'player2' as const,
        health: 3, // Default barrier health
        createdTurn: gameState.turnNumber
      };
      
      gameState.tokens.push(barrier);
      logs.push(`${player.username} places a barrier at position ${barrier.position}`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error placing barrier: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class GainHandler implements KeywordHandler {
  keyword = 'GAIN';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Gain effect must have positive value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const armor = effect.effect_value!;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      player.armor += armor;
      logs.push(`${player.username} gains ${armor} armor`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error gaining armor: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class LoseHandler implements KeywordHandler {
  keyword = 'LOSE';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Lose effect must have positive value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const hpLoss = effect.effect_value!;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      player.hp = Math.max(0, player.hp - hpLoss);
      logs.push(`${player.username} loses ${hpLoss} HP`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error losing HP: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class DiscardHandler implements KeywordHandler {
  keyword = 'DISCARD';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.effect_value || effect.effect_value <= 0) {
      return { isValid: false, errors: ['Discard effect must have positive value'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const cardsToDiscard = effect.effect_value!;
    const logs: string[] = [];

    try {
      const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
      
      let discarded = 0;
      for (let i = 0; i < cardsToDiscard && player.hand.length > 0; i++) {
        // Random discard
        const randomIndex = Math.floor(Math.random() * player.hand.length);
        const card = player.hand.splice(randomIndex, 1)[0];
        player.discard.push(card);
        discarded++;
      }
      
      logs.push(`${player.username} discards ${discarded} card${discarded !== 1 ? 's' : ''}`);

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error discarding cards: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

class ApplyHandler implements KeywordHandler {
  keyword = 'APPLY';

  validate(params: EffectParams, _gameState: GameState): ValidationResult {
    const { effect } = params;
    if (!effect.additional_data) {
      return { isValid: false, errors: ['Apply effect must have additional_data specifying the status'] };
    }
    return { isValid: true, errors: [] };
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const { effect, playerId } = params;
    const statusType = effect.additional_data!;
    const logs: string[] = [];

    try {
      const target = effect.target || 'OPPONENT';
      const targetPlayerId = target === 'OPPONENT'
        ? (playerId === gameState.player1.id ? gameState.player2.id : gameState.player1.id)
        : playerId;
      
      const targetPlayer = targetPlayerId === gameState.player1.id ? gameState.player1 : gameState.player2;

      if (statusType.includes('Dampened')) {
        // Add dampened effect
        gameState.activeEffects.push({
          id: generateUUID(),
          type: 'DAMPENED',
          target: targetPlayerId === gameState.player1.id ? 'player1' : 'player2',
          duration: effect.effect_value || 1,
          source: params.sourceCard.name,
          appliedTurn: gameState.turnNumber
        });
        logs.push(`${targetPlayer.username} is Dampened for ${effect.effect_value || 1} turn(s)`);
      }

      return { success: true, gameState, logs };
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error applying status: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }
}

// Main Keyword Processor
export class KeywordProcessor {
  private handlers = new Map<string, KeywordHandler>();

  constructor() {
    this.registerHandler(new DealHandler());
    this.registerHandler(new HealHandler());
    this.registerHandler(new MoveHandler());
    this.registerHandler(new ShoveHandler());
    this.registerHandler(new DrawHandler());
    this.registerHandler(new SignatureHandler());
    this.registerHandler(new DestroyHandler());
    this.registerHandler(new PlaceHandler());
    this.registerHandler(new GainHandler());
    this.registerHandler(new LoseHandler());
    this.registerHandler(new DiscardHandler());
    this.registerHandler(new ApplyHandler());
  }

  private registerHandler(handler: KeywordHandler): void {
    this.handlers.set(handler.keyword, handler);
  }

  validate(params: EffectParams, gameState: GameState): ValidationResult {
    const handler = this.handlers.get(params.effect.type);
    if (!handler) {
      return { 
        isValid: false, 
        errors: [`Unknown effect type: ${params.effect.type}`] 
      };
    }

    return handler.validate(params, gameState);
  }

  execute(params: EffectParams, gameState: GameState): EffectExecutionResult {
    const handler = this.handlers.get(params.effect.type);
    if (!handler) {
      return {
        success: false,
        gameState,
        logs: [`Unknown effect type: ${params.effect.type}`]
      };
    }

    return handler.execute(params, gameState);
  }

  getSupportedKeywords(): string[] {
    return Array.from(this.handlers.keys());
  }
}