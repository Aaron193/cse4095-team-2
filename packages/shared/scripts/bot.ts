// The bot (task P2-B6): plays whole runs with the real engine, for replay fixtures and balance
// numbers. Two policies:
// - `random` picks uniformly among the legal actions in a fight, a reward, or a shrine;
// - `greedy` plays the costliest card it can on the weakest enemy, takes a rare reward when one
//   is offered, heals at shrines when hurt, at a merchant buys a charm, else a rare card, and at a forge
//   makes the first fusion it can.
// On the map both walk the shortest gate-free path to the nearest uncleared site; `greedy`
// heads for the nearest shrine instead while below half HP. The boss can always be reached
// without a gate (R3), so every run ends well inside MAX_ACTIONS.
//
// The bot's own choices use its own stream, createRng(seed, 'bot'), which the engine never reads.
import {
  applyAction,
  CARDS,
  createRng,
  createRun,
  legalActions,
  nextInt,
  summarize,
} from '@daily-delve/shared';
import type { Action, MapNode, RngState, RunResult, RunState } from '@daily-delve/shared';

export type Policy = 'random' | 'greedy';
export const POLICIES: readonly Policy[] = ['random', 'greedy'];

export interface BotRun {
  actions: Action[];
  final: RunState;
  result: RunResult;
}

const STEPS = [
  ['N', 0, -1],
  ['E', 1, 0],
  ['S', 0, 1],
  ['W', -1, 0],
] as const;

/**
 * The first move of a shortest gate-free path to the nearest uncleared site that `wanted`
 * accepts, or null when none can be reached. Closed and opened gates alike count as walls, and
 * so do the hazards of task O6-A2 that block a step: vents, unfilled pits, and crates. Spike
 * traps are walked over.
 */
export function pathStep(state: RunState, wanted: (node: MapNode) => boolean): Action | null {
  const { width, height, tiles, nodes } = state.dungeon;
  const goals = new Set(
    nodes.filter((n) => !state.cleared.includes(n.id) && wanted(n)).map((n) => n.y * width + n.x),
  );
  if (goals.size === 0) return null;
  const first = new Map<number, Action>();
  const seen = new Set([state.pos.y * width + state.pos.x]);
  const queue: [number, number][] = [[state.pos.x, state.pos.y]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head]!;
    for (const [dir, dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const key = ny * width + nx;
      const tile = tiles[ny]![nx];
      const ground =
        tile === '.' || tile === '^' || (tile === 'P' && state.field.filled.includes(key));
      if (seen.has(key) || !ground || state.field.crates.includes(key)) continue;
      seen.add(key);
      const move: Action = first.get(y * width + x) ?? { type: 'move', dir };
      first.set(key, move);
      if (goals.has(key)) return move;
      queue.push([nx, ny]);
    }
  }
  return null;
}

function mapMove(state: RunState, policy: Policy, options: PlayOptions): Action {
  if (options.visitFirst) {
    const first = pathStep(state, (n) => n.type === options.visitFirst);
    if (first) return first;
  }
  if (policy === 'greedy' && state.hp * 2 < state.maxHp) {
    const toShrine = pathStep(state, (n) => n.type === 'shrine');
    if (toShrine) return toShrine;
  }
  const step = pathStep(state, () => true);
  if (!step) throw new Error(`${state.seed}: no gate-free path to any uncleared site`);
  return step;
}

/** The costliest playable card, aimed at the living enemy with the least HP; else end the turn. */
function greedyCombat(state: RunState, legal: Action[]): Action {
  const combat = state.combat!;
  let best: Action = { type: 'endTurn' };
  let bestScore = -1;
  for (const action of legal) {
    if (action.type !== 'playCard') continue;
    const cost = CARDS[combat.hand[action.handIndex]!]!.cost;
    const targetHp = action.target === undefined ? 0 : combat.enemies[action.target]!.hp;
    // Higher cost first, then the weaker target; ties keep the earlier action.
    const score = cost * 1000 + (999 - Math.min(targetHp, 999));
    if (score > bestScore) {
      best = action;
      bestScore = score;
    }
  }
  return best;
}

