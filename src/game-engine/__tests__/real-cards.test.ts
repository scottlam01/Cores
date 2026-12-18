// Tests against the real card list in supabase/cores-setup.sql, so the
// card data the database loads is checked, not hand-made test cards.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GameEngineAdapter } from '../game-engine-adapter';
import type { Card, CardEffect, GameState } from '../../types/database';
import { canStillPlayThisTurn } from '../../utils/game-helpers';

type Value = string | number | null;

// Parse the rows of one "INSERT INTO <table> (...) VALUES ...;" statement.
function parseInsert(sql: string, table: string): Value[][] {
  const start = sql.indexOf(`INSERT INTO public.${table} `);
  if (start < 0) throw new Error(`no insert for ${table}`);
  const body = sql.slice(sql.indexOf('VALUES', start) + 'VALUES'.length);
  const rows: Value[][] = [];
  let row: Value[] | null = null;
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (row === null) {
      if (ch === '(') row = [];
      else if (ch === ';') break;
      i++;
      continue;
    }
    if (ch === "'") {
      let text = '';
      i++;
      while (i < body.length) {
        if (body[i] === "'" && body[i + 1] === "'") { text += "'"; i += 2; continue; }
        if (body[i] === "'") { i++; break; }
        text += body[i++];
      }
      row.push(text);
    } else if (ch === ')') {
      rows.push(row);
      row = null;
      i++;
    } else if (/[-0-9N]/.test(ch)) {
      const m = /^(NULL|-?\d+)/.exec(body.slice(i));
      if (!m) throw new Error(`bad token at ${body.slice(i, i + 20)}`);
      row.push(m[1] === 'NULL' ? null : Number(m[1]));
      i += m[1].length;
    } else {
      i++;
    }
  }
  return rows;
}

const sql = readFileSync(resolve(__dirname, '../../../supabase/cores-setup.sql'), 'utf8');
const effectRows = parseInsert(sql, 'card_effects');
const CARDS: Card[] = parseInsert(sql, 'cards').map(([id, name, element, description]) => ({
  id: id as number,
  name: name as string,
  element: element as Card['element'],
  description: description as string,
  effects: effectRows
    .filter(r => r[0] === id)
    .map(([card_id, order, type, target, value, condition, extra], k): CardEffect => ({
      id: (card_id as number) * 10 + k,
      card_id: card_id as number,
      execution_order: order as number,
      type: type as CardEffect['type'],
      target: (target ?? undefined) as CardEffect['target'],
      effect_value: (value ?? undefined) as number | undefined,
      condition: (condition ?? undefined) as string | undefined,
      additional_data: (extra ?? undefined) as string | undefined,
    })),
}));
const card = (name: string): Card => {
  const c = CARDS.find(x => x.name === name);
  if (!c) throw new Error(`no card ${name}`);
  return c;
};

