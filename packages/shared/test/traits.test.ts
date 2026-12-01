// Elite traits (task P3-A3; TODO.md, Reference R4 Trait).
import { ENEMIES, generateDungeon } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { ELITE_ENCOUNTERS } from '../src/engine/content/enemies.ts';
import { combatOf, endTurn, fight, playId } from './support.ts';

const enemy = (state: RunState, index = 0) => combatOf(state).enemies[index]!;

describe('immune', () => {
  it('ignores its status from cards, single-target and all-enemy alike', () => {
    let state = fight({
      encounter: ['golem', 'pacifist'],
      combat: { hand: ['venom', 'hugeVenom', 'ignite'], energy: 3 },
    });
    state = playId(state, 'venom', 0);
    state = playId(state, 'hugeVenom', 1);
    state = playId(state, 'ignite', 0);
    expect(enemy(state, 0).statuses).toEqual({ Burn: 4, Chill: 0, Poison: 0 });
    expect(enemy(state, 1).statuses.Poison).toBe(25);
  });
});

describe('startShield', () => {
  it('starts the fight with that Shield, which blocks the first turn of damage', () => {
    let state = fight({ encounter: ['turtle'], combat: { hand: ['strike'] } });
    expect(enemy(state).shield).toBe(12);
    state = playId(state, 'strike', 0);
    expect(enemy(state)).toMatchObject({ hp: 40, shield: 6 });
  });

  it('expires like any Shield when the enemy acts', () => {
    const state = endTurn(fight({ encounter: ['turtle'] }));
    expect(enemy(state).shield).toBe(0);
  });
});

describe('enrage', () => {
  it('gains strength at the end of every second turn', () => {
    let state = fight({ encounter: ['berserker'], combat: { drawPile: [], hand: [] } });
    const strength: number[] = [];
    for (let turn = 0; turn < 5; turn++) {
      state = endTurn(state);
      strength.push(enemy(state).strength);
    }
    expect(strength).toEqual([0, 3, 3, 6, 6]);
  });

  it('its strength adds to its attacks', () => {
    let state = fight({ encounter: ['berserker'], combat: { drawPile: [], hand: [] } });
    state = endTurn(endTurn(state)); // 2 + 2 damage; then strength 3
    expect(state.hp).toBe(60 - 4);
    state = endTurn(state);
    expect(state.hp).toBe(60 - 4 - 5);
  });
});

describe('elite content', () => {
  it('has three elites with exactly one trait each, one of each kind', () => {
    const elites = Object.values(ENEMIES).filter((e) => e.tier === 'elite');
    expect(elites).toHaveLength(3);
    for (const elite of elites) expect(elite.traits).toHaveLength(1);
    expect(elites.map((e) => e.traits![0]!.kind).sort()).toEqual([
      'enrage',
      'immune',
      'startShield',
    ]);
  });

  it('every elite encounter is made only of elite-tier enemies', () => {
    for (const encounter of ELITE_ENCOUNTERS) {
      for (const id of encounter) expect(ENEMIES[id]?.tier).toBe('elite');
    }
  });

  it('dungeon generation places only elite-tier enemies on elite nodes, over 200 seeds', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const dungeon = generateDungeon(`elite-${i}`);
      for (const node of dungeon.nodes) {
        const ids = dungeon.encounters[node.id] ?? [];
        if (node.type === 'elite') {
          expect(ids.length).toBeGreaterThan(0);
          for (const id of ids) expect(ENEMIES[id]?.tier).toBe('elite');
          ids.forEach((id) => seen.add(id));
        } else {
          for (const id of ids) expect(ENEMIES[id]?.tier).not.toBe('elite');
        }
      }
    }
    expect(seen.size).toBe(3);
  });
});
