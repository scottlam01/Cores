// Card Data Parser - Converts Cards.md to new effect_steps format
import type { Card, EffectStep } from '../types/effect-system';

interface ParsedCard {
  id: number;
  name: string;
  element: 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING';
  description: string;
  effect_steps: EffectStep[];
}

export class CardDataParser {
  
  /**
   * Parse all cards from Cards.md content
   */
  parseCardsMarkdown(content: string): ParsedCard[] {
    const cards: ParsedCard[] = [];
    
    // Split content into element sections
    const sections = this.extractElementSections(content);
    
    for (const section of sections) {
      const sectionCards = this.parseElementSection(section);
      cards.push(...sectionCards);
    }
    
    console.log(`Parsed ${cards.length} cards from Cards.md`);
    return cards;
  }

  /**
   * Extract element sections from markdown
   */
  private extractElementSections(content: string): ElementSection[] {
    const sections: ElementSection[] = [];
    const lines = content.split('\n');
    
    let currentSection: ElementSection | null = null;
    
    for (const line of lines) {
      // Check for element headers like "**Fire" or "**Water"
      const elementMatch = line.match(/\*\*(\w+)/);
      if (elementMatch) {
        if (currentSection) {
          sections.push(currentSection);
        }
        currentSection = {
          element: elementMatch[1].toUpperCase() as 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING',
          rows: []
        };
        continue;
      }
      
      // Parse card rows (format: | # | Card Name | Effect |)
      const cardRowMatch = line.match(/\|\s*(\d+)\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*(.+?)\s*\|/);
      if (cardRowMatch && currentSection) {
        currentSection.rows.push({
          number: parseInt(cardRowMatch[1]),
          name: cardRowMatch[2].trim(),
          effect: cardRowMatch[3].trim()
        });
      }
    }
    
    if (currentSection) {
      sections.push(currentSection);
    }
    
    return sections;
  }

  /**
   * Parse cards from an element section
   */
  private parseElementSection(section: ElementSection): ParsedCard[] {
    const cards: ParsedCard[] = [];
    
    for (const row of section.rows) {
      try {
        const card = this.parseCardRow(row, section.element);
        cards.push(card);
      } catch (error) {
        console.error(`Error parsing card ${row.name}:`, error);
      }
    }
    
    return cards;
  }

  /**
   * Parse individual card row
   */
  private parseCardRow(row: CardRow, element: 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING'): ParsedCard {
    const effectSteps = this.parseEffectDescription(row.effect);
    
    return {
      id: this.generateCardId(element, row.number),
      name: row.name,
      element: element,
      description: row.effect,
      effect_steps: effectSteps
    };
  }

  /**
   * Parse effect description into effect steps
   */
  private parseEffectDescription(description: string): EffectStep[] {
    const steps: EffectStep[] = [];
    
    // Handle SIGNATURE effects first (they modify the next card)
    if (description.includes('SIGNATURE:')) {
      const signatureStep = this.parseSignatureEffect(description);
      if (signatureStep) steps.push(signatureStep);
      return steps; // SIGNATURE cards typically only have the signature effect
    }
    
    // Split by periods and parse each clause
    const clauses = this.splitEffectClauses(description);
    
    for (let i = 0; i < clauses.length; i++) {
      const clause = clauses[i];
      const step = this.parseEffectClause(clause, i);
      if (step) steps.push(step);
    }
    
    return steps;
  }

  /**
   * Split effect description into individual clauses
   */
  private splitEffectClauses(description: string): string[] {
    // Split by periods but be careful with abbreviations
    return description
      .split(/\.\s+/)
      .map(clause => clause.trim())
      .filter(clause => clause.length > 0);
  }

  /**
   * Parse individual effect clause
   */
  private parseEffectClause(clause: string, order: number): EffectStep | null {
    // Extract condition (if any)
    const condition = this.extractCondition(clause);
    const baseClause = this.removeCondition(clause);
    
    // Parse different effect patterns
    if (baseClause.includes('MOVE')) {
      return this.parseMoveEffect(baseClause, condition);
    } else if (baseClause.includes('DEAL') && baseClause.includes('DAMAGE')) {
      return this.parseDealDamageEffect(baseClause, condition);
    } else if (baseClause.includes('HEAL')) {
      return this.parseHealEffect(baseClause, condition);
    } else if (baseClause.includes('SHOVE')) {
      return this.parseShoveEffect(baseClause, condition);
    } else if (baseClause.includes('DRAW')) {
      return this.parseDrawEffect(baseClause, condition);
    } else if (baseClause.includes('DISCARD')) {
      return this.parseDiscardEffect(baseClause, condition);
    } else if (baseClause.includes('GAIN') && baseClause.includes('Armor')) {
      return this.parseGainArmorEffect(baseClause, condition);
    } else if (baseClause.includes('PLACE') && baseClause.includes('Barrier')) {
      return this.parsePlaceBarrierEffect(baseClause, condition);
    } else if (baseClause.includes('APPLY')) {
      return this.parseApplyStatusEffect(baseClause, condition);
    } else if (baseClause.includes('LOSE') && baseClause.includes('HP')) {
      return this.parseLoseHPEffect(baseClause, condition);
    } else if (baseClause.includes('Destroy') && baseClause.includes('Barrier')) {
      return this.parseDestroyBarrierEffect(baseClause, condition);
    }
    
    console.warn(`Unknown effect pattern: "${clause}"`);
    return null;
  }

