// Populate Cards Script - Parse Cards.md and populate database with new effect system
import { readFileSync } from 'fs';
import { CardDataParser } from '../parsers/card-data-parser';
import { createClient } from '@supabase/supabase-js';

// Supabase configuration - these would typically come from environment variables
const SUPABASE_URL = process.env.SUPABASE_URL || 'your-supabase-url';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'your-supabase-anon-key';

interface PopulateResult {
  success: boolean;
  cardsProcessed: number;
  effectStepsCreated: number;
  errors: string[];
}

export class CardPopulator {
  private supabase: any;
  private parser: CardDataParser;

  constructor() {
    this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    this.parser = new CardDataParser();
  }

  /**
   * Main method to populate cards from Cards.md file
   */
  async populateFromCardsMarkdown(filePath: string = './Cards.md'): Promise<PopulateResult> {
    const result: PopulateResult = {
      success: false,
      cardsProcessed: 0,
      effectStepsCreated: 0,
      errors: []
    };

    try {
      console.log('📖 Reading Cards.md file...');
      
      // Read the Cards.md file
      const cardsContent = readFileSync(filePath, 'utf-8');
      console.log(`✅ Cards.md loaded (${cardsContent.length} characters)`);

      // Parse cards from markdown
      console.log('🔍 Parsing cards from markdown...');
      const parsedCards = this.parser.parseCardsMarkdown(cardsContent);
      console.log(`✅ Parsed ${parsedCards.length} cards`);

      // Validate parsed cards
      console.log('🔎 Validating parsed cards...');
      const validationResults = this.validateParsedCards(parsedCards);
      
      if (validationResults.errors.length > 0) {
        console.log('⚠️ Validation warnings:');
        validationResults.errors.forEach(error => console.log(`  - ${error}`));
      }

      // Populate database
      console.log('💾 Populating database...');
      const populateResult = await this.populateDatabase(parsedCards);
      
      result.cardsProcessed = populateResult.cardsProcessed;
      result.effectStepsCreated = populateResult.effectStepsCreated;
      result.errors = populateResult.errors;
      result.success = populateResult.errors.length === 0;

      if (result.success) {
        console.log('🎉 Cards populated successfully!');
        console.log(`📊 Summary: ${result.cardsProcessed} cards, ${result.effectStepsCreated} effect steps`);
      } else {
        console.log('❌ Population completed with errors:');
        result.errors.forEach(error => console.log(`  - ${error}`));
      }

      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`💥 Fatal error: ${errorMessage}`);
      
      result.errors.push(errorMessage);
      return result;
    }
  }

  /**
   * Validate parsed cards before database insertion
   */
  private validateParsedCards(cards: any[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    for (const card of cards) {
      const validation = this.parser.validateCard(card);
      if (!validation.valid) {
        errors.push(`Card "${card.name}": ${validation.errors.join(', ')}`);
      }
    }

    // Check for duplicate card names
    const names = cards.map(c => c.name);
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    if (duplicates.length > 0) {
      errors.push(`Duplicate card names found: ${[...new Set(duplicates)].join(', ')}`);
    }

    // Check for reasonable card distribution
    const elements = ['FIRE', 'WATER', 'AIR', 'EARTH', 'SHADOW', 'LIGHTNING'];
    for (const element of elements) {
      const count = cards.filter(c => c.element === element).length;
      if (count === 0) {
        errors.push(`No cards found for element: ${element}`);
      }
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Populate database with parsed cards
   */
  private async populateDatabase(cards: any[]): Promise<{
    cardsProcessed: number;
    effectStepsCreated: number;
    errors: string[];
  }> {
    const result = {
      cardsProcessed: 0,
      effectStepsCreated: 0,
      errors: [] as string[]
    };

    try {
      // Clear existing effect_steps (optional - remove if you want to preserve existing data)
      console.log('🗑️ Clearing existing effect steps...');
      await this.supabase
        .from('effect_steps')
        .delete()
        .neq('id', 0); // Delete all rows

      for (const card of cards) {
        try {
          // Insert or update card
          const cardResult = await this.upsertCard(card);
          if (!cardResult.success) {
            result.errors.push(`Failed to upsert card ${card.name}: ${cardResult.error}`);
            continue;
          }

          const cardId = cardResult.cardId!;
          result.cardsProcessed++;

          // Insert effect steps
          const effectsResult = await this.insertEffectSteps(cardId, card.effect_steps);
          if (!effectsResult.success) {
            result.errors.push(`Failed to insert effects for ${card.name}: ${effectsResult.error}`);
            continue;
          }

          result.effectStepsCreated += effectsResult.stepsCreated;
          console.log(`✅ ${card.name}: ${card.effect_steps.length} effect steps`);

        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(`Error processing card ${card.name}: ${errorMessage}`);
        }
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      result.errors.push(`Database error: ${errorMessage}`);
    }

    return result;
  }

  /**
   * Insert or update a card in the database
   */
  private async upsertCard(card: any): Promise<{ success: boolean; cardId?: number; error?: string }> {
    try {
      // Check if card exists
      const { data: existingCard } = await this.supabase
        .from('cards')
        .select('id')
        .eq('name', card.name)
        .single();

      if (existingCard) {
        // Update existing card
        const { error } = await this.supabase
          .from('cards')
          .update({
            element: card.element,
            description: card.description,
            extra_play: card.effect_steps.some((step: any) => step.type === 'EXTRA_PLAY'),
            effect_system_version: 2,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingCard.id);

        if (error) {
          return { success: false, error: error.message };
        }

        return { success: true, cardId: existingCard.id };
      } else {
        // Insert new card
        const { data, error } = await this.supabase
          .from('cards')
          .insert({
            name: card.name,
            element: card.element,
            description: card.description,
            extra_play: card.effect_steps.some((step: any) => step.type === 'EXTRA_PLAY'),
            effect_system_version: 2
          })
          .select('id')
          .single();

        if (error) {
          return { success: false, error: error.message };
        }

        return { success: true, cardId: data.id };
      }

    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : String(error) 
      };
    }
  }

  /**
   * Insert effect steps for a card
   */
  private async insertEffectSteps(cardId: number, effectSteps: any[]): Promise<{
    success: boolean;
    stepsCreated: number;
    error?: string;
  }> {
    try {
      // Delete existing effect steps for this card
      await this.supabase
        .from('effect_steps')
        .delete()
        .eq('card_id', cardId);

      if (effectSteps.length === 0) {
        return { success: true, stepsCreated: 0 };
      }

      // Prepare effect steps for insertion
      const stepsToInsert = effectSteps.map((step, index) => ({
        card_id: cardId,
        step_order: index + 1,
        effect_type: step.type,
        effect_value: step.value || null,
        effect_target: step.target || null,
        condition_text: step.condition || null,
        modifiers: step.modifiers || {}
      }));

      // Insert effect steps
      const { error } = await this.supabase
        .from('effect_steps')
        .insert(stepsToInsert);

      if (error) {
        return { success: false, stepsCreated: 0, error: error.message };
      }

      return { success: true, stepsCreated: effectSteps.length };

    } catch (error) {
      return {
        success: false,
        stepsCreated: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Verify the populated data
   */
  async verifyPopulation(): Promise<{ cards: number; effectSteps: number; errors: string[] }> {
    const result = { cards: 0, effectSteps: 0, errors: [] as string[] };

    try {
      // Count cards
      const { count: cardsCount, error: cardsError } = await this.supabase
        .from('cards')
        .select('*', { count: 'exact', head: true })
        .eq('effect_system_version', 2);

      if (cardsError) {
        result.errors.push(`Error counting cards: ${cardsError.message}`);
      } else {
        result.cards = cardsCount || 0;
      }

      // Count effect steps
      const { count: stepsCount, error: stepsError } = await this.supabase
        .from('effect_steps')
        .select('*', { count: 'exact', head: true });

      if (stepsError) {
        result.errors.push(`Error counting effect steps: ${stepsError.message}`);
      } else {
        result.effectSteps = stepsCount || 0;
      }

      console.log(`📊 Verification: ${result.cards} cards, ${result.effectSteps} effect steps`);

    } catch (error) {
      result.errors.push(`Verification error: ${error instanceof Error ? error.message : String(error)}`);
    }

    return result;
  }

  /**
   * Generate sample cards for testing (if Cards.md is not available)
   */
  generateSampleCards(): any[] {
    return [
      {
        id: 1,
        name: 'Fireball',
        element: 'FIRE',
        description: 'DEAL 3 DAMAGE to Opponent.',
        effect_steps: [
          {
            type: 'DEAL_DAMAGE',
            value: 3,
            target: 'OPPONENT'
          }
        ]
      },
      {
        id: 2,
        name: 'Heal',
        element: 'WATER',
        description: 'HEAL 2 HP to Self.',
        effect_steps: [
          {
            type: 'HEAL',
            value: 2,
            target: 'SELF'
          }
        ]
      },
      {
        id: 3,
        name: 'Wind Dash',
        element: 'AIR',
        description: 'MOVE Self 2 spaces Towards Opponent.',
        effect_steps: [
          {
            type: 'MOVE',
            value: 2,
            target: 'SELF',
            modifiers: { direction: 'TOWARDS_OPPONENT' }
          }
        ]
      },
      {
        id: 4,
        name: 'Stone Armor',
        element: 'EARTH',
        description: 'GAIN 2 Armor.',
        effect_steps: [
          {
            type: 'GAIN_ARMOR',
            value: 2,
            target: 'SELF'
          }
        ]
      },
      {
        id: 5,
        name: 'Stoke the Flames',
        element: 'FIRE',
        description: 'SIGNATURE: Your next card this turn gains: "DEAL 1 additional DAMAGE to Opponent"',
        effect_steps: [
          {
            type: 'SIGNATURE_BUFF',
            modifiers: {
              description: 'Your next card this turn gains: "DEAL 1 additional DAMAGE to Opponent"'
            }
          }
        ]
      }
    ];
  }
}

// CLI script execution
if (require.main === module) {
  const populator = new CardPopulator();
  
  async function main() {
    try {
      // Check if Cards.md exists, otherwise use sample data
      const cardsPath = process.argv[2] || './Cards.md';
      
      console.log('🚀 Starting card population process...\n');
      
      const result = await populator.populateFromCardsMarkdown(cardsPath);
      
      if (result.success) {
        console.log('\n✅ Population successful!');
        
        // Verify the data
        const verification = await populator.verifyPopulation();
        if (verification.errors.length === 0) {
          console.log('✅ Data verification passed');
        } else {
          console.log('⚠️ Verification warnings:');
          verification.errors.forEach(error => console.log(`  - ${error}`));
        }
      } else {
        console.log('\n❌ Population failed:');
        result.errors.forEach(error => console.log(`  - ${error}`));
        process.exit(1);
      }
      
    } catch (error) {
      console.error('💥 Script failed:', error);
      process.exit(1);
    }
  }
  
  main();
}

// Export for CLI usage