// Effect Resolver - Core sequential effect resolution engine
import type {
  GameState,
  Card,
  EffectStep,
  EffectExecutionResult,
  ConditionContext,
  BarrierToken,
  PlayerState
} from '../types/effect-system';

import { ConditionEvaluator } from './condition-evaluator';
import { StatusManager } from './status-manager';
import { GameLogger } from './game-logger';
import { generateUUID } from '../utils/uuid';

export class EffectResolver {
  private conditionEvaluator: ConditionEvaluator;
  private statusManager: StatusManager;
  private logger?: GameLogger;

  constructor(logger?: GameLogger) {
    this.conditionEvaluator = new ConditionEvaluator();
    this.statusManager = new StatusManager();
    this.logger = logger;
  }

  /**
   * Main card resolution method - implements the specification's algorithm
   */
  async resolveCard(card: Card, gameState: GameState, playerId: string): Promise<EffectExecutionResult> {
    const logs: string[] = [];
    
    try {
      logs.push(`Resolving card: ${card.name}`);
      
      // 1. Merge pending_next_card_modifiers into card's effect_steps
      const enhancedSteps = this.mergePendingModifiers(card.effect_steps, gameState);
      
      // 2. Clear pending_next_card_modifiers (they've been consumed)
      gameState.pending_next_card_modifiers = [];
      
      // 3. Process each effect step sequentially
      for (let i = 0; i < enhancedSteps.length; i++) {
        const step = enhancedSteps[i];
        logs.push(`Processing step ${i + 1}: ${step.type}`);
        
        // Log effect start
        if (this.logger) {
          this.logger.logEffectStart(gameState, card, step, i);
        }
        
        // a. Evaluate condition - skip if false
        const conditionMet = await this.evaluateCondition(step, gameState, playerId);
        if (!conditionMet) {
          logs.push(`Condition not met for ${step.type}, skipping`);
          continue;
        }
        
        // b. Execute by type
        const stepResult = await this.executeEffectStep(step, gameState, playerId);
        logs.push(...stepResult.logs);
        
        if (!stepResult.success) {
          return { success: false, gameState, logs };
        }
        
        // c. Process triggered effects immediately (armor breaks, barrier destroys, status checks)
        await this.processTriggeredEffects(gameState, step, playerId, logs);
        
        // d. Check win conditions after each step
        const winCondition = this.checkWinConditions(gameState);
        if (winCondition) {
          gameState.phase = 'GAME_OVER';
          logs.push(`Game Over: ${winCondition.reason}`);
          break;
        }
      }
      
      return { success: true, gameState, logs };
      
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [...logs, `Error resolving card: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  /**
   * Merge pending modifiers into card's effect steps (in order)
   */
  private mergePendingModifiers(baseSteps: EffectStep[], gameState: GameState): EffectStep[] {
    const enhancedSteps = [...baseSteps];
    
    // Add pending modifiers to the end (they execute after base effects)
    for (const modifier of gameState.pending_next_card_modifiers) {
      enhancedSteps.push(modifier);
    }
    
    return enhancedSteps;
  }

  /**
   * Evaluate step condition
   */
  private async evaluateCondition(step: EffectStep, gameState: GameState, playerId: string): Promise<boolean> {
    const context: ConditionContext = {
      sourceCard: { name: 'effect', element: 'FIRE' } as Card, // Simplified for step-level context
      playerId,
      turnNumber: gameState.turnNumber,
      phase: gameState.phase,
      gameState
    };
    
    return await this.conditionEvaluator.evaluate(step.condition, gameState, context);
  }

  /**
   * Execute individual effect step by type
   */
  private async executeEffectStep(step: EffectStep, gameState: GameState, playerId: string): Promise<EffectExecutionResult> {
    const logs: string[] = [];
    
    try {
      switch (step.type) {
        case 'DEAL_DAMAGE':
          await this.executeDealDamage(step, gameState, playerId, logs);
          break;
          
        case 'HEAL':
          await this.executeHeal(step, gameState, playerId, logs);
          break;
          
        case 'MOVE':
          await this.executeMove(step, gameState, playerId, logs);
          break;
          
        case 'SHOVE':
          await this.executeShove(step, gameState, playerId, logs);
          break;
          
        case 'DRAW':
          await this.executeDraw(step, gameState, playerId, logs);
          break;
          
        case 'DISCARD':
          await this.executeDiscard(step, gameState, playerId, logs);
          break;
          
        case 'GAIN_ARMOR':
          await this.executeGainArmor(step, gameState, playerId, logs);
          break;
          
        case 'PLACE_BARRIER':
          await this.executePlaceBarrier(step, gameState, playerId, logs);
          break;
          
        case 'APPLY_STATUS':
          await this.executeApplyStatus(step, gameState, playerId, logs);
          break;
          
        case 'EXTRA_PLAY':
          await this.executeExtraPlay(step, gameState, playerId, logs);
          break;
          
        case 'SIGNATURE_BUFF':
          await this.executeSignatureBuff(step, gameState, playerId, logs);
          break;
          
        case 'LOSE_HP':
          await this.executeLoseHP(step, gameState, playerId, logs);
          break;
          
        case 'DESTROY':
          await this.executeDestroy(step, gameState, playerId, logs);
          break;
          
        default:
          logs.push(`Unknown effect type: ${String((step as { type: unknown }).type)}`);
          return { success: false, gameState, logs };
      }
      
      return { success: true, gameState, logs };
      
    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [...logs, `Error executing ${step.type}: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  /**
   * DEAL_DAMAGE implementation
   */
  private async executeDealDamage(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    let damage = step.value || 1;
    const target = step.target || 'OPPONENT';

    // Tidal Surge: +N damage for each other card in your hand. The played
    // card has already left the hand, so hand.length counts the others.
    const perCard = Number(step.modifiers?.plusPerCardInHand ?? 0);
    if (perCard > 0) {
      const handSize = this.getPlayer(gameState, playerId).hand.length;
      damage += perCard * handSize;
      logs.push(`+${perCard * handSize} damage from ${handSize} other card${handSize !== 1 ? 's' : ''} in hand`);
    }
    
    const targets = this.resolveTargets(target, gameState, playerId);
    
    for (const targetPlayer of targets) {
      let modifiedDamage = damage;
      
      // Apply status modifiers (like DAMPENED)
      // Statuses like DAMPENED weaken the attacker's damage, so look at the
      // statuses on the player dealing the damage, not the one taking it.
      if (!this.statusManager.shouldIgnoreNegativeStatus(gameState, playerId)) {
        modifiedDamage = this.statusManager.modifyDamage(gameState, playerId, modifiedDamage);
      }
      
      // Store armor state before damage
      const hadArmor = targetPlayer.armor > 0;
      const armorBreakEffect = targetPlayer.armorBreakEffect;
      
      // Apply damage, then check lethal
      const actualDamage = this.applyDamage(targetPlayer, modifiedDamage);
      logs.push(`${targetPlayer.username} takes ${actualDamage} damage`);
      
      // Log damage
      if (this.logger) {
        this.logger.logDamage(gameState, targetPlayer.username, actualDamage, 'card effect');
      }
      
      // Check for armor break effects
      if (hadArmor && targetPlayer.armor === 0 && armorBreakEffect) {
        logs.push(`${targetPlayer.username}'s armor breaks!`);
        
        // Trigger armor break effect
        if (armorBreakEffect.type === 'DEAL_DAMAGE') {
          const breakDamage = armorBreakEffect.value || 0;
          const breakTarget = armorBreakEffect.target || 'OPPONENT';
          
          // Resolve the break effect
          const breakTargets = this.resolveTargets(breakTarget, gameState, targetPlayer.id);
          for (const breakTargetPlayer of breakTargets) {
            breakTargetPlayer.hp = Math.max(0, breakTargetPlayer.hp - breakDamage);
            logs.push(`Armor break: ${breakTargetPlayer.username} takes ${breakDamage} damage`);
            
            if (this.logger) {
              this.logger.logDamage(gameState, breakTargetPlayer.username, breakDamage, 'armor break');
            }
          }
        }
        
        // Clear the armor break effect after triggering
        delete targetPlayer.armorBreakEffect;
      }
    }
  }

  /**
   * HEAL implementation
   */
  private async executeHeal(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const healing = step.value || 1;
    const target = step.target || 'SELF';
    
    const targets = this.resolveTargets(target, gameState, playerId);
    
    for (const targetPlayer of targets) {
      let modifiedHealing = healing;
      
      // Apply status modifiers
      modifiedHealing = this.statusManager.modifyHealing(gameState, targetPlayer.id, modifiedHealing);
      
      const actualHealing = Math.min(modifiedHealing, targetPlayer.maxHp - targetPlayer.hp);
      targetPlayer.hp += actualHealing;
      logs.push(`${targetPlayer.username} heals ${actualHealing} HP`);
      
      // Log healing
      if (this.logger) {
        this.logger.logHeal(gameState, targetPlayer.username, actualHealing);
      }
    }
  }

  /**
   * MOVE implementation - handles two-track battlefield system
   */
  private async executeMove(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const spaces = step.value || 1;
    const target = step.target || 'SELF';
    
    // Handle direction from modifiers
    let direction = 'TOWARDS_OPPONENT'; // Default is towards opponent (safer than forward)
    if (step.modifiers) {
      // Check for "back" modifier which means BACKWARD
      if (typeof step.modifiers === 'string' && step.modifiers === 'back') {
        direction = 'BACKWARD';
      } else if (typeof step.modifiers === 'object' && step.modifiers.direction) {
        if (step.modifiers.direction === 'back') {
          direction = 'BACKWARD';
        } else {
          direction = step.modifiers.direction;
        }
      }
    }
    
    const targets = this.resolveTargets(target, gameState, playerId);
    
    for (const targetPlayer of targets) {
      // Check if target can be moved
      if (!this.statusManager.canPlayerMove(gameState, targetPlayer.id)) {
        logs.push(`${targetPlayer.username} cannot be moved (status effect)`);
        continue;
      }
      
      const oldPosition = targetPlayer.position;
      let newPosition = this.calculateNewPositionTwoTrack(targetPlayer, spaces, direction);
      // A player moved toward their edge by the other player is stopped by
      // their own barriers, the same as a shove.
      if (targetPlayer.id !== playerId) {
        newPosition = this.stopAtBarrier(gameState, targetPlayer, playerId, oldPosition, newPosition, logs);
      }
      
      const actualSpaces = Math.abs(newPosition - oldPosition);
      targetPlayer.position = newPosition;
      
      logs.push(`${targetPlayer.username} moves ${actualSpaces} spaces to position ${newPosition}`);
      
      // Log state change
      if (this.logger) {
        this.logger.logStateChange(gameState, 'POSITION_CHANGE', {
          player: targetPlayer.username,
          from: oldPosition,
          to: newPosition,
          spaces: actualSpaces
        });
      }
    }
  }

  /**
   * SHOVE implementation - works with two-track battlefield system
   */
  private async executeShove(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const spaces = step.value || 1;
    const opponent = this.getOpponent(gameState, playerId);
    
    // Check if opponent can be moved
    if (!this.statusManager.canPlayerMove(gameState, opponent.id)) {
      logs.push(`${opponent.username} cannot be shoved (status effect)`);
      return;
    }
    
    // In the two-track system:
    // - Both players start at position 11 and move towards their respective 0
    // - Shoving pushes the opponent FORWARD on their track (towards their 0)
    // - This is always bad for the shoved player
    const oldPosition = opponent.position;
    const pushedTo = this.calculateNewPositionTwoTrack(opponent, spaces, 'FORWARD');
    const newPosition = this.stopAtBarrier(gameState, opponent, playerId, oldPosition, pushedTo, logs);
    
    const actualSpaces = Math.abs(newPosition - oldPosition);
    opponent.position = newPosition;
    
    logs.push(`${opponent.username} is shoved ${actualSpaces} spaces to position ${newPosition}`);
    
    // Check if shoved off the board
    if (newPosition < 0) {
      logs.push(`${opponent.username} is pushed off the battlefield!`);
    } else if (newPosition === 0) {
      logs.push(`${opponent.username} is pushed to the edge of the battlefield!`);
    }
  }

  /**
   * DRAW implementation
   */
  private async executeDraw(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const cardsToDraw = step.value || 1;
    const player = this.getPlayer(gameState, playerId);
    
    let drawn = 0;
    for (let i = 0; i < cardsToDraw && player.hand.length < 5; i++) { // MAX_HAND_SIZE = 5
      if (player.deck.length > 0) {
        // Infinite deck system - pick random card from deck pool
        const randomIndex = Math.floor(Math.random() * player.deck.length);
        const originalCard = player.deck[randomIndex];
        
        // Create instance with unique ID
        const cardInstance = {
          ...originalCard,
          instanceId: generateUUID()
        };
        
        player.hand.push(cardInstance);
        drawn++;
      }
    }
    
    logs.push(`${player.username} draws ${drawn} card${drawn !== 1 ? 's' : ''}`);
    
    // Log card draws
    if (this.logger && drawn > 0) {
      for (let i = player.hand.length - drawn; i < player.hand.length; i++) {
        this.logger.logCardDraw(gameState, player.username, player.hand[i]);
      }
    }
  }

  /**
   * DISCARD implementation
   */
  private async executeDiscard(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const cardsToDiscard = step.value || 1;
    const player = this.getPlayer(gameState, playerId);
    
    let discarded = 0;
    for (let i = 0; i < cardsToDiscard && player.hand.length > 0; i++) {
      // Random discard
      const randomIndex = Math.floor(Math.random() * player.hand.length);
      const card = player.hand.splice(randomIndex, 1)[0];
      player.discard.push(card);
      discarded++;
    }
    
    logs.push(`${player.username} discards ${discarded} card${discarded !== 1 ? 's' : ''}`);
    
    // Log discards
    if (this.logger && discarded > 0) {
      this.logger.logStateChange(gameState, 'CARD_DISCARDED', {
        player: player.username,
        count: discarded
      });
    }
  }

  /**
   * GAIN_ARMOR implementation
   */
  private async executeGainArmor(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    let armor = step.value || 1;
    const player = this.getPlayer(gameState, playerId);
    
    // Handle special modifiers
    if (step.modifiers?.perCardInHand) {
      armor = armor * player.hand.length;
      logs.push(`Armor multiplied by hand size (${player.hand.length} cards)`);
    }
    
    const oldArmor = player.armor;
    player.armor += armor;
    
    // Store on-break effect if specified in modifiers
    if (step.modifiers?.onBreak) {
      const onBreakEffect = { ...step.modifiers.onBreak };
      
      // Handle special on-break modifiers
      if (onBreakEffect.modifiers?.halfArmorGained) {
        onBreakEffect.value = Math.ceil(armor / 2);
        logs.push(`On break: will deal ${onBreakEffect.value} damage (half of ${armor} armor)`);
      }
      
      player.armorBreakEffect = onBreakEffect;
    }
    
    logs.push(`${player.username} gains ${armor} armor (${oldArmor} → ${player.armor})`);
    
    // Log armor gain
    if (this.logger) {
      this.logger.logStateChange(gameState, 'ARMOR_GAINED', {
        player: player.username,
        amount: armor,
        newTotal: player.armor
      });
    }
  }

  /**
   * PLACE_BARRIER implementation
   */
  private async executePlaceBarrier(_step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const player = this.getPlayer(gameState, playerId);
    
    const barrier: BarrierToken = {
      id: generateUUID(),
      position: player.position,
      health: 3, // Default barrier health
      owner: playerId,
      createdTurn: gameState.turnNumber
    };
    
    gameState.board.barrier_tokens.push(barrier);
    logs.push(`${player.username} places a barrier at position ${barrier.position}`);
  }

  /**
   * APPLY_STATUS implementation
   */
  private async executeApplyStatus(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    // Handle both legacy statusName and new status format
    const statusName = step.modifiers?.statusName || step.modifiers?.status || 'UNKNOWN';
    const duration = step.modifiers?.duration || step.value || 1;
    const target = step.target || 'OPPONENT';
    
    const targets = this.resolveTargets(target, gameState, playerId);
    
    for (const targetPlayer of targets) {
      const status = this.statusManager.applyStatus(gameState, targetPlayer.id, statusName, duration, step.modifiers);
      logs.push(`Applied ${statusName} to ${targetPlayer.username} for ${duration} turn${duration !== 1 ? 's' : ''}`);
      
      // Log status application
      if (this.logger && status) {
        this.logger.logStatusApplied(gameState, targetPlayer.username, status);
      }
    }
  }

  /**
   * EXTRA_PLAY implementation
   */
  private async executeExtraPlay(_step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    // When a card with extra_play resolves, increment action_limit by 1
    gameState.action_limit += 1;
    logs.push(`Action limit increased to ${gameState.action_limit}`);
    
    // Log action limit change
    if (this.logger) {
      this.logger.logStateChange(gameState, 'ACTION_LIMIT_INCREASE', {
        newLimit: gameState.action_limit,
        player: this.getPlayer(gameState, playerId).username
      });
    }
  }

  /**
   * SIGNATURE_BUFF implementation
   */
  private async executeSignatureBuff(step: EffectStep, gameState: GameState, _playerId: string, logs: string[]): Promise<void> {
    // A SIGNATURE changes "your next card this turn", so it also lets the
    // player play one more card this turn (game rules: "Some cards grant
    // extra plays via SIGNATURE effects").
    gameState.action_limit += 1;
    logs.push(`You may play another card this turn (${gameState.actions_used}/${gameState.action_limit} plays used)`);

    // Handle both description-based and direct modifier formats
    if (step.modifiers?.nextCardModifier) {
      // Direct modifier format (from legacy conversion)
      const modifier = step.modifiers.nextCardModifier;
      
      // Convert modifier to proper EffectStep format
      let effectStep: EffectStep;
      
      if (modifier.type === 'DEAL_DAMAGE') {
        effectStep = {
          type: 'DEAL_DAMAGE',
          value: modifier.value,
          target: modifier.target || 'OPPONENT'
        };
      } else if (modifier.type === 'MOVE') {
        effectStep = {
          type: 'MOVE',
          value: modifier.value,
          target: modifier.target || 'SELF',
          modifiers: modifier.modifiers || { direction: 'TOWARDS_OPPONENT' }
        };
      } else if (modifier.type === 'SHOVE') {
        effectStep = {
          type: 'SHOVE',
          value: modifier.value,
          target: 'OPPONENT'
        };
      } else if (modifier.type === 'LIFE_STEAL') {
        // Life steal is two effects: damage opponent and heal self
        gameState.pending_next_card_modifiers.push({
          type: 'DEAL_DAMAGE',
          value: modifier.value,
          target: modifier.damageTarget || 'OPPONENT'
        });
        effectStep = {
          type: 'HEAL',
          value: modifier.value,
          target: modifier.healTarget || 'SELF'
        };
      } else if (modifier.type === 'MULTI_EFFECT' && modifier.effects) {
        // Handle multi-effect modifiers
        for (const subEffect of modifier.effects) {
          const subStep: EffectStep = {
            type: subEffect.type,
            value: subEffect.value,
            target: subEffect.target || 'OPPONENT',
            ...(subEffect.modifiers ? { modifiers: subEffect.modifiers } : {})
          };
          gameState.pending_next_card_modifiers.push(subStep);
        }
        logs.push(`Signature effect applied: Multiple effects`);
        return;
      } else if (modifier.type === 'GAIN_ARMOR') {
        effectStep = {
          type: 'GAIN_ARMOR',
          value: modifier.value,
          target: 'SELF',
          modifiers: modifier.onBreak ? { onBreak: modifier.onBreak } : undefined
        };
      } else if (modifier.type === 'PLACE_BARRIER') {
        effectStep = {
          type: 'PLACE_BARRIER',
          value: 1,
          target: 'SELF'
        };
      } else if (modifier.type === 'DAMAGE_BOOST') {
        effectStep = {
          type: 'DEAL_DAMAGE',
          value: modifier.value,
          target: 'OPPONENT'
        };
      } else if (modifier.type === 'IGNORE_STATUS') {
        // This is a special modifier that affects the next card's execution
        effectStep = {
          type: 'APPLY_STATUS',
          value: 1,
          target: 'SELF',
          modifiers: { status: 'IGNORE_NEGATIVE_STATUS', duration: 1 }
        };
      } else {
        // Unknown modifier type
        logs.push(`Unknown signature modifier type: ${modifier.type}`);
        return;
      }
      
      gameState.pending_next_card_modifiers.push(effectStep);
      
      // Generate description for logging
      let effectDesc = '';
      if (effectStep.type === 'DEAL_DAMAGE') {
        effectDesc = `Your next card deals ${effectStep.value} additional damage`;
      } else if (effectStep.type === 'MOVE') {
        effectDesc = `Your next card moves ${effectStep.value} spaces ${effectStep.modifiers?.direction || 'forward'}`;
      } else if (effectStep.type === 'SHOVE') {
        effectDesc = `Your next card shoves opponent ${effectStep.value} spaces`;
      } else if (effectStep.type === 'GAIN_ARMOR') {
        effectDesc = `Your next card gains ${effectStep.value} armor`;
        if (effectStep.modifiers?.onBreak) {
          effectDesc += ` that deals damage back when broken`;
        }
      } else if (effectStep.type === 'PLACE_BARRIER') {
        effectDesc = `Your next card places a barrier`;
      } else if (effectStep.type === 'HEAL') {
        effectDesc = `Your next card heals ${effectStep.value} HP`;
      }
      
      logs.push(`Signature effect applied: ${effectDesc}`);
    } else if (step.modifiers?.description) {
      // Description-based format (original)
      const description = step.modifiers.description;
      const modifier = this.parseSignatureDescription(description);
      if (modifier) {
        gameState.pending_next_card_modifiers.push(modifier);
        logs.push(`Signature effect applied: ${description}`);
      } else {
        logs.push(`Failed to parse signature effect: ${description}`);
      }
    } else {
      logs.push(`No signature effect found in modifiers`);
    }
  }

  /**
   * Parse signature effect description into EffectStep
   */
  private parseSignatureDescription(description: string): EffectStep | null {
    // Parse patterns like "Your next card this turn gains: 'DEAL 2 DAMAGE to Opponent'"
    if (description.includes('DEAL') && description.includes('DAMAGE')) {
      const match = /DEAL (\d+) DAMAGE/i.exec(description);
      return {
        type: 'DEAL_DAMAGE',
        value: match ? parseInt(match[1]) : 1,
        target: 'OPPONENT'
      };
    }
    
    if (description.includes('HEAL') && description.includes('HP')) {
      const match = /HEAL (\d+) HP/i.exec(description);
      return {
        type: 'HEAL',
        value: match ? parseInt(match[1]) : 1,
        target: 'SELF'
      };
    }
    
    if (description.includes('MOVE') && description.includes('spaces')) {
      const match = /MOVE Self (\d+) spaces/i.exec(description);
      return {
        type: 'MOVE',
        value: match ? parseInt(match[1]) : 1,
        target: 'SELF',
        modifiers: { direction: 'TOWARDS_OPPONENT' }
      };
    }
    
    if (description.includes('GAIN') && description.includes('Armor')) {
      const match = /GAIN (\d+) Armor/i.exec(description);
      const armorEffect: EffectStep = {
        type: 'GAIN_ARMOR',
        value: match ? parseInt(match[1]) : 1,
        target: 'SELF'
      };
      
      // Check for on-break effects
      if (description.includes('deals') && description.includes('DAMAGE back')) {
        const damageMatch = /deals (\d+) DAMAGE back/i.exec(description);
        armorEffect.modifiers = {
          onBreak: {
            type: 'DEAL_DAMAGE',
            value: damageMatch ? parseInt(damageMatch[1]) : 1,
            target: 'OPPONENT'
          }
        };
      }
      
      return armorEffect;
    }
    
    if (description.includes('SHOVE')) {
      const match = /SHOVE (\d+)/i.exec(description);
      return {
        type: 'SHOVE',
        value: match ? parseInt(match[1]) : 1,
        target: 'OPPONENT'
      };
    }
    
    if (description.includes('PLACE') && description.includes('Barrier')) {
      return {
        type: 'PLACE_BARRIER',
        value: 1,
        target: 'SELF'
      };
    }
    
    // Add more signature parsing patterns as needed
    return null;
  }

  /**
   * LOSE_HP implementation (self-damage)
   */
  private async executeLoseHP(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const damage = step.value || 1;
    const player = this.getPlayer(gameState, playerId);
    
    // Apply damage to self (no armor mitigation for self-damage)
    player.hp = Math.max(0, player.hp - damage);
    logs.push(`${player.username} loses ${damage} HP`);
    
    // Log damage
    if (this.logger) {
      this.logger.logDamage(gameState, player.username, damage, 'self-damage');
    }
  }

  /**
   * Barriers block movement. A barrier sits on its owner's square, on the
   * owner's track. When the other player pushes the owner toward their edge
   * (SHOVE, or a MOVE aimed at them), the owner stops on the barrier's square
   * and the barrier breaks. Breaking an opponent's barrier costs 1 damage.
   */
  private stopAtBarrier(gameState: GameState, mover: PlayerState, actorId: string, from: number, to: number, logs: string[]): number {
    if (to >= from) return to;
    const inTheWay = gameState.board.barrier_tokens
      .filter(b => b.owner === mover.id && b.position <= from && b.position > to)
      .sort((x, y) => y.position - x.position)[0];
    if (!inTheWay) return to;

    gameState.board.barrier_tokens = gameState.board.barrier_tokens.filter(b => b.id !== inTheWay.id);
    logs.push(`${mover.username}'s barrier stops the push at position ${inTheWay.position} and breaks`);
    this.hurtBarrierBreaker(gameState, actorId, 1, logs);
    return inTheWay.position;
  }

  /** The player who destroys an opponent's barrier takes 1 damage for each. */
  private hurtBarrierBreaker(gameState: GameState, breakerId: string, count: number, logs: string[]): void {
    if (count <= 0) return;
    const breaker = this.getPlayer(gameState, breakerId);
    const taken = this.applyDamage(breaker, count);
    logs.push(`${breaker.username} takes ${taken} damage from breaking a barrier`);
    if (this.logger) {
      this.logger.logDamage(gameState, breaker.username, taken, 'barrier');
    }
  }

  /**
   * DESTROY implementation (destroy barriers)
   * With a value (Crumble: 1), destroys that many barriers, the opponent's
   * first. Without one (Eclipse), destroys every barrier on the field.
   */
  private async executeDestroy(step: EffectStep, gameState: GameState, playerId: string, logs: string[]): Promise<void> {
    const all = gameState.board.barrier_tokens;
    const limit = step.value && step.value > 0 ? step.value : all.length;
    const ordered = [...all].sort((x, y) => Number(x.owner === playerId) - Number(y.owner === playerId));
    const destroyed = ordered.slice(0, limit);
    const destroyedIds = new Set(destroyed.map(b => b.id));
    gameState.board.barrier_tokens = all.filter(b => !destroyedIds.has(b.id));
    const barriersDestroyed = destroyed.length;
    
    if (barriersDestroyed > 0) {
      logs.push(`Destroyed ${barriersDestroyed} barrier${barriersDestroyed !== 1 ? 's' : ''}`);
      
      // Log state change
      if (this.logger) {
        this.logger.logStateChange(gameState, 'BARRIERS_DESTROYED', {
          count: barriersDestroyed
        });
      }
      this.hurtBarrierBreaker(gameState, playerId, destroyed.filter(b => b.owner !== playerId).length, logs);
    } else {
      logs.push(`No barriers to destroy`);
    }
  }

  /**
   * Process triggered effects (armor breaks, barrier destroys, status checks)
   */
  private async processTriggeredEffects(_gameState: GameState, triggeringStep: EffectStep, _playerId: string, _logs: string[]): Promise<void> {
    // Check for barrier destruction
    if (triggeringStep.type === 'DEAL_DAMAGE') {
      // Barriers can be destroyed by damage (simplified implementation)
      // In full implementation, would check if damage affects barriers
    }
    
    // Status effects like DAMPENED auto-expire after use (handled in modifyDamage)
    // Other triggered effects would be implemented here
  }

  /**
   * Utility methods
   */
  private resolveTargets(target: string, gameState: GameState, playerId: string): PlayerState[] {
    switch (target) {
      case 'SELF':
        return [this.getPlayer(gameState, playerId)];
      case 'OPPONENT':
        return [this.getOpponent(gameState, playerId)];
      case 'BOTH':
        return [gameState.player1, gameState.player2];
      default:
        return [this.getOpponent(gameState, playerId)];
    }
  }

  private getPlayer(gameState: GameState, playerId: string): PlayerState {
    if (gameState.player1.id === playerId) return gameState.player1;
    if (gameState.player2.id === playerId) return gameState.player2;
    throw new Error(`Player not found: ${playerId}`);
  }

  private getOpponent(gameState: GameState, playerId: string): PlayerState {
    if (gameState.player1.id === playerId) return gameState.player2;
    if (gameState.player2.id === playerId) return gameState.player1;
    throw new Error(`Player not found: ${playerId}`);
  }

  private applyDamage(player: PlayerState, damage: number): number {
    let actualDamage = damage;
    let armorAbsorbed = 0;
    
    // Apply armor first
    if (player.armor > 0) {
      armorAbsorbed = Math.min(player.armor, actualDamage);
      player.armor -= armorAbsorbed;
      actualDamage -= armorAbsorbed;
      
      // Log armor absorption
      if (this.logger && armorAbsorbed > 0) {
        this.logger.logStateChange(player as any, 'ARMOR_ABSORBED', {
          player: player.username,
          damageAbsorbed: armorAbsorbed,
          armorRemaining: player.armor
        });
      }
    }
    
    // Apply remaining damage to HP
    player.hp = Math.max(0, player.hp - actualDamage);
    return damage; // Return original damage for logging
  }

  /**
   * Calculate new position for the two-track battlefield system
   * Both players start at 11 and move towards their respective 0
   * Player 1 moves left (decreasing positions), Player 2 moves right (decreasing positions)
   */
  private calculateNewPositionTwoTrack(player: PlayerState, spaces: number, direction: string): number {
    const currentPos = player.position;
    
    // For two-track system:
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
      // Moving forward/away means decreasing position (towards edge at 0)
      return Math.max(0, currentPos - spaces);
    } else if (direction === 'BACKWARD' || direction === 'TOWARDS_OPPONENT') {
      // Moving backward/towards opponent means increasing position (back towards center at 11)
      return Math.min(11, currentPos + spaces);
    }
    
    // Default to backward movement (safer)
    return Math.min(11, currentPos + spaces);
  }

  private calculateNewPosition(currentPos: number, opponentPos: number, spaces: number, direction: string): number {
    // Legacy method kept for compatibility
    // This method is no longer used in the two-track system
    let targetPos = currentPos;
    
    if (direction === 'FORWARD') {
      targetPos = currentPos + spaces;
    } else if (direction === 'BACKWARD') {
      targetPos = currentPos - spaces;
    } else if (direction === 'TOWARDS_OPPONENT') {
      if (currentPos < opponentPos) {
        targetPos = Math.min(currentPos + spaces, opponentPos - 1);
      } else if (currentPos > opponentPos) {
        targetPos = Math.max(currentPos - spaces, opponentPos + 1);
      }
    } else if (direction === 'AWAY_FROM_OPPONENT') {
      if (currentPos < opponentPos) {
        targetPos = Math.max(currentPos - spaces, 0);
      } else if (currentPos > opponentPos) {
        targetPos = Math.min(currentPos + spaces, 22);
      }
    }
    
    return Math.max(0, Math.min(22, targetPos));
  }

  private checkWinConditions(gameState: GameState): { reason: string } | null {
    // Check HP depletion
    if (gameState.player1.hp <= 0) {
      return { reason: `${gameState.player2.username} wins - ${gameState.player1.username} HP depleted` };
    }
    if (gameState.player2.hp <= 0) {
      return { reason: `${gameState.player1.username} wins - ${gameState.player2.username} HP depleted` };
    }
    
    // Check knocked off board - in two-track system, reaching position 0 or below means losing
    if (gameState.player1.position <= 0) {
      return { reason: `${gameState.player2.username} wins - ${gameState.player1.username} reached the edge` };
    }
    if (gameState.player2.position <= 0) {
      return { reason: `${gameState.player1.username} wins - ${gameState.player2.username} reached the edge` };
    }
    
    return null;
  }
}