// Tasks O1-A2 and O1-A4: merchant sites, their seeded stock, and the four shop actions.
import { applyAction, createRun, generateDungeon, legalActions } from '@daily-delve/shared';
import type { Action, MapNode, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { startCombat } from '../src/engine/combat.ts';
import { REROLL_COSTS } from '../src/engine/content/economy.ts';
import { MERCHANTS_MAX, MERCHANTS_MIN } from '../src/engine/content/layout.ts';
import { DEFS } from '../src/engine/defs.ts';
import { pathStep, playRun } from '../scripts/bot.ts';
import { deepFreeze } from './support.ts';

const SEED = 'shop-seed';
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

function merchantOf(state: RunState): MapNode {
  const node = state.dungeon.nodes.find((n) => n.type === 'merchant');
  if (!node) throw new Error('no merchant');
  return node;
}

/** The run on SEED with `gold`, standing next to its first merchant, then stepping onto it. */
function atMerchant(gold = 0, charms: string[] = [], seed = SEED): RunState {
  const state = createRun(seed);
  const merchant = merchantOf(state);
  for (const [dir, dx, dy] of STEPS) {
    const x = merchant.x - dx;
    const y = merchant.y - dy;
    const floor = state.dungeon.tiles[y]?.[x] === '.';
    if (!floor || state.dungeon.nodes.some((n) => n.x === x && n.y === y)) continue;
    return apply({ ...state, pos: { x, y }, gold, charms }, { type: 'move', dir });
  }
  throw new Error('the merchant has no free neighbour');
}

describe('merchant sites (O1-A2)', () => {
  it(`puts ${MERCHANTS_MIN} to ${MERCHANTS_MAX} merchants on every map, with no fight`, () => {
    for (let i = 0; i < 100; i++) {
      const dungeon = generateDungeon(`merchants-${i}`);
      const merchants = dungeon.nodes.filter((n) => n.type === 'merchant');
      expect(merchants.length).toBeGreaterThanOrEqual(MERCHANTS_MIN);
      expect(merchants.length).toBeLessThanOrEqual(MERCHANTS_MAX);
      for (const m of merchants) {
        expect(dungeon.encounters[m.id]).toBeUndefined();
        expect(dungeon.rewards[m.id]).toBeUndefined();
      }
    }
  });

  it('always has a merchant reachable from the start without opening a gate', () => {
    for (let i = 0; i < 100; i++) {
      const run = createRun(`reachable-${i}`);
      expect(
        pathStep(run, (n) => n.type === 'merchant'),
        run.seed,
      ).not.toBeNull();
    }
  });

  it('lets the bot visit a merchant first when asked', () => {
    const run = playRun(SEED, 'greedy', 'bot', { visitFirst: 'merchant' });
    expect(run.actions).toContainEqual({ type: 'leaveShop' });
  });

  it('opens the shop when the player steps onto an uncleared merchant', () => {
    const state = atMerchant();
    expect(state.phase).toBe('shop');
    expect(state.shop?.nodeId).toBe(merchantOf(state).id);
    expect(state.shop?.cards).toHaveLength(3);
    expect(state.shop?.charms).toHaveLength(2);
    expect(state.shop?.rerolls).toBe(0);
  });
});

describe('seeded stock (O1-A2)', () => {
  it('gives the same opening stock for one seed', () => {
    expect(atMerchant().shop).toEqual(atMerchant().shop);
  });

  it('gives the same nth reroll for one seed, whatever the player owns', () => {
    const reroll = (state: RunState) => apply(state, { type: 'rerollShop' });
    const a1 = reroll(atMerchant(50));
    const b1 = reroll(atMerchant(50, ['iron-locket', 'glass-charm']));
    expect(b1.shop!.cards).toEqual(a1.shop!.cards);
    expect(b1.shop!.charms).toEqual(a1.shop!.charms);
    const a2 = reroll(a1);
    expect(a2.shop!.rerolls).toBe(2);
    expect(reroll(b1).shop!.cards).toEqual(a2.shop!.cards);
    expect(a2.shop!.cards).not.toEqual(atMerchant().shop!.cards);
  });

  it('changes no combat or reward outcome', () => {
    let rerolled = atMerchant(50);
    for (let i = 0; i < REROLL_COSTS.length; i++)
      rerolled = apply(rerolled, { type: 'rerollShop' });
    rerolled = apply(rerolled, { type: 'leaveShop' });
    const plain = apply(atMerchant(50), { type: 'leaveShop' });

    // Only the gold differs; the dungeon's encounters and rewards are untouched.
    expect({ ...rerolled, gold: 0 }).toEqual({ ...plain, gold: 0 });
    // And every fight starts the same afterwards.
    for (const node of plain.dungeon.nodes.filter((n) => n.type === 'fight')) {
      const a = structuredClone(rerolled);
      const b = structuredClone(plain);
      startCombat(a, node.id, DEFS);
      startCombat(b, node.id, DEFS);
      expect(a.combat).toEqual(b.combat);
    }
  });
});

describe('shop actions (O1-A4)', () => {
  it('buyCard pays the price and adds the card to the deck', () => {
    const state = atMerchant(100);
    const item = state.shop!.cards[1]!;
    const next = apply(state, { type: 'buyCard', index: 1 });
    expect(next.gold).toBe(100 - item.price);
    expect(next.deck).toEqual([...state.deck, item.id]);
    expect(next.shop!.cards[1]!.sold).toBe(true);
    expect(refusal(next, { type: 'buyCard', index: 1 })).toMatch(/already sold/);
  });

  it('buyCharm pays the price and takes the charm', () => {
    const state = atMerchant(100);
    const item = state.shop!.charms[0]!;
    const next = apply(state, { type: 'buyCharm', index: 0 });
    expect(next.gold).toBe(100 - item.price);
    expect(next.charms).toEqual([item.id]);
    expect(next.shop!.charms[0]!.sold).toBe(true);
  });

  it('rerollShop costs 2, then 3, then 4, then is refused', () => {
    let state = atMerchant(100);
    for (const cost of [2, 3, 4]) {
      const next = apply(state, { type: 'rerollShop' });
      expect(state.gold - next.gold).toBe(cost);
      state = next;
    }
    expect(refusal(state, { type: 'rerollShop' })).toMatch(/no rerolls left/);
    expect(legalActions(state)).not.toContainEqual({ type: 'rerollShop' });
  });

  it('leaveShop clears the merchant and returns to the map', () => {
    const state = atMerchant();
    const next = apply(state, { type: 'leaveShop' });
    expect(next.phase).toBe('map');
    expect(next.shop).toBeNull();
    expect(next.cleared).toEqual([merchantOf(state).id]);
    expect(next.nodesCleared).toBe(1);
  });

  it('refuses buying without enough gold', () => {
    const state = atMerchant(0);
    expect(refusal(state, { type: 'buyCard', index: 0 })).toMatch(/gold/);
    expect(refusal(state, { type: 'buyCharm', index: 0 })).toMatch(/gold/);
    expect(refusal(state, { type: 'rerollShop' })).toMatch(/gold/);
    expect(legalActions(state)).toEqual([{ type: 'leaveShop' }]);
  });

  it('refuses a charm when the slots are full, or one already held', () => {
    const full = atMerchant(100, ['quick-fuse', 'heavy-heart', 'magpie-ring']);
    const fullIndex = full.shop!.charms.findIndex((c) => !full.charms.includes(c.id));
    expect(refusal(full, { type: 'buyCharm', index: fullIndex })).toMatch(/slots are full/);
    expect(legalActions(full).some((a) => a.type === 'buyCharm')).toBe(false);

    const opening = atMerchant(100).shop!.charms[0]!.id;
    expect(refusal(atMerchant(100, [opening]), { type: 'buyCharm', index: 0 })).toMatch(
      /already held/,
    );
  });

  it('refuses an index that is not in stock', () => {
    const state = atMerchant(100);
    expect(refusal(state, { type: 'buyCard', index: 3 })).toMatch(/nothing in stock/);
    expect(refusal(state, { type: 'buyCharm', index: -1 })).toMatch(/nothing in stock/);
  });

  it('refuses shop actions outside a shop, and other actions inside one', () => {
    const map = createRun(SEED);
    for (const action of [
      { type: 'buyCard', index: 0 },
      { type: 'buyCharm', index: 0 },
      { type: 'rerollShop' },
      { type: 'leaveShop' },
    ] as Action[]) {
      expect(refusal(map, action)).toMatch(/not allowed in the map phase/);
    }
    expect(refusal(atMerchant(), { type: 'move', dir: 'N' })).toMatch(/shop phase/);
  });

  it('lists exactly the actions it accepts', () => {
    const state = atMerchant(30);
    const legal = legalActions(state);
    expect(legal.at(-1)).toEqual({ type: 'leaveShop' });
    for (const action of legal) expect(applyAction(state, action).ok).toBe(true);
  });
});