  /**
   * Parse SIGNATURE effect
   */
  private parseSignatureEffect(description: string): EffectStep {
    // Extract the signature description
    const signatureMatch = description.match(/SIGNATURE:\s*(.+)/i);
    const signatureDesc = signatureMatch ? signatureMatch[1] : description;
    
    return {
      type: 'SIGNATURE_BUFF',
      modifiers: {
        description: signatureDesc
      }
    };
  }

  /**
   * Parse DEAL DAMAGE effects
   */
  private parseDealDamageEffect(clause: string, condition: string | null): EffectStep {
    const damageMatch = clause.match(/DEAL (\d+) DAMAGE/i);
    const targetMatch = clause.match(/to (Opponent|Self|both)/i);
    
    // Handle additional damage conditions like "DEAL 3 additional DAMAGE"
    const additionalMatch = clause.match(/DEAL (\d+) additional DAMAGE/i);
    
    return {
      type: 'DEAL_DAMAGE',
      value: damageMatch ? parseInt(damageMatch[1]) : (additionalMatch ? parseInt(additionalMatch[1]) : 1),
      target: this.normalizeTarget(targetMatch?.[1] || 'OPPONENT'),
      condition: condition || undefined,
      modifiers: additionalMatch ? { additional: true } : {}
    };
  }

  /**
   * Parse HEAL effects
   */
  private parseHealEffect(clause: string, condition: string | null): EffectStep {
    const healMatch = clause.match(/HEAL (\d+) HP/i);
    const targetMatch = clause.match(/to (Self|Opponent)/i);
    
    return {
      type: 'HEAL',
      value: healMatch ? parseInt(healMatch[1]) : 1,
      target: this.normalizeTarget(targetMatch?.[1] || 'SELF'),
      condition: condition || undefined
    };
  }

  /**
   * Parse MOVE effects
   */
  private parseMoveEffect(clause: string, condition: string | null): EffectStep {
    const spacesMatch = clause.match(/(\d+) space/i);
    const directionMatch = clause.match(/(Towards|Away from) Opponent/i);
    const targetMatch = clause.match(/MOVE (Self|Opponent|Self and Opponent)/i);
    
    let direction = 'TOWARDS_OPPONENT';
    
    // Check for "back" keyword which means BACKWARD
    if (clause.toLowerCase().includes('back')) {
      direction = 'BACKWARD';
    } else if (directionMatch?.[1] === 'Away from') {
      direction = 'AWAY_FROM_OPPONENT';
    }
    
    let target = 'SELF';
    if (targetMatch?.[1] === 'Self and Opponent') {
      target = 'BOTH';
    } else if (targetMatch?.[1] === 'Opponent') {
      target = 'OPPONENT';
    }
    
    return {
      type: 'MOVE',
      value: spacesMatch ? parseInt(spacesMatch[1]) : 1,
      target: target as any,
      condition: condition || undefined,
      modifiers: { direction }
    };
  }

  /**
   * Parse SHOVE effects
   */
  private parseShoveEffect(clause: string, condition: string | null): EffectStep {
    const spacesMatch = clause.match(/SHOVE (\d+)/i);
    
    return {
      type: 'SHOVE',
      value: spacesMatch ? parseInt(spacesMatch[1]) : 1,
      target: 'OPPONENT',
      condition: condition || undefined
    };
  }

  /**
   * Parse DRAW effects
   */
  private parseDrawEffect(clause: string, condition: string | null): EffectStep {
    const cardsMatch = clause.match(/DRAW (\d+)/i);
    
    return {
      type: 'DRAW',
      value: cardsMatch ? parseInt(cardsMatch[1]) : 1,
      target: 'SELF',
      condition: condition || undefined
    };
  }

  /**
   * Parse DISCARD effects
   */
  private parseDiscardEffect(clause: string, condition: string | null): EffectStep {
    const cardsMatch = clause.match(/DISCARD (\d+)/i);
    
    return {
      type: 'DISCARD',
      value: cardsMatch ? parseInt(cardsMatch[1]) : 1,
      target: 'SELF',
      condition: condition || undefined
    };
  }

