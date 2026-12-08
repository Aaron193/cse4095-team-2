// The merchant (tasks O1-A2 and O1-A4). Moving onto an uncleared merchant site opens its shop.
// The opening stock and every reroll come, in that order, from the site's own stream
// `shop:<nodeId>` (R2 rule 4), whose state lives in the shop. So the nth reroll at a merchant
// shows the same stock to every player, and no shop choice ever changes a fight, a reward, or
// another merchant. Charms already held still appear in the stock (they just cannot be
// bought), so what a player owns never changes what the stream draws.
//
// Like the other rule files, these change the working copy of the run state.
import { addCharm, charmRefusal } from './charms.ts';
import { CARDS } from './content/cards.ts';
import { CHARMS } from './content/charms.ts';
import {
  CARD_PRICE_COMMON,
  CARD_PRICE_RARE,
  REROLL_COSTS,
  SHOP_CARDS,
  SHOP_CHARMS,
} from './content/economy.ts';
import { shopCardPrice, shopRerollCost } from './economy.ts';
import { createRng, shuffle } from './rng.ts';
import type { Action, EngineError, RunState, ShopItem, ShopState } from './types.ts';

function illegal(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

function isIndex(value: unknown, length: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;
}

/** The stream a merchant's stock comes from. */
export function shopStream(nodeId: string): string {
  return `shop:${nodeId}`;
}

/** Draws a fresh stock from the shop's stream, priced for this run. */
function stockUp(state: RunState, shop: ShopState): void {
  const cards = shuffle(shop.rng, Object.keys(CARDS)).slice(0, SHOP_CARDS);
  const charms = shuffle(shop.rng, Object.keys(CHARMS)).slice(0, SHOP_CHARMS);
  shop.cards = cards.map(
    (id): ShopItem => ({
      id,
      price: shopCardPrice(state, CARDS[id]?.rarity === 'rare' ? CARD_PRICE_RARE : CARD_PRICE_COMMON),
      sold: false,
    }),
  );
  shop.charms = charms.map((id): ShopItem => ({ id, price: CHARMS[id]?.price ?? 0, sold: false }));
}

/** Opens the merchant at `nodeId`: phase `shop` with its opening stock. */
export function openShop(state: RunState, nodeId: string): void {
  const shop: ShopState = {
    nodeId,
    cards: [],
    charms: [],
    rerolls: 0,
    rng: createRng(state.seed, shopStream(nodeId)),
  };
  stockUp(state, shop);
  state.shop = shop;
  state.phase = 'shop';
}

/** The open shop. Rule code only calls this in phase `shop`. */
export function activeShop(state: RunState): ShopState {
  if (!state.shop) throw new Error('No merchant is open');
  return state.shop;
}

/** What the next reroll here costs, or null when no reroll is left (REROLL_COSTS). */
export function nextRerollCost(state: RunState): number | null {
  const base = REROLL_COSTS[activeShop(state).rerolls];
  return base === undefined ? null : shopRerollCost(state, base);
}

/** The item at `index`, or why it cannot be bought. */
function buyable(state: RunState, items: ShopItem[], index: unknown): ShopItem | EngineError {
  if (!isIndex(index, items.length)) return illegal(`There is nothing in stock at ${String(index)}`);
  const item = items[index] as ShopItem;
  if (item.sold) return illegal('That item is already sold');
  if (item.price > state.gold) {
    return illegal(`That costs ${item.price} gold and only ${state.gold} is left`);
  }
  return item;
}

/** Buys the card at `index`: pays its price and adds it to the deck. */
export function buyCard(state: RunState, index: unknown): EngineError | null {
  const item = buyable(state, activeShop(state).cards, index);
  if ('code' in item) return item;
  state.gold -= item.price;
  item.sold = true;
  state.deck.push(item.id);
  return null;
}

/** Buys the charm at `index`: refused when the slots are full or the charm is already held. */
export function buyCharm(state: RunState, index: unknown): EngineError | null {
  const item = buyable(state, activeShop(state).charms, index);
  if ('code' in item) return item;
  const refusal = charmRefusal(state, item.id);
  if (refusal) return refusal;
  state.gold -= item.price;
  item.sold = true;
  return addCharm(state, item.id);
}

/** Pays for a reroll and replaces the whole stock with the next draw from the stream. */
export function rerollShop(state: RunState): EngineError | null {
  const shop = activeShop(state);
  const cost = nextRerollCost(state);
  if (cost === null) return illegal('This merchant has no rerolls left');
  if (cost > state.gold) return illegal(`A reroll costs ${cost} gold and only ${state.gold} is left`);
  state.gold -= cost;
  shop.rerolls += 1;
  stockUp(state, shop);
  return null;
}

/** Leaves the merchant: its site is cleared and the run returns to the map. */
export function leaveShop(state: RunState): EngineError | null {
  const shop = activeShop(state);
  state.cleared.push(shop.nodeId);
  state.nodesCleared += 1;
  state.shop = null;
  state.phase = 'map';
  return null;
}

/** Each card, then each charm, that can be bought; the reroll if affordable; then leaving. */
export function shopActions(state: RunState): Action[] {
  const shop = activeShop(state);
  const actions: Action[] = [];
  shop.cards.forEach((_, index) => {
    if (!('code' in buyable(state, shop.cards, index))) actions.push({ type: 'buyCard', index });
  });
  shop.charms.forEach((item, index) => {
    if ('code' in buyable(state, shop.charms, index) || charmRefusal(state, item.id)) return;
    actions.push({ type: 'buyCharm', index });
  });
  const cost = nextRerollCost(state);
  if (cost !== null && cost <= state.gold) actions.push({ type: 'rerollShop' });
  actions.push({ type: 'leaveShop' });
  return actions;
}
