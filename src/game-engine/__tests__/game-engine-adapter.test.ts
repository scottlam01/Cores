import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameEngineAdapter } from '../game-engine-adapter';
import type { Card, CardEffect, GameState } from '../../types/database';
import { safeLogHtml, canStillPlayThisTurn } from '../../utils/game-helpers';

// Cards in the database format (cards + card_effects rows).
function effect(card_id: number, order: number, type: string, target: string, value: number | null, extra?: object): CardEffect {
  return {
    id: card_id * 10 + order, card_id, execution_order: order,
    type: type as CardEffect['type'], target: target as CardEffect['target'],
    effect_value: value ?? undefined,
    additional_data: extra ? JSON.stringify(extra) : undefined,
  };
}
const STONE_FIST: Card = { id: 31, name: 'Stone Fist', element: 'EARTH', description: 'DEAL 2 DAMAGE to Opponent.',
  effects: [effect(31, 1, 'DEAL', 'OPPONENT', 2)] };
const DRENCH: Card = { id: 22, name: 'Drench', element: 'WATER', description: 'APPLY Dampened to Opponent for 1 turn.',
  effects: [effect(22, 1, 'APPLY', 'OPPONENT', 1, { status: 'DAMPENED', duration: 2 })] };
const SCORCHING_AURA: Card = { id: 4, name: 'Scorching Aura', element: 'FIRE',
  description: 'SIGNATURE: Your next card this turn gains: "DEAL 2 DAMAGE to Opponent."',
  effects: [effect(4, 1, 'SIGNATURE', 'SELF', null, { description: 'Your next card this turn gains: "DEAL 2 DAMAGE to Opponent."' })] };

const P1 = { id: 'p1', username: 'Alice' };
const P2 = { id: 'p2', username: 'Bob' };

describe('GameEngineAdapter: state carried between moves', () => {
  let adapter: GameEngineAdapter;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    adapter = new GameEngineAdapter();
  });

  async function start(deck1: Card[], deck2: Card[]): Promise<GameState> {
    return adapter.initializeMatch(P1, P2, deck1, deck2);
  }
  async function play(state: GameState, playerId: string, cardId: number): Promise<GameState> {
    const r = await adapter.processAction(state, { type: 'PLAY_CARD', matchId: 'm', playerId, data: { cardId } });
    expect(r.success).toBe(true);
    return r.gameState;
  }
  async function endTurn(state: GameState, playerId: string): Promise<GameState> {
    const r = await adapter.processAction(state, { type: 'END_TURN', matchId: 'm', playerId });
    expect(r.success).toBe(true);
    return r.gameState;
  }

  it('a status applied on one turn still works on the next turn', async () => {
    let s = await start([DRENCH], [STONE_FIST]);
    s = await play(s, 'p1', DRENCH.id);       // Bob is Dampened
    s = await endTurn(s, 'p1');
    s = await play(s, 'p2', STONE_FIST.id);   // Bob's 2 damage is halved
    expect(s.player1.hp).toBe(19);
  });

  it('Dampened weakens the attacker, not the target', async () => {
    const longDrench: Card = { ...DRENCH, id: 23, effects: [effect(23, 1, 'APPLY', 'OPPONENT', 1, { status: 'DAMPENED', duration: 3 })] };
    let s = await start([longDrench, STONE_FIST], [STONE_FIST]);
    s.player1.hand = [longDrench, STONE_FIST];
    s = await play(s, 'p1', longDrench.id);   // Bob is Dampened for 3 turn-ends
    s = await endTurn(s, 'p1');
    s = await endTurn(s, 'p2');
    s = await play(s, 'p1', STONE_FIST.id);   // Bob is still Dampened, Alice isn't
    expect(JSON.stringify(s.engine?.activeEffects)).toContain('DAMPENED');
    expect(s.player2.hp).toBe(18);
  });

  it('armor cards still give armor after being saved in a match', async () => {
    const stoneSkin: Card = { id: 99, name: 'Stone Skin', element: 'EARTH', description: 'GAIN 2 Armor.',
      effects: [effect(99, 1, 'GAIN', 'SELF', 2)] };
    let s = await start([stoneSkin, STONE_FIST], [STONE_FIST]);
    s.player1.hand = [STONE_FIST, stoneSkin];
    s = await play(s, 'p1', STONE_FIST.id);
    s = await endTurn(s, 'p1');
    s = await endTurn(s, 'p2');
    s = await play(s, 'p1', stoneSkin.id);    // this card went through two saves
    expect(s.player1.armor).toBe(2);
    expect(s.player2.hp).toBe(18);
  });

  it('a SIGNATURE card allows one more play, and that card gets the bonus', async () => {
    let s = await start([SCORCHING_AURA, STONE_FIST], [STONE_FIST]);
    s.player1.hand = [SCORCHING_AURA, STONE_FIST];
    s = await play(s, 'p1', SCORCHING_AURA.id);
    expect(canStillPlayThisTurn(s, 'player1')).toBe(true);
    s = await play(s, 'p1', STONE_FIST.id);   // 2 + 2 bonus
    expect(s.player2.hp).toBe(16);
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
  });

  it('without a SIGNATURE only one card can be played per turn', async () => {
    let s = await start([STONE_FIST], [STONE_FIST]);
    s = await play(s, 'p1', STONE_FIST.id);
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
    const again = await adapter.processAction(s, { type: 'PLAY_CARD', matchId: 'm', playerId: 'p1', data: { cardId: STONE_FIST.id } });
    expect(again.success).toBe(false);
  });

  it('an unused next-card bonus expires at the end of the turn', async () => {
    let s = await start([SCORCHING_AURA], [STONE_FIST]);
    s = await play(s, 'p1', SCORCHING_AURA.id);
    s = await endTurn(s, 'p1');
    s = await endTurn(s, 'p2');
    s.player1.hand = [STONE_FIST];
    s = await play(s, 'p1', STONE_FIST.id);
    expect(s.player2.hp).toBe(18);
  });
});

describe('safeLogHtml', () => {
  it('keeps the log formatting tags', () => {
    expect(safeLogHtml('Alice played <b>Stone Fist</b>:<br/><i>DEAL 2</i>')).toBe('Alice played <b>Stone Fist</b>:<br/><i>DEAL 2</i>');
  });
  it('escapes HTML a player puts in their username', () => {
    const out = safeLogHtml('<img/src=x/onerror=alert(1)> takes 2 damage');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
