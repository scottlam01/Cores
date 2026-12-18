import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameEngine } from '../game-engine';
import type { Card, EffectStep, GameState } from '../../types/effect-system';

// Build a test card that does exactly the steps given.
let nextId = 1000;
function card(steps: EffectStep[], extra: Partial<Card> = {}): Card {
  return {
    id: nextId++,
    name: 'Test Card',
    element: 'FIRE',
    description: 'test',
    effect_steps: steps,
    ...extra,
  };
}

// Put a card in player 1's hand and play it.
async function play(engine: GameEngine, state: GameState, c: Card): Promise<GameState> {
  state.player1.hand.push(c);
  return engine.playCard(state, c.id);
}

describe('GameEngine', () => {
  let engine: GameEngine;
  let state: GameState;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    engine = new GameEngine(false);
    state = engine.initializeGame({}, {});
  });

  describe('initializeGame', () => {
    it('starts both players at 20 HP on space 11 with no armor', () => {
      for (const p of [state.player1, state.player2]) {
        expect(p.hp).toBe(20);
        expect(p.maxHp).toBe(20);
        expect(p.position).toBe(11);
        expect(p.armor).toBe(0);
      }
      expect(state.currentTurn).toBe('player1');
      expect(state.turnNumber).toBe(1);
      expect(state.phase).toBe('MAIN');
      expect(state.action_limit).toBe(1);
      expect(state.actions_used).toBe(0);
    });

    it('deals a 3-card starting hand when a deck exists', () => {
      const deck = [card([]), card([]), card([]), card([]), card([])];
      const s = engine.initializeGame({ deck }, { deck });
      expect(s.player1.hand).toHaveLength(3);
      expect(s.player2.hand).toHaveLength(3);
    });
  });

  describe('damage and armor', () => {
    it('deals damage to the opponent', async () => {
      const s = await play(engine, state, card([{ type: 'DEAL_DAMAGE', value: 4 }]));
      expect(s.player2.hp).toBe(16);
      expect(s.player1.hp).toBe(20);
    });

    it('uses up armor before HP', async () => {
      state.player2.armor = 3;
      const s = await play(engine, state, card([{ type: 'DEAL_DAMAGE', value: 5 }]));
      expect(s.player2.armor).toBe(0);
      expect(s.player2.hp).toBe(18);
    });

    it('never drops HP below 0 and ends the game', async () => {
      state.player2.hp = 2;
      const s = await play(engine, state, card([{ type: 'DEAL_DAMAGE', value: 10 }]));
      expect(s.player2.hp).toBe(0);
      expect(s.phase).toBe('GAME_OVER');
    });

    it('GAIN_ARMOR adds armor to the player', async () => {
      const s = await play(engine, state, card([{ type: 'GAIN_ARMOR', value: 3 }]));
      expect(s.player1.armor).toBe(3);
    });

    it('LOSE_HP ignores armor', async () => {
      state.player1.armor = 5;
      const s = await play(engine, state, card([{ type: 'LOSE_HP', value: 2 }]));
      expect(s.player1.hp).toBe(18);
      expect(s.player1.armor).toBe(5);
    });
  });

  describe('healing', () => {
    it('heals the player', async () => {
      state.player1.hp = 10;
      const s = await play(engine, state, card([{ type: 'HEAL', value: 4 }]));
      expect(s.player1.hp).toBe(14);
    });

    it('cannot heal above max HP', async () => {
      state.player1.hp = 18;
      const s = await play(engine, state, card([{ type: 'HEAL', value: 5 }]));
      expect(s.player1.hp).toBe(20);
    });
  });

  describe('movement', () => {
    it('moving toward the opponent cannot pass space 11', async () => {
      const s = await play(engine, state, card([{ type: 'MOVE', value: 2 }]));
      expect(s.player1.position).toBe(11);
    });

    it('moving toward the opponent from further back gains ground', async () => {
      state.player1.position = 7;
      const s = await play(engine, state, card([{ type: 'MOVE', value: 2 }]));
      expect(s.player1.position).toBe(9);
    });

    it('SHOVE pushes the opponent toward their edge', async () => {
      const s = await play(engine, state, card([{ type: 'SHOVE', value: 3 }]));
      expect(s.player2.position).toBe(8);
    });

    it('shoving the opponent to space 0 ends the game', async () => {
      state.player2.position = 2;
      const s = await play(engine, state, card([{ type: 'SHOVE', value: 5 }]));
      expect(s.player2.position).toBe(0);
      expect(s.phase).toBe('GAME_OVER');
    });

    it('an IMMOVABLE opponent cannot be shoved', async () => {
      state.activeEffects.push({
        name: 'IMMOVABLE', duration: 1, params: {}, target: 'player2', source: 'test', appliedTurn: 1,
      });
      const s = await play(engine, state, card([{ type: 'SHOVE', value: 3 }]));
      expect(s.player2.position).toBe(11);
    });
  });

  describe('cards and hand', () => {
    it('DRAW stops at the 5-card hand limit', async () => {
      state.player1.deck = [card([])];
      state.player1.hand = [card([]), card([]), card([])];
      // Played card leaves the hand first, so 3 cards remain, then draw up to 5.
      const s = await play(engine, state, card([{ type: 'DRAW', value: 4 }]));
      expect(s.player1.hand).toHaveLength(5);
    });

    it('playing a card moves it to the discard pile', async () => {
      const c = card([]);
      const s = await play(engine, state, c);
      expect(s.player1.hand.find(h => h.id === c.id)).toBeUndefined();
      expect(s.player1.discard.map(d => d.id)).toContain(c.id);
    });
  });

  describe('turns and actions', () => {
    it('allows only one card per turn by default', async () => {
      const s = await play(engine, state, card([]));
      const second = card([]);
      s.player1.hand.push(second);
      await expect(engine.playCard(s, second.id)).rejects.toThrow(/No actions remaining/);
    });

    it('EXTRA_PLAY lets the player play another card', async () => {
      const s = await play(engine, state, card([{ type: 'EXTRA_PLAY' }]));
      const s2 = await play(engine, s, card([{ type: 'DEAL_DAMAGE', value: 1 }]));
      expect(s2.player2.hp).toBe(19);
    });

    it('ending the turn passes play to the other player and resets actions', async () => {
      const s = await play(engine, state, card([]));
      const next = engine.endTurn(s);
      expect(next.currentTurn).toBe('player2');
      expect(next.turnNumber).toBe(2);
      expect(next.actions_used).toBe(0);
    });

    it('statuses wear off after their duration', () => {
      state.activeEffects.push({
        name: 'IMMOVABLE', duration: 1, params: {}, target: 'player2', source: 'test', appliedTurn: 1,
      });
      const next = engine.endTurn(state);
      expect(next.activeEffects).toHaveLength(0);
    });

    it('after the turn passes, player 1 cannot play their cards', async () => {
      const next = engine.endTurn(state);
      const c = card([]);
      next.player1.hand.push(c);
      await expect(engine.playCard(next, c.id)).rejects.toThrow(/Card not in hand/);
    });
  });
});