describe('real card list (supabase/cores-setup.sql)', () => {
  let adapter: GameEngineAdapter;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    adapter = new GameEngineAdapter();
  });

  // Start a match, then give each player exactly the hand the test needs,
  // so nothing depends on random draws.
  async function setup(hand1: string[], hand2: string[]): Promise<GameState> {
    const s = await adapter.initializeMatch(
      { id: 'p1', username: 'Alice' }, { id: 'p2', username: 'Bob' },
      hand1.map(card), hand2.map(card));
    s.player1.hand = hand1.map(card);
    s.player2.hand = hand2.map(card);
    return s;
  }
  async function play(s: GameState, playerId: string, name: string): Promise<GameState> {
    const r = await adapter.processAction(s, { type: 'PLAY_CARD', matchId: 'm', playerId, data: { cardId: card(name).id } });
    expect(r.success, r.logs.join(' | ')).toBe(true);
    return r.gameState;
  }
  async function endTurn(s: GameState, playerId: string): Promise<GameState> {
    const r = await adapter.processAction(s, { type: 'END_TURN', matchId: 'm', playerId });
    expect(r.success).toBe(true);
    return r.gameState;
  }

  it('has 90 cards, 15 per element, each with at least one effect', () => {
    expect(CARDS).toHaveLength(90);
    for (const el of ['FIRE', 'WATER', 'EARTH', 'AIR', 'SHADOW', 'LIGHTNING']) {
      expect(CARDS.filter(c => c.element === el)).toHaveLength(15);
    }
    expect(CARDS.filter(c => !c.effects?.length)).toEqual([]);
  });

  it('every card can be played without an error', async () => {
    for (const c of CARDS) {
      const s = await setup([c.name], ['Meditate']);
      await play(s, 'p1', c.name);
    }
  });

  it('Scorching Aura keeps the turn open and adds 2 damage to the next card', async () => {
    let s = await setup(['Scorching Aura', 'Flame Burst'], ['Meditate']);
    s = await play(s, 'p1', 'Scorching Aura');
    expect(s.currentTurn).toBe('player1');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(true);
    s = await play(s, 'p1', 'Flame Burst');     // 3 to Bob, 1 to Alice, +2 bonus to Bob
    expect(s.player2.hp).toBe(15);
    expect(s.player1.hp).toBe(19);
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
  });

  it('a card without SIGNATURE ends your plays for the turn', async () => {
    const s = await play(await setup(['Flame Burst', 'Cauterize'], ['Meditate']), 'p1', 'Flame Burst');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
  });

  it('Drench halves the opponent\'s damage on their next turn', async () => {
    let s = await setup(['Drench'], ['Stone Fist']);
    s = await play(s, 'p1', 'Drench');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Stone Fist')];       // Bob's turn draw is random; fix his hand
    s = await play(s, 'p2', 'Stone Fist');      // 2 damage halved to 1
    expect(s.player1.hp).toBe(19);
  });

  it('without Drench the same attack does full damage', async () => {
    let s = await setup(['Meditate'], ['Stone Fist']);
    s = await play(s, 'p1', 'Meditate');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Stone Fist')];
    s = await play(s, 'p2', 'Stone Fist');
    expect(s.player1.hp).toBe(18);
  });

  it('Root Down stops Bob from shoving Alice on his next turn', async () => {
    let s = await setup(['Root Down'], ['Tremor']);
    s = await play(s, 'p1', 'Root Down');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Tremor')];
    s = await play(s, 'p2', 'Tremor');
    expect(s.player1.position).toBe(11);
  });

  it('Fortify armor absorbs damage on a later turn', async () => {
    let s = await setup(['Fortify'], ['Stone Fist']);
    s = await play(s, 'p1', 'Fortify');
    expect(s.player1.armor).toBe(2);
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Stone Fist')];
    s = await play(s, 'p2', 'Stone Fist');
    expect(s.player1.armor).toBe(0);
    expect(s.player1.hp).toBe(20);
  });
  // Shadow and Lightning (new in Dec 2026)
  it('Soul Rend costs 3 HP and deals 6', async () => {
    const s = await play(await setup(['Soul Rend'], ['Meditate']), 'p1', 'Soul Rend');
    expect(s.player1.hp).toBe(17);
    expect(s.player2.hp).toBe(14);
  });

  it('Soul Rend\'s HP cost ignores your own armor', async () => {
    const s0 = await setup(['Soul Rend'], ['Meditate']);
    s0.player1.armor = 5;
    const s = await play(s0, 'p1', 'Soul Rend');
    expect(s.player1.hp).toBe(17);
  });

  it('Reaper\'s Mark only hits hard when the opponent is at 8 HP or less', async () => {
    let s = await play(await setup(["Reaper's Mark"], ['Meditate']), 'p1', "Reaper's Mark");
    expect(s.player2.hp).toBe(19);
    const low = await setup(["Reaper's Mark"], ['Meditate']);
    low.player2.hp = 8;
    s = await play(low, 'p1', "Reaper's Mark");
    expect(s.player2.hp).toBe(3);
  });

  it('Dark Offering costs 2 HP and adds 3 damage to the next card', async () => {
    let s = await setup(['Dark Offering', 'Blood Pact'], ['Meditate']);
    s = await play(s, 'p1', 'Dark Offering');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(true);
    s = await play(s, 'p1', 'Blood Pact');      // 4 + 3 to Bob; Alice loses 2 + 2
    expect(s.player2.hp).toBe(13);
    expect(s.player1.hp).toBe(16);
  });

  it('Wither makes the next card heal 2', async () => {
    const s0 = await setup(['Wither', 'Blood Pact'], ['Meditate']);
    s0.player1.hp = 10;
    let s = await play(s0, 'p1', 'Wither');
    s = await play(s, 'p1', 'Blood Pact');      // lose 2, heal 2
    expect(s.player1.hp).toBe(10);
    expect(s.player2.hp).toBe(15);
  });

  it('Chain Lightning hits three times, so Dampened only halves the first hit', async () => {
    let s = await setup(['Drench'], ['Chain Lightning']);
    s = await play(s, 'p1', 'Drench');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Chain Lightning')];
    s = await play(s, 'p2', 'Chain Lightning'); // 0 + 1 + 1
    expect(s.player1.hp).toBe(18);
  });

  it('Counterstrike deals 4 after the opponent attacked, 1 otherwise', async () => {
    let s = await setup(['Flame Burst'], ['Counterstrike']);
    s = await play(s, 'p1', 'Flame Burst');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Counterstrike')];
    s = await play(s, 'p2', 'Counterstrike');
    expect(s.player1.hp).toBe(20 - 1 - 4);    // Flame Burst self-damage, then 4

    let q = await setup(['Meditate'], ['Counterstrike']);
    q = await play(q, 'p1', 'Meditate');
    q = await endTurn(q, 'p1');
    q.player2.hand = [card('Counterstrike')];
    q = await play(q, 'p2', 'Counterstrike');
    expect(q.player1.hp).toBe(19);
  });

  it('Lightning Rod hits back for 2 when its armor breaks', async () => {
    let s = await setup(['Lightning Rod'], ['Stone Fist']);
    s = await play(s, 'p1', 'Lightning Rod');
    expect(s.player1.armor).toBe(2);
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Stone Fist')];
    s = await play(s, 'p2', 'Stone Fist');
    expect(s.player1.armor).toBe(0);
    expect(s.player2.hp).toBe(18);
  });

  it('Paralyze stops the opponent moving on their next turn', async () => {
    let s = await setup(['Paralyze'], ['Furious Charge']);
    s = await play(s, 'p1', 'Paralyze');
    s = await endTurn(s, 'p1');
    const before = s.player2.position;
    s.player2.hand = [card('Furious Charge')];
    s = await play(s, 'p2', 'Furious Charge');
    expect(s.player2.position).toBe(before);
  });

  it('Rapid Fire lets you play another card this turn', async () => {
    let s = await setup(['Rapid Fire', 'Static Jab'], ['Meditate']);
    s = await play(s, 'p1', 'Rapid Fire');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(true);
    s.player1.hand = [card('Ball Lightning')];
    s = await play(s, 'p1', 'Ball Lightning');
    expect(s.player2.hp).toBeLessThanOrEqual(18);
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
  });
  it('Calm Waters gives another play, and that card applies Dampened', async () => {
    let s = await setup(['Calm Waters', 'Meditate'], ['Stone Fist']);
    s = await play(s, 'p1', 'Calm Waters');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(true);
    s = await play(s, 'p1', 'Meditate');
    expect(canStillPlayThisTurn(s, 'player1')).toBe(false);
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Stone Fist')];
    s = await play(s, 'p2', 'Stone Fist'); // 2 halved to 1
    expect(s.player1.hp).toBe(20 - 1);
  });
  it('Tidal Surge deals 2 plus 1 for each other card in hand', async () => {
    let s = await setup(['Tidal Surge'], ['Meditate']);
    s.player1.hand = [card('Tidal Surge'), card('Meditate'), card('Drench'), card('Undertow')];
    s = await play(s, 'p1', 'Tidal Surge');
    expect(s.player2.hp).toBe(20 - 2 - 3);
  });
  it('players side by side at the start count as adjacent', async () => {
    let s = await setup(['Cutting Wind'], ['Meditate']);          // both on 11
    s = await play(s, 'p1', 'Cutting Wind');
    expect(s.player2.hp).toBe(18);

    let far = await setup(['Cutting Wind'], ['Meditate']);
    far.player2.position = 10;                                    // one square gap
    far = await play(far, 'p1', 'Cutting Wind');
    expect(far.player2.hp).toBe(20);

    let both = await setup(['Cutting Wind'], ['Meditate']);
    both.player1.position = 10; both.player2.position = 10;       // 3 apart
    both = await play(both, 'p1', 'Cutting Wind');
    expect(both.player2.hp).toBe(20);
  });

  it('Long Arc counts distance across both tracks', async () => {
    let near = await setup(['Long Arc'], ['Meditate']);
    near.player2.position = 10;                                   // 2 apart
    near = await play(near, 'p1', 'Long Arc');
    expect(near.player2.hp).toBe(20);

    let far = await setup(['Long Arc'], ['Meditate']);
    far.player1.position = 8; far.player2.position = 8;           // 7 apart (old check said 0)
    far = await play(far, 'p1', 'Long Arc');
    expect(far.player2.hp).toBe(17);
  });

  it('Boulder Toss sees a barrier placed between the players', async () => {
    let s = await setup(['Rock Wall', 'Boulder Toss'], ['Meditate']);
    s = await play(s, 'p1', 'Rock Wall');
    s = await endTurn(s, 'p1');
    s = await endTurn(s, 'p2');
    s.player1.hand = [card('Boulder Toss')];
    s = await play(s, 'p1', 'Boulder Toss');
    expect(s.player2.hp).toBe(20 - 3 - 2);
  });

  it('a barrier stops a shove, breaks, and hurts the player who broke it', async () => {
    let s = await setup(['Rock Wall'], ['Tremor']);
    s = await play(s, 'p1', 'Rock Wall');
    expect(s.tokens).toHaveLength(1);
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Tremor')];
    s = await play(s, 'p2', 'Tremor');            // SHOVE 2
    expect(s.player1.position).toBe(11);
    expect(s.player2.hp).toBe(19);
    expect(s.tokens).toHaveLength(0);
  });

  it('Crumble destroys one barrier, the opponent\'s first', async () => {
    let s = await setup(['Rock Wall'], ['Storm Fence']);
    s = await play(s, 'p1', 'Rock Wall');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Storm Fence')];
    s = await play(s, 'p2', 'Storm Fence');       // 1 damage to Alice
    s = await endTurn(s, 'p2');
    expect(s.tokens).toHaveLength(2);
    s.player1.hand = [card('Crumble')];
    s = await play(s, 'p1', 'Crumble');
    expect(s.tokens).toHaveLength(1);
    expect(s.tokens[0].owner).toBe('p1');
    expect(s.player1.hp).toBe(20 - 1 - 1);        // Storm Fence, then breaking Bob's barrier
  });

  it('Eclipse destroys every barrier', async () => {
    let s = await setup(['Rock Wall'], ['Eclipse']);
    s = await play(s, 'p1', 'Rock Wall');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Eclipse')];
    s = await play(s, 'p2', 'Eclipse');           // 2 to Alice, 1 to Bob for the barrier
    expect(s.tokens).toHaveLength(0);
    expect(s.player1.hp).toBe(18);
    expect(s.player2.hp).toBe(19);
  });

  it('Reactive Current draws only after the opponent attacked', async () => {
    let s = await setup(['Flame Burst'], ['Reactive Current']);
    s = await play(s, 'p1', 'Flame Burst');
    s = await endTurn(s, 'p1');
    s.player2.hand = [card('Reactive Current')];
    s = await play(s, 'p2', 'Reactive Current');
    expect(s.player2.hand).toHaveLength(1);
  });
});
