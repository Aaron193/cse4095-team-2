// Task O6-A1: field cards. Fire burns brambles, Frost freezes water, Poison acid dissolves bars;
// each card id has its charges for the run, and a use that would do nothing is refused.
import { applyAction, CARDS, createRun, fieldCharges, legalActions } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { GATE_TILE } from '../src/engine/tiles.ts';
import { deepFreeze } from './support.ts';

const STEPS: [Extract<Action, { type: 'move' }>['dir'], number, number][] = [
  ['N', 0, -1],
  ['E', 1, 0],
  ['S', 0, 1],
  ['W', -1, 0],
];

function apply(state: RunState, action: Action): RunState {
  const result = applyAction(deepFreeze(state), action);
  if (!result.ok) throw new Error(`refused ${JSON.stringify(action)}: ${result.error.message}`);
  return result.state;
}

function refusal(state: RunState, action: Action): string {
  const result = applyAction(deepFreeze(state), action);
  if (result.ok) throw new Error(`expected ${JSON.stringify(action)} to be refused`);
  expect(result.error.code).toBe('ILLEGAL_ACTION');
  return result.error.message;
}

/**
 * A run on the first seed with a gate of `tile`, standing on the floor next to it with `deck`,
 * and the direction of the gate.
 */
type Dir = Extract<Action, { type: 'move' }>['dir'];

function besideGate(tile: string, deck: string[]): { state: RunState; dir: Dir; gate: number } {
  for (let i = 0; i < 50; i++) {
    const run = createRun(`field-${i}`);
    const { tiles, width, nodes } = run.dungeon;
    for (let y = 0; y < tiles.length; y++) {
      for (let x = 0; x < width; x++) {
        if (tiles[y]![x] !== tile) continue;
        for (const [dir, dx, dy] of STEPS) {
          const fx = x - dx;
          const fy = y - dy;
          if (tiles[fy]?.[fx] !== '.' || nodes.some((n) => n.x === fx && n.y === fy)) continue;
          return { state: { ...run, pos: { x: fx, y: fy }, deck }, dir, gate: y * width + x };
        }
      }
    }
  }
  throw new Error(`no seed has a free tile beside a "${tile}" gate`);
}

describe('field card data', () => {
  it('gives one Fire, one Frost, and one Poison card a field effect', () => {
    const field = Object.values(CARDS).filter((card) => card.field);
    expect(field.map((card) => [card.id, card.field!.effect, card.tags[0]]).sort()).toEqual([
      ['cinder', 'burn', 'Fire'],
      ['mire', 'acid', 'Poison'],
      ['tam', 'freeze', 'Frost'],
    ]);
    for (const card of field) expect(card.field!.charges).toBe(2);
  });
});

describe('each effect opens its gate', () => {
  it.each([
    ['cinder', GATE_TILE.Fire, 'burns brambles'],
    ['tam', GATE_TILE.Frost, 'freezes water'],
    ['mire', GATE_TILE.Poison, 'dissolves bars'],
  ])('%s %s', (cardId, tile) => {
    const { state, dir, gate } = besideGate(tile, ['kip', cardId]);
    // The deck holds too few cards of the tag for the R3 count rule.
    expect(refusal(state, { type: 'move', dir })).toMatch(/This gate opens for/);
    const used = apply(state, { type: 'useCard', deckIndex: 1, dir });
    expect(used.openedGates).toEqual([...state.openedGates, gate]);
    expect(used.pos).toEqual(state.pos); // the player does not move
    expect(used.field.uses).toEqual({ [cardId]: 1 });
    expect(fieldCharges(used, CARDS[cardId]!)).toBe(1);
    // The gate stays open: the player walks through.
    const walked = apply(used, { type: 'move', dir });
    expect(walked.pos).not.toEqual(state.pos);
  });
});

describe('refusals', () => {
  it('refuses a card with no charges left, shared by its copies', () => {
    const first = besideGate(GATE_TILE.Fire, ['cinder', 'cinder']);
    let state = { ...first.state, field: { ...first.state.field, uses: { cinder: 2 } } };
    expect(fieldCharges(state, CARDS.cinder!)).toBe(0);
    expect(refusal(state, { type: 'useCard', deckIndex: 0, dir: first.dir })).toMatch(
      /no charges left/,
    );
    expect(refusal(state, { type: 'useCard', deckIndex: 1, dir: first.dir })).toMatch(
      /no charges left/,
    );
    state = { ...first.state, field: { ...first.state.field, uses: { cinder: 1 } } };
    expect(apply(state, { type: 'useCard', deckIndex: 1, dir: first.dir }).field.uses).toEqual({
      cinder: 2,
    });
  });

  it('refuses a use that would do nothing, and spends no charge', () => {
    const { state, dir } = besideGate(GATE_TILE.Frost, ['cinder', 'tam']);
    // Fire on water, an open gate, a wall or floor: nothing changes.
    expect(refusal(state, { type: 'useCard', deckIndex: 0, dir })).toMatch(/would do nothing/);
    const opened = apply(state, { type: 'useCard', deckIndex: 1, dir });
    expect(refusal(opened, { type: 'useCard', deckIndex: 1, dir })).toMatch(/would do nothing/);
    const others = STEPS.map(([d]) => d).filter((d) => d !== dir);
    for (const other of others) {
      expect(refusal(state, { type: 'useCard', deckIndex: 1, dir: other })).toMatch(
        /would do nothing/,
      );
    }
  });

  it('refuses a card with no field effect, a bad index, and a bad direction', () => {
    const { state, dir } = besideGate(GATE_TILE.Fire, ['kip', 'cinder']);
    expect(refusal(state, { type: 'useCard', deckIndex: 0, dir })).toMatch(/cannot be used/);
    expect(refusal(state, { type: 'useCard', deckIndex: 9, dir })).toMatch(/no card at/);
    expect(
      refusal(state, { type: 'useCard', deckIndex: 1, dir: 'NE' } as unknown as Action),
    ).toMatch(/Unknown direction/);
  });

  it('refuses a use outside the map', () => {
    const { state, dir } = besideGate(GATE_TILE.Fire, ['cinder']);
    expect(refusal({ ...state, phase: 'shrine' }, { type: 'useCard', deckIndex: 0, dir })).toMatch(
      /not allowed in the shrine phase/,
    );
  });
});

describe('legalActions', () => {
  it('lists exactly the uses that would work, after the moves', () => {
    const { state, dir } = besideGate(GATE_TILE.Poison, ['mire', 'kip', 'mire']);
    const uses = legalActions(state).filter((a) => a.type === 'useCard');
    expect(uses).toEqual([
      { type: 'useCard', deckIndex: 0, dir },
      { type: 'useCard', deckIndex: 2, dir },
    ]);
    for (const action of legalActions(state)) expect(applyAction(state, action).ok).toBe(true);
    const spent = { ...state, field: { ...state.field, uses: { mire: 2 } } };
    expect(legalActions(spent).some((a) => a.type === 'useCard')).toBe(false);
  });
});
