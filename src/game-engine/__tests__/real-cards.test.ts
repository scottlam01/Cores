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

  it('has 60 cards, 15 per element, each with at least one effect', () => {
    expect(CARDS).toHaveLength(60);
    for (const el of ['FIRE', 'WATER', 'EARTH', 'AIR']) {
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
});
