// Effect Chain Manager - Handles sequential resolution of card effects
import type { GameState, Card, CardEffect } from '../types/database';
import type {
  EffectParams,
  EffectExecutionResult,
  EffectContext
} from './types';
import { KeywordProcessor } from './keyword-processor';
import { ConditionChecker } from './condition-checker';
import { generateUUID } from '../utils/uuid';

// Define EffectLogEntry type locally if not exported from types
interface EffectLogEntry {
  id: string;
  turn: number;
  playerId: string;
  cardId: number;
  effectType: string;
  description: string;
  timestamp: number;
  gameStateBefore: Partial<GameState>;
  gameStateAfter: Partial<GameState>;
}

export class EffectChainManager {
  private keywordProcessor: KeywordProcessor;
  private conditionChecker: ConditionChecker;

  constructor() {
    this.keywordProcessor = new KeywordProcessor();
    this.conditionChecker = new ConditionChecker();
  }

  async processCardEffects(
    card: Card,
    gameState: GameState,
    playerId: string
  ): Promise<EffectExecutionResult> {
    const allLogs: string[] = [];
    let currentState = { ...gameState };
    const effectLog: EffectLogEntry[] = [];

    try {
      // Debug logging
      console.log('Processing card:', card.name, 'with effects:', card.effects);
      
      // Apply signature effects first if any
      currentState = this.applySignatureEffects(currentState, playerId, card);

      // Sort effects by execution_order
      const sortedEffects = (card.effects || []).sort((a, b) =>
        a.execution_order - b.execution_order
      );

      allLogs.push(`Processing ${sortedEffects.length} effects for ${card.name}`);

      // Process each effect in sequence
      for (const effect of sortedEffects) {
        const effectParams: EffectParams = {
          effect,
          sourceCard: card,
          playerId,
        };

        // Check if effect condition is met
        const conditionMet = await this.checkEffectCondition(effect, currentState, {
          sourceCard: card,
          playerId,
          turnNumber: currentState.turnNumber,
          phase: currentState.phase
        });

        if (!conditionMet) {
          allLogs.push(`Effect ${effect.type} condition not met, skipping`);
          continue;
        }

        // Validate effect before execution
        const validation = this.keywordProcessor.validate(effectParams, currentState);
        if (!validation.isValid) {
          allLogs.push(`Effect ${effect.type} validation failed: ${validation.errors.join(', ')}`);
          continue;
        }

        // Store state before effect for logging
        const stateBefore = this.createStateSnapshot(currentState);

        // Execute the effect
        const result = this.keywordProcessor.execute(effectParams, currentState);
        
        if (result.success) {
          currentState = result.gameState;
          allLogs.push(...result.logs);

          // Log the effect execution
          const logEntry: EffectLogEntry = {
            id: generateUUID(),
            turn: currentState.turnNumber,
            playerId,
            cardId: card.id,
            effectType: effect.type,
            description: `${effect.type} ${effect.effect_value || ''} ${effect.target || ''}`.trim(),
            timestamp: Date.now(),
            gameStateBefore: stateBefore,
            gameStateAfter: this.createStateSnapshot(currentState)
          };
          
          effectLog.push(logEntry);
          currentState.effectLog.push(logEntry);

          // Check for triggered effects (like token triggers)
          const triggeredEffects = await this.checkTriggeredEffects(currentState, effect, playerId);
          if (triggeredEffects.length > 0) {
            allLogs.push(`${triggeredEffects.length} effects triggered`);
            // Process triggered effects recursively
            for (const triggeredEffect of triggeredEffects) {
              const triggerResult = this.keywordProcessor.execute(triggeredEffect, currentState);
              if (triggerResult.success) {
                currentState = triggerResult.gameState;
                allLogs.push(...triggerResult.logs);
              }
            }
          }
        } else {
          allLogs.push(`Effect ${effect.type} execution failed: ${result.logs.join(', ')}`);
        }
      }

      // Clear signature effects after card resolution
      currentState = this.clearSignatureEffects(currentState, playerId);

      return {
        success: true,
        gameState: currentState,
        logs: allLogs
      };

    } catch (error) {
      return {
        success: false,
        gameState: currentState,
        logs: [...allLogs, `Error processing card effects: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  private async checkEffectCondition(
    effect: CardEffect,
    gameState: GameState,
    context: EffectContext
  ): Promise<boolean> {
    return await this.conditionChecker.evaluate(effect.condition, gameState, context);
  }

  private applySignatureEffects(gameState: GameState, playerId: string, card: Card): GameState {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    if (player.signatureActive && !player.signatureActive.appliedToNextCard) {
      // Apply signature effect to this card
      console.log(`Applying signature effect "${player.signatureActive.effect}" to ${card.name}`);
      player.signatureActive.appliedToNextCard = true;
      
      // Parse the signature effect and add it to the card
      card.effects = card.effects || [];
      
      // Parse different signature effect patterns
      const effectText = player.signatureActive.effect;
      
      if (effectText.includes('DRAW 1 card')) {
        card.effects.push({
          id: -999,
          card_id: card.id,
          type: 'DRAW',
          effect_value: 1,
          target: 'SELF',
          execution_order: 999,
          condition: undefined,
          additional_data: 'Added by signature effect'
        });
      } else if (effectText.includes('HEAL') && effectText.includes('HP')) {
        // Extract heal value
        const healMatch = effectText.match(/HEAL (\d+) HP/);
        if (healMatch) {
          card.effects.push({
            id: -998,
            card_id: card.id,
            type: 'HEAL',
            effect_value: parseInt(healMatch[1]),
            target: 'SELF',
            execution_order: 999,
            condition: undefined,
            additional_data: 'Added by signature effect'
          });
        }
      } else if (effectText.includes('DEAL') && effectText.includes('DAMAGE')) {
        // Extract damage value
        const damageMatch = effectText.match(/DEAL (\d+) DAMAGE/);
        if (damageMatch) {
          card.effects.push({
            id: -997,
            card_id: card.id,
            type: 'DEAL',
            effect_value: parseInt(damageMatch[1]),
            target: 'OPPONENT',
            execution_order: 999,
            condition: undefined,
            additional_data: 'Added by signature effect'
          });
        }
      } else if (effectText.includes('APPLY') && effectText.includes('Dampened')) {
        // Extract duration
        const durationMatch = effectText.match(/for (\d+) turn/);
        card.effects.push({
          id: -996,
          card_id: card.id,
          type: 'APPLY',
          effect_value: durationMatch ? parseInt(durationMatch[1]) : 1,
          target: 'OPPONENT',
          execution_order: 999,
          condition: undefined,
          additional_data: 'Dampened'
        });
      } else if (effectText.includes('SHOVE')) {
        // Extract shove value
        const shoveMatch = effectText.match(/SHOVE (\d+)/);
        if (shoveMatch) {
          card.effects.push({
            id: -995,
            card_id: card.id,
            type: 'SHOVE',
            effect_value: parseInt(shoveMatch[1]),
            target: 'OPPONENT',
            execution_order: 999,
            condition: undefined,
            additional_data: 'Added by signature effect'
          });
        }
      } else if (effectText.includes('MOVE') && effectText.includes('spaces')) {
        // Extract move value
        const moveMatch = effectText.match(/MOVE Self (\d+) spaces/);
        if (moveMatch) {
          card.effects.push({
            id: -994,
            card_id: card.id,
            type: 'MOVE',
            effect_value: parseInt(moveMatch[1]),
            target: 'SELF',
            direction: 'TOWARDS_OPPONENT',
            execution_order: 999,
            condition: undefined,
            additional_data: 'Added by signature effect'
          });
        }
      } else if (effectText.includes('PLACE') && effectText.includes('Barrier')) {
        card.effects.push({
          id: -993,
          card_id: card.id,
          type: 'PLACE',
          effect_value: 1,
          target: 'SELF',
          execution_order: 999,
          condition: undefined,
          additional_data: 'BARRIER'
        });
      } else if (effectText.includes('GAIN') && effectText.includes('Armor')) {
        // Extract armor value
        const armorMatch = effectText.match(/GAIN (\d+) Armor/);
        if (armorMatch) {
          card.effects.push({
            id: -992,
            card_id: card.id,
            type: 'GAIN',
            effect_value: parseInt(armorMatch[1]),
            target: 'SELF',
            execution_order: 999,
            condition: undefined,
            additional_data: 'Added by signature effect'
          });
        }
      } else if (effectText.includes('ignores any negative status effects')) {
        // This would need special handling in the keyword processor
        card.effects.push({
          id: -991,
          card_id: card.id,
          type: 'SIGNATURE',
          effect_value: 1,
          target: 'SELF',
          execution_order: 0, // Execute first to ignore status effects
          condition: undefined,
          additional_data: 'ignore_negative_status'
        });
      }
      
      console.log(`Added signature effects to ${card.name}:`, card.effects.filter(e => e.id < 0));
      
      // Add the signature effect to active effects for this turn
      gameState.activeEffects.push({
        id: generateUUID(),
        type: 'SIGNATURE',
        target: playerId === gameState.player1.id ? 'player1' : 'player2',
        duration: 1,
        source: player.signatureActive.source,
        appliedTurn: gameState.turnNumber,
        data: { effect: player.signatureActive.effect, cardName: card.name }
      });
    }

    return gameState;
  }

  private clearSignatureEffects(gameState: GameState, playerId: string): GameState {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    if (player.signatureActive?.appliedToNextCard) {
      player.signatureActive = undefined;
    }

    return gameState;
  }

  private async checkTriggeredEffects(
    gameState: GameState,
    triggeredByEffect: CardEffect,
    _playerId: string
  ): Promise<EffectParams[]> {
    const triggeredEffects: EffectParams[] = [];

    // Check token triggers
    for (const token of gameState.tokens) {
      if (token.effect && this.isTokenTriggered(token, triggeredByEffect, gameState)) {
        // Create an effect params for the token trigger
        const tokenEffect: CardEffect = {
          id: -1, // Special ID for token effects
          card_id: -1,
          type: token.effect.action as any,
          target: token.effect.target as any,
          effect_value: token.effect.value,
          execution_order: 1,
          condition: undefined,
          additional_data: undefined
        };

        triggeredEffects.push({
          effect: tokenEffect,
          sourceCard: { 
            id: -1, 
            name: `${token.type} Token`, 
            element: 'FIRE', 
            description: 'Token effect' 
          },
          playerId: token.owner === 'player1' ? gameState.player1.id : gameState.player2.id
        });
      }
    }

    return triggeredEffects;
  }

  private isTokenTriggered(
    token: any,
    effect: CardEffect,
    _gameState: GameState
  ): boolean {
    if (!token.effect) return false;

    // Simple trigger checking - can be expanded based on token types
    if (token.effect.trigger === 'ON_TURN_START' && effect.type === 'MOVE') {
      return true;
    }

    return false;
  }

  private createStateSnapshot(gameState: GameState): Partial<GameState> {
    return {
      player1: {
        ...gameState.player1,
        hand: [...gameState.player1.hand],
        deck: [...gameState.player1.deck],
        discard: [...gameState.player1.discard]
      },
      player2: {
        ...gameState.player2,
        hand: [...gameState.player2.hand],
        deck: [...gameState.player2.deck],
        discard: [...gameState.player2.discard]
      },
      currentTurn: gameState.currentTurn,
      turnNumber: gameState.turnNumber,
      phase: gameState.phase,
      tokens: [...gameState.tokens],
      activeEffects: [...gameState.activeEffects]
    };
  }

  // Utility method to create a basic card effect for testing
  createTestEffect(type: string, value?: number, target?: string): CardEffect {
    return {
      id: Math.random(),
      card_id: -1,
      type: type as any,
      target: target as any,
      effect_value: value,
      execution_order: 1,
      condition: undefined,
      additional_data: undefined
    };
  }
}