  /**
   * Parse GAIN ARMOR effects
   */
  private parseGainArmorEffect(clause: string, condition: string | null): EffectStep {
    const armorMatch = clause.match(/GAIN (\d+) Armor/i);
    
    // Check for on-break effects
    let onBreakEffect = null;
    if (clause.includes('deals') && clause.includes('DAMAGE back')) {
      const damageMatch = clause.match(/deals (\d+) DAMAGE back/i);
      onBreakEffect = {
        type: 'DEAL_DAMAGE',
        value: damageMatch ? parseInt(damageMatch[1]) : 1,
        target: 'OPPONENT'
      };
    }
    
    return {
      type: 'GAIN_ARMOR',
      value: armorMatch ? parseInt(armorMatch[1]) : 1,
      target: 'SELF',
      condition: condition || undefined,
      modifiers: onBreakEffect ? { onBreak: onBreakEffect } : {}
    };
  }

  /**
   * Parse PLACE BARRIER effects
   */
  private parsePlaceBarrierEffect(clause: string, condition: string | null): EffectStep {
    return {
      type: 'PLACE_BARRIER',
      value: 1,
      target: 'SELF',
      condition: condition || undefined
    };
  }

  /**
   * Parse APPLY STATUS effects
   */
  private parseApplyStatusEffect(clause: string, condition: string | null): EffectStep {
    let statusName = 'UNKNOWN';
    let duration = 1;
    
    if (clause.includes('Dampened')) {
      statusName = 'DAMPENED';
      const durationMatch = clause.match(/for (\d+) turn/i);
      duration = durationMatch ? parseInt(durationMatch[1]) : 1;
    }
    
    if (clause.includes('cannot be moved')) {
      statusName = 'IMMOVABLE';
    }
    
    return {
      type: 'APPLY_STATUS',
      value: duration,
      target: 'OPPONENT',
      condition: condition || undefined,
      modifiers: { statusName }
    };
  }

  /**
   * Parse LOSE HP effects
   */
  private parseLoseHPEffect(clause: string, condition: string | null): EffectStep {
    const hpMatch = clause.match(/LOSE (\d+) HP/i);
    
    return {
      type: 'DEAL_DAMAGE', // LOSE HP is essentially self-damage
      value: hpMatch ? parseInt(hpMatch[1]) : 1,
      target: 'SELF',
      condition: condition || undefined
    };
  }

  /**
   * Parse Destroy Barrier effects
   */
  private parseDestroyBarrierEffect(clause: string, condition: string | null): EffectStep {
    // This would be a custom effect type, but for now we'll handle it as a special modifier
    return {
      type: 'PLACE_BARRIER', // Placeholder - would need custom DESTROY_BARRIER type
      value: -1, // Negative value indicates destruction
      target: 'SELF',
      condition: condition || undefined,
      modifiers: { destroy: true }
    };
  }

  /**
   * Extract condition from clause
   */
  private extractCondition(clause: string): string | null {
    // Common condition patterns
    const conditionPatterns = [
      /^If adjacent/i,
      /^If opponent HP ≤ \d+/i,
      /^If opponent is \d+ or more spaces away/i,
      /^If there is a Barrier between/i,
      /^If adjacent after movement/i
    ];
    
    for (const pattern of conditionPatterns) {
      const match = clause.match(pattern);
      if (match) {
        return match[0];
      }
    }
    
    return null;
  }

  /**
   * Remove condition from clause
   */
  private removeCondition(clause: string): string {
    const condition = this.extractCondition(clause);
    if (condition) {
      return clause.replace(condition, '').replace(/^,\s*/, '').trim();
    }
    return clause;
  }

  /**
   * Normalize target strings
   */
  private normalizeTarget(target: string): 'SELF' | 'OPPONENT' | 'BOTH' {
    switch (target?.toLowerCase()) {
      case 'self':
        return 'SELF';
      case 'opponent':
        return 'OPPONENT';
      case 'both':
        return 'BOTH';
      default:
        return 'OPPONENT';
    }
  }

  /**
   * Generate unique card ID based on element and number
   */
  private generateCardId(element: string, number: number): number {
    const elementOffset = {
      'FIRE': 0,
      'WATER': 100,
      'EARTH': 200,
      'AIR': 300,
      'SHADOW': 400,
      'LIGHTNING': 500
    };
    
    return (elementOffset[element as keyof typeof elementOffset] || 0) + number;
  }

  /**
   * Validate parsed card data
   */
  validateCard(card: ParsedCard): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!card.name || card.name.trim().length === 0) {
      errors.push('Card name is required');
    }
    
    if (!['FIRE', 'WATER', 'AIR', 'EARTH', 'SHADOW', 'LIGHTNING'].includes(card.element)) {
      errors.push('Invalid element');
    }
    
    if (!card.effect_steps || card.effect_steps.length === 0) {
      errors.push('Card must have at least one effect step');
    }
    
    for (let i = 0; i < card.effect_steps.length; i++) {
      const step = card.effect_steps[i];
      if (!step.type) {
        errors.push(`Effect step ${i + 1} missing type`);
      }
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}

// Supporting interfaces
interface ElementSection {
  element: 'FIRE' | 'WATER' | 'AIR' | 'EARTH' | 'SHADOW' | 'LIGHTNING';
  rows: CardRow[];
}

interface CardRow {
  number: number;
  name: string;
  effect: string;
}