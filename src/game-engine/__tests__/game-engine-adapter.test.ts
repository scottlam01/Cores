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

describe('GameEngineAdapter: mulligan', () => {
  let adapter: GameEngineAdapter;
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    adapter = new GameEngineAdapter();
  });
  const mull = (s: GameState, playerId: string, data: object) =>
    adapter.processAction(s, { type: 'MULLIGAN', matchId: 'm', playerId, data });

  it('swaps one card for a new draw, once per game', async () => {
    const s = await adapter.initializeMatch(P1, P2, [STONE_FIST, DRENCH], [STONE_FIST]);
    s.player1.hand = [DRENCH, STONE_FIST];
    expect(s.player1.canMulligan).toBe(true);
    const r = await mull(s, 'p1', { cardId: DRENCH.id });
    expect(r.success).toBe(true);
    expect(r.gameState.player1.hand).toHaveLength(2);
    expect(r.gameState.player1.discard.map(c => c.id)).toContain(DRENCH.id);
    expect(r.gameState.player1.canMulligan).toBe(false);
    const again = await mull(r.gameState, 'p1', { cardId: STONE_FIST.id });
    expect(again.success).toBe(false);
    expect(again.logs[0]).toMatch(/already used/);
  });

  it('skipping uses up the mulligan without changing the hand', async () => {
    const s = await adapter.initializeMatch(P1, P2, [STONE_FIST], [STONE_FIST]);
    const before = s.player1.hand.length;
    const r = await mull(s, 'p1', { skip: true });
    expect(r.success).toBe(true);
    expect(r.gameState.player1.hand).toHaveLength(before);
    expect(r.gameState.player1.canMulligan).toBe(false);
  });

  it('is refused on the opponent\'s turn and after playing a card', async () => {
    const s = await adapter.initializeMatch(P1, P2, [STONE_FIST], [STONE_FIST]);
    expect((await mull(s, 'p2', { skip: true })).success).toBe(false);
    const played = await adapter.processAction(s, { type: 'PLAY_CARD', matchId: 'm', playerId: 'p1', data: { cardId: STONE_FIST.id } });
    expect((await mull(played.gameState, 'p1', { skip: true })).success).toBe(false);
  });

  it('the opponent keeps their own mulligan for their first turn', async () => {
    let s = await adapter.initializeMatch(P1, P2, [STONE_FIST], [STONE_FIST]);
    s = (await mull(s, 'p1', { skip: true })).gameState;
    s = (await adapter.processAction(s, { type: 'END_TURN', matchId: 'm', playerId: 'p1' })).gameState;
    expect(s.player2.canMulligan).toBe(true);
    expect((await mull(s, 'p2', { cardId: STONE_FIST.id })).success).toBe(true);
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
