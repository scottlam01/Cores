// Fusion System - Handles card fusion mechanics
import type { GameState, Card } from '../types/database';
import type { ValidationResult, EffectExecutionResult, FusionRecord } from './types';
import { generateUUID } from '../utils/uuid';

interface FusionCandidate {
  cardId: number;
  cards: Card[];
  fusedCard: Card;
}

export class FusionSystem {
  
  /**
   * Check what fusion combinations are available for a player
   */
  checkFusionAvailable(hand: Card[]): FusionCandidate[] {
    const cardCounts = new Map<number, Card[]>();
    
    // Group cards by ID
    hand.forEach(card => {
      if (!cardCounts.has(card.id)) {
        cardCounts.set(card.id, []);
      }
      cardCounts.get(card.id)!.push(card);
    });
    
    // Find cards with 3 or more copies
    return Array.from(cardCounts.entries())
      .filter(([_, cards]) => cards.length >= 3)
      .map(([cardId, cards]) => ({
        cardId,
        cards: cards.slice(0, 3), // Take first 3 copies
        fusedCard: this.calculateFusedCard(cards[0])
      }));
  }

  /**
   * Validate if a fusion can be performed
   */
  validateFusion(gameState: GameState, playerId: string, cardIds: number[]): ValidationResult {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    
    // Check if it's player's turn
    const isPlayerTurn = (gameState.currentTurn === 'player1' && playerId === gameState.player1.id) ||
                        (gameState.currentTurn === 'player2' && playerId === gameState.player2.id);
    
    if (!isPlayerTurn) {
      return { isValid: false, errors: ['Not your turn'] };
    }

    // Must have exactly 3 cards
    if (cardIds.length !== 3) {
      return { isValid: false, errors: ['Fusion requires exactly 3 cards'] };
    }

    // All cards must be identical
    const firstCardId = cardIds[0];
    if (!cardIds.every(id => id === firstCardId)) {
      return { isValid: false, errors: ['All cards must be identical for fusion'] };
    }

    // Check if player has all 3 cards in hand
    const cardsInHand = player.hand.filter(card => card.id === firstCardId);
    if (cardsInHand.length < 3) {
      return { isValid: false, errors: ['Not enough copies of card in hand'] };
    }

    // Check if player has room in hand for fused card (removes 3, adds 1, net -2)
    // This should always pass since we're removing more than adding
    
    return { isValid: true, errors: [] };
  }

  /**
   * Perform the fusion
   */
  performFusion(gameState: GameState, playerId: string, cardIds: number[]): EffectExecutionResult {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    const cardId = cardIds[0]; // All should be the same
    
    try {
      // Find the cards in hand
      const cardsToFuse = player.hand.filter(card => card.id === cardId).slice(0, 3);
      if (cardsToFuse.length < 3) {
        return {
          success: false,
          gameState,
          logs: ['Not enough cards to fuse']
        };
      }

      // Remove the 3 cards from hand
      cardsToFuse.forEach(card => {
        const index = player.hand.findIndex(h => h === card);
        if (index !== -1) {
          player.hand.splice(index, 1);
        }
      });

      // Create fused card
      const fusedCard = this.calculateFusedCard(cardsToFuse[0]);
      
      // Add fused card to hand
      player.hand.push(fusedCard);

      // Apply fusion penalty (skip next draw)
      player.fusionPenalty = true;

      // Record fusion in history
      const fusionRecord: FusionRecord = {
        id: generateUUID(),
        cardId: cardId,
        playerId: playerId,
        turn: gameState.turnNumber,
        fusedCards: cardIds
      };
      
      gameState.fusionHistory.push(fusionRecord);

      const logs = [
        `${player.username} fuses 3x ${cardsToFuse[0].name}`,
        `Created fused ${fusedCard.name}`,
        `${player.username} will skip their next draw phase`
      ];

      return {
        success: true,
        gameState,
        logs
      };

    } catch (error) {
      return {
        success: false,
        gameState,
        logs: [`Error performing fusion: ${error instanceof Error ? error.message : String(error)}`]
      };
    }
  }

  /**
   * Calculate the enhanced effects for a fused card
   */
  private calculateFusedCard(baseCard: Card): Card {
    const fusedCard: Card = {
      ...baseCard,
      id: baseCard.id + 10000, // Offset ID to distinguish fused cards
      name: `Fused ${baseCard.name}`,
      description: `Enhanced version: ${baseCard.description}`,
      effects: baseCard.effects?.map(effect => ({
        ...effect,
        id: effect.id + 10000, // Offset effect IDs
        card_id: baseCard.id + 10000,
        // Triple numerical effects
        effect_value: effect.effect_value ? effect.effect_value * 3 : effect.effect_value,
        // Keep non-numerical effects unchanged
        additional_data: effect.additional_data
      }))
    };

    return fusedCard;
  }

  /**
   * Check if a card is a fused card
   */
  isFusedCard(card: Card): boolean {
    return card.id > 10000; // Simple check based on ID offset
  }

  /**
   * Get fusion candidates for a specific player
   */
  getFusionCandidatesForPlayer(gameState: GameState, playerId: string): FusionCandidate[] {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    return this.checkFusionAvailable(player.hand);
  }

  /**
   * Get fusion history for the match
   */
  getFusionHistory(gameState: GameState): FusionRecord[] {
    return gameState.fusionHistory;
  }

  /**
   * Check if player has fusion penalty active
   */
  hasFusionPenalty(gameState: GameState, playerId: string): boolean {
    const player = playerId === gameState.player1.id ? gameState.player1 : gameState.player2;
    return !!player.fusionPenalty;
  }
}