function greedyReward(state: RunState): Action {
  const offers = state.rewardOffers ?? [];
  const rare = offers.findIndex((id) => CARDS[id]?.rarity === 'rare');
  return { type: 'pickReward', choice: rare >= 0 ? rare : offers.length > 0 ? 0 : null };
}

function greedyShrine(state: RunState, legal: Action[]): Action {
  if (state.hp < state.maxHp) return { type: 'shrine', choice: 'heal' };
  // At full HP, remove the first card that costs 0 and does no damage, if the deck allows it.
  const removable = legal.filter(
    (a): a is Extract<Action, { choice: 'remove' }> => a.type === 'shrine' && a.choice === 'remove',
  );
  const weak = removable.find((a) => {
    const card = CARDS[state.deck[a.deckIndex]!]!;
    return card.type !== 'Attack' && card.cost === 0;
  });
  return weak ?? { type: 'shrine', choice: 'heal' };
}

/**
 * At a merchant (task O1-A4): the first charm it can buy, else the first rare card it can buy,
 * else leave. The greedy bot never rerolls.
 */
function greedyShop(state: RunState, legal: Action[]): Action {
  const charm = legal.find((a) => a.type === 'buyCharm');
  if (charm) return charm;
  const rare = legal.find(
    (a) => a.type === 'buyCard' && CARDS[state.shop!.cards[a.index]!.id]?.rarity === 'rare',
  );
  return rare ?? { type: 'leaveShop' };
}

export interface PlayOptions {
  /**
   * On the map, head for the nearest uncleared site of this type first whenever one can be
   * reached without a gate (task O1-D1: an end-to-end run that visits a merchant).
   */
  visitFirst?: MapNode['type'];
  /** The day's modifiers to play under (task O3-A1). */
  modifiers?: readonly string[];
}

/** The bot's next action in `state`. */
export function chooseAction(
  state: RunState,
  policy: Policy,
  rng: RngState,
  options: PlayOptions = {},
): Action {
  const legal = legalActions(state);
  if (legal.length === 0) throw new Error('The run has ended');
  if (state.phase === 'map') return mapMove(state, policy, options);
  if (policy === 'random') return legal[nextInt(rng, legal.length)]!;
  if (state.phase === 'combat') return greedyCombat(state, legal);
  if (state.phase === 'reward') return greedyReward(state);
  if (state.phase === 'shop') return greedyShop(state, legal);
  if (state.phase === 'forge')
    return legal.find((a) => a.type === 'fuse') ?? { type: 'leaveForge' };
  return greedyShrine(state, legal);
}

/**
 * Plays the run for `seed` to its end with `policy`. `stream` names the bot's own random
 * stream: the default `bot` for fixtures and stats; the demo-data script (task P3-B7) gives
 * each demo player its own, so random players do not all play the same run.
 */
export function playRun(
  seed: string,
  policy: Policy,
  stream = 'bot',
  options: PlayOptions = {},
): BotRun {
  const rng = createRng(seed, stream);
  let state = createRun(seed, options.modifiers);
  const actions: Action[] = [];
  while (state.phase !== 'ended') {
    const action = chooseAction(state, policy, rng, options);
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(`${seed} (${policy}): bot chose an illegal action`);
    actions.push(action);
    state = result.state;
  }
  return { actions, final: state, result: summarize(state) };
}

export interface PolicyStats {
  policy: Policy;
  runs: number;
  /** Percent of runs won, rounded down. */
  winRate: number;
  /** Average nodes cleared, in hundredths, rounded down. */
  avgNodesCleared100: number;
}

/** Win rate and average nodes cleared for a policy over `seeds`. */
export function policyStats(policy: Policy, seeds: readonly string[]): PolicyStats {
  let wins = 0;
  let nodes = 0;
  for (const seed of seeds) {
    const { result } = playRun(seed, policy);
    if (result.outcome === 'won') wins++;
    nodes += result.nodesCleared;
  }
  return {
    policy,
    runs: seeds.length,
    winRate: Math.floor((wins * 100) / seeds.length),
    avgNodesCleared100: Math.floor((nodes * 100) / seeds.length),
  };
}
