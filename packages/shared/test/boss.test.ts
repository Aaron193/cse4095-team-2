// The boss's second phase (task P3-A4; TODO.md, Reference R4 EnemyDef.phase2).
import { CARDS, createRun, ENEMIES } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { startCombat } from '../src/engine/combat.ts';
import { DEFS } from '../src/engine/defs.ts';
import { applyActionWith } from '../src/engine/run.ts';
import { act, combatOf, deepFreeze, endTurn, fight, playId } from './support.ts';

const boss = (state: RunState) => combatOf(state).enemies[0]!;

describe('phase 2', () => {
  it('starts the first time HP is at or below the percent, showing the first phase 2 intent', () => {
    // Tyrant: 40 HP, phase 2 at 50 percent (20 HP).
    let state = fight({
      nodeId: 'n1',
      encounter: ['tyrant'],
      combat: { hand: ['strike', 'strike', 'strike'], drawPile: [] },
    });
    state = endTurn(state); // shows its second phase 1 intent now
    state = act(state, { type: 'endTurn' });
    combatOf(state).hand = ['strike', 'strike', 'strike'];
    state = playId(state, 'strike', 0); // 34
    state = playId(state, 'strike', 0); // 28
    expect(boss(state).phase).toBe(1);
    combatOf(state).enemies[0]!.hp = 21;
    state = playId(state, 'strike', 0); // 15: at or below 20
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 0, hp: 15 });
    // It carries out the phase 2 opening attack, then moves on through the phase 2 cycle.
    state = endTurn(state);
    expect(state.hp).toBe(60 - 9);
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 1 });
    state = endTurn(state);
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 0, strength: 1 });
  });

  it('happens exactly once, even if the boss is hit again or heals above the line', () => {
    let state = fight({
      nodeId: 'n1',
      encounter: ['tyrant'],
      combat: { hand: ['heavy', 'strike', 'strike'], energy: 9 },
    });
    state = playId(state, 'heavy', 0); // 20: exactly 50 percent
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 0 });
    state = endTurn(state); // attack 9; next intent is the buff
    expect(boss(state).intentIndex).toBe(1);
    combatOf(state).hand = ['strike'];
    state = playId(state, 'strike', 0);
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 1 });
    combatOf(state).enemies[0]!.hp = 40;
    state = endTurn(state);
    expect(boss(state)).toMatchObject({ phase: 2, intentIndex: 0 });
  });

  it('entered during the end-of-turn ticks, still opens with the first phase 2 intent', () => {
    let state = fight({
      nodeId: 'n1',
      encounter: ['tyrant'],
      combat: { hand: ['venom'], drawPile: [] },
    });
    combatOf(state).enemies[0]!.hp = 24;
    state = playId(state, 'venom', 0); // Poison 5 ticks it to 19
    state = endTurn(state);
    expect(boss(state)).toMatchObject({ hp: 19, phase: 2, intentIndex: 0 });
    state = endTurn(state);
    expect(state.hp).toBe(60 - 9);
  });

  it('defeating the boss ends the run as won with nodesCleared at its maximum', () => {
    let state = fight({
      nodeId: 'n1',
      encounter: ['tyrant'],
      combat: { hand: ['heavy', 'heavy'], energy: 6 },
    });
    state = playId(state, 'heavy', 0);
    expect(boss(state).phase).toBe(2);
    state = playId(state, 'heavy', 0);
    expect(state.phase).toBe('ended');
    expect(state.outcome).toBe('won');
    expect(state.nodesCleared).toBe(state.dungeon.nodes.length);
  });
});

describe('the real boss', () => {
  const bosses = Object.values(ENEMIES).filter((enemy) => enemy.tier === 'boss');

  it('is one boss with a second phase', () => {
    expect(bosses).toHaveLength(1);
    const phase2 = bosses[0]!.phase2;
    expect(phase2).toBeDefined();
    expect(phase2!.atOrBelowHpPercent).toBeGreaterThan(0);
    expect(phase2!.atOrBelowHpPercent).toBeLessThan(100);
    expect(phase2!.intents.length).toBeGreaterThan(0);
  });

  it('wins the whole run when defeated in a generated dungeon', () => {
    const run = createRun('boss-check');
    const bossNode = run.dungeon.nodes.find((node) => node.type === 'boss')!;
    expect(run.dungeon.encounters[bossNode.id]).toEqual([bosses[0]!.id]);
    run.pos = { x: bossNode.x, y: bossNode.y };
    startCombat(run, bossNode.id, DEFS);
    const strongest = Object.values(CARDS).find((card) => card.type === 'Attack')!;
    combatOf(run).hand = [strongest.id];
    combatOf(run).enemies[0]!.hp = 1;
    combatOf(run).enemies[0]!.shield = 0;
    const target = strongest.effects.some((e) => e.kind === 'damage' && e.target === 'enemy')
      ? 0
      : undefined;
    combatOf(run).energy = 9;
    const result = applyActionWith(
      deepFreeze(run),
      target === undefined
        ? { type: 'playCard', handIndex: 0 }
        : { type: 'playCard', handIndex: 0, target },
      DEFS,
    );
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state).toMatchObject({ phase: 'ended', outcome: 'won' });
    expect(result.state.nodesCleared).toBe(run.dungeon.nodes.length);
  });
});
