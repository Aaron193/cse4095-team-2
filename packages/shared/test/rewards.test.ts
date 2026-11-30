// Task P2-A4: fight rewards. A won fight clears its site and offers that site's cards.
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { act, combatOf, deepFreeze, fight, playId, TEST_DEFS } from './support.ts';

/** Wins the fight at n0 (offers strike, guard, insight) with one Strike, at `hp` HP. */
function wonFight(hp = 41): RunState {
  const state = fight({ encounter: ['weakling'], combat: { hand: ['strike'] }, run: { hp } });
  combatOf(state).player.shield = 9;
  combatOf(state).player.statuses.Burn = 4;
  return playId(state, 'strike', 0);
}

describe('fight rewards', () => {
  it('a won fight adds 1 to nodesCleared and offers the site cards', () => {
    const state = wonFight();
    expect(state.phase).toBe('reward');
    expect(state.nodesCleared).toBe(1);
    expect(state.cleared).toEqual(['n0']);
    expect(state.rewardOffers).toEqual(['strike', 'guard', 'insight']);
    expect(state.combat).toBeNull();
  });

  it('picking an offer adds that card to the deck and returns to the map', () => {
    const before = wonFight();
    const next = act(before, { type: 'pickReward', choice: 2 });
    expect(next.deck).toEqual([...before.deck, 'insight']);
    expect(next.phase).toBe('map');
    expect(next.rewardOffers).toBeNull();
    expect(next.nodesCleared).toBe(1);
  });

  it('skipping leaves the deck alone and returns to the map', () => {
    const before = wonFight();
    const next = act(before, { type: 'pickReward', choice: null });
    expect(next.deck).toEqual(before.deck);
    expect(next.phase).toBe('map');
    expect(next.rewardOffers).toBeNull();
  });

  it.each([3, -1, 1.5, '0', undefined])(
    'refuses offer index %s with the state unchanged',
    (choice) => {
      const before = deepFreeze(wonFight());
      const result = applyActionWith(
        before,
        { type: 'pickReward', choice } as unknown as { type: 'pickReward'; choice: number },
        TEST_DEFS,
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('ILLEGAL_ACTION');
      expect(before.phase).toBe('reward');
    },
  );

  it('carries HP over, while Shield and statuses end with the fight', () => {
    const state = act(wonFight(41), { type: 'pickReward', choice: null });
    expect(state.hp).toBe(41);
    expect(state.combat).toBeNull();
    // The next fight starts with no Shield and no statuses.
    const next = act({ ...state, pos: { x: 4, y: 1 } }, { type: 'move', dir: 'E' });
    expect(next.combat?.nodeId).toBe('n1');
    expect(next.hp).toBe(41);
    expect(next.combat?.player.statuses).toEqual({ Burn: 0, Chill: 0, Poison: 0 });
    expect(next.combat?.turn).toBe(1);
  });

  it('a boss win ends the run as won with no reward', () => {
    const boss = fight({ nodeId: 'n1', encounter: ['weakling'], combat: { hand: ['strike'] } });
    const won = playId(boss, 'strike', 0);
    expect(won.phase).toBe('ended');
    expect(won.outcome).toBe('won');
    expect(won.rewardOffers).toBeNull();
    expect(won.nodesCleared).toBe(won.dungeon.nodes.length);
  });

  it('a fight site without offers returns straight to the map', () => {
    const state = fight({ encounter: ['weakling'], combat: { hand: ['strike'] } });
    const bare = { ...state, dungeon: { ...state.dungeon, rewards: {} } };
    const next = playId(bare, 'strike', 0);
    expect(next.phase).toBe('map');
    expect(next.nodesCleared).toBe(1);
  });

  it('pickReward is refused outside the reward phase', () => {
    const state = fight({ encounter: ['weakling'], combat: { hand: ['strike'] } });
    expect(applyActionWith(state, { type: 'pickReward', choice: null }, TEST_DEFS).ok).toBe(false);
  });

  it('legalActions lists each offer and the skip, exactly what applyAction accepts', () => {
    const state = wonFight();
    const listed = legalActionsWith(deepFreeze(state), TEST_DEFS);
    expect(listed).toEqual([
      { type: 'pickReward', choice: 0 },
      { type: 'pickReward', choice: 1 },
      { type: 'pickReward', choice: 2 },
      { type: 'pickReward', choice: null },
    ]);
    for (const action of listed) expect(applyActionWith(state, action, TEST_DEFS).ok).toBe(true);
  });
});
