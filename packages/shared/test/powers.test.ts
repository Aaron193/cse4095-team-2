// Power cards (task P3-A1; TODO.md, Reference R3 "Turn order" and "Cards", R4 PowerDef).
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { act, combatOf, endTurn, fight, playId } from './support.ts';

const enemy = (state: RunState, index = 0) => combatOf(state).enemies[index]!;

describe('playing a Power', () => {
  it('pays its cost, adds its power, and goes to no pile for the rest of the fight', () => {
    const state = playId(
      fight({ encounter: ['pacifist'], combat: { hand: ['fireMastery'], drawPile: [] } }),
      'fireMastery',
    );
    const combat = combatOf(state);
    expect(combat.energy).toBe(2);
    expect(combat.player.powers).toEqual([{ kind: 'damageBonus', tag: 'Fire', amount: 2 }]);
    expect(combat.hand).toEqual([]);
    expect(combat.discardPile).toEqual([]);
    expect(combat.exhaustPile).toEqual([]);
    // It is not reshuffled back in on later turns either.
    const later = endTurn(endTurn(state));
    const all = [
      ...combatOf(later).hand,
      ...combatOf(later).drawPile,
      ...combatOf(later).discardPile,
    ];
    expect(all).not.toContain('fireMastery');
    // The run's deck still holds it for the next fight.
    expect(later.deck).toEqual(state.deck);
  });

  it('takes no target', () => {
    const state = fight({ encounter: ['pacifist'], combat: { hand: ['fireMastery'] } });
    const refused = () => act(state, { type: 'playCard', handIndex: 0, target: 0 });
    expect(refused).toThrow(/does not take a target/);
  });

  it('counts toward tag synergy like any other card', () => {
    const state = playId(fight({ combat: { hand: ['fireMastery'] } }), 'fireMastery');
    expect(combatOf(state).tagsPlayedThisTurn.Fire).toBe(1);
  });
});

describe('damageBonus', () => {
  it('adds its amount to each hit of cards with its tag, and to no other card', () => {
    let state = fight({
      encounter: ['pacifist'],
      combat: { hand: ['fireMastery', 'strike', 'twinStrike'], energy: 3 },
    });
    state = playId(state, 'fireMastery');
    let hp = enemy(state).hp;
    state = playId(state, 'strike', 0); // Fire: 6 + 2
    expect(hp - enemy(state).hp).toBe(8);
    hp = enemy(state).hp;
    state = playId(state, 'twinStrike', 0); // Poison: 4 twice, no bonus
    expect(hp - enemy(state).hp).toBe(8);
  });

  it('is not a combo trigger', () => {
    let state = fight({ encounter: ['pacifist'], combat: { hand: ['fireMastery', 'strike'] } });
    state = playId(state, 'fireMastery');
    state = playId(state, 'strike', 0);
    expect(state.stats.comboTriggers).toBe(0);
  });

  it('two copies stack', () => {
    let state = fight({
      encounter: ['pacifist'],
      combat: { hand: ['fireMastery', 'fireMastery', 'strike'], energy: 3 },
    });
    state = playId(state, 'fireMastery');
    state = playId(state, 'fireMastery');
    const hp = enemy(state).hp;
    state = playId(state, 'strike', 0);
    expect(hp - enemy(state).hp).toBe(6 + 2 + 2);
  });

  it('applies after the tag bonus and before Chill', () => {
    let state = fight({
      encounter: ['pacifist'],
      combat: { hand: ['fireMastery', 'kindle'] },
    });
    combatOf(state).player.statuses.Chill = 1;
    state = playId(state, 'fireMastery'); // also one Fire card played: kindle gets +3
    const hp = enemy(state).hp;
    state = playId(state, 'kindle', 0);
    expect(hp - enemy(state).hp).toBe(5 + 3 + 2 - 1);
  });
});

describe('turnStart', () => {
  it('does nothing on the turn it is played, then triggers at the start of each turn', () => {
    let state = fight({ encounter: ['pacifist'], combat: { hand: ['iceArmor'] } });
    state = playId(state, 'iceArmor');
    expect(combatOf(state).player.shield).toBe(0);
    state = endTurn(state);
    expect(combatOf(state).player.shield).toBe(4);
    state = endTurn(state);
    expect(combatOf(state).player.shield).toBe(4); // Shield expired first, then 4 again
  });

  it('two copies stack', () => {
    let state = fight({ encounter: ['pacifist'], combat: { hand: ['iceArmor', 'iceArmor'] } });
    state = playId(state, 'iceArmor');
    state = playId(state, 'iceArmor');
    state = endTurn(state);
    expect(combatOf(state).player.shield).toBe(8);
  });

  it('a damage effect hits at the start of the turn and can win the fight', () => {
    let state = fight({ encounter: ['dummy'], combat: { hand: ['thornField'] } });
    state = playId(state, 'thornField');
    state = endTurn(state);
    expect(enemy(state).hp).toBe(30 - 3);
    const nearlyDead = fight({ encounter: ['weakling'], combat: { hand: ['thornField'] } });
    combatOf(nearlyDead).enemies[0]!.hp = 3;
    let won = playId(nearlyDead, 'thornField');
    won = endTurn(won);
    expect(won.phase).toBe('reward');
    expect(won.combat).toBeNull();
  });
});

describe('powers end with the fight', () => {
  it('the next fight starts with no powers', () => {
    let state = fight({ encounter: ['weakling'], combat: { hand: ['iceArmor', 'strike'] } });
    state = playId(state, 'iceArmor');
    expect(combatOf(state).player.powers).toHaveLength(1);
    state = playId(state, 'strike', 0);
    expect(state.phase).toBe('reward');
    state = act(state, { type: 'pickReward', choice: null });
    state = act(state, { type: 'move', dir: 'E' });
    state = act(state, { type: 'move', dir: 'E' });
    expect(state.phase).toBe('combat');
    expect(combatOf(state).player.powers).toEqual([]);
    expect(combatOf(state).player.shield).toBe(0);
  });
});
