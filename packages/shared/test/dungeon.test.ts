// Tasks P2-A2 and P2-A8: the day's dungeon, its encounters, and its reward offers.
import { CARDS, ENEMIES, generateDungeon } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/engine/map.ts';

const SEEDS = Array.from({ length: 100 }, (_, i) => `dungeon-seed-${i}`);
const DUNGEONS = SEEDS.map((seed) => generateDungeon(seed));

/** Sites with no fight: no encounter and no reward. */
const PEACEFUL: string[] = ['shrine', 'merchant', 'forge'];

describe('generateDungeon', () => {
  it('gives a deep-equal dungeon for the same seed', () => {
    expect(generateDungeon('2026-11-20')).toEqual(generateDungeon('2026-11-20'));
  });

  it('gives different dungeons for two seeds', () => {
    expect(generateDungeon('2026-11-20')).not.toEqual(generateDungeon('2026-11-21'));
  });

  it('is the map from generateMap with hazards, encounters, and rewards added', () => {
    const dungeon = generateDungeon('2026-11-20');
    const { encounters, rewards, tiles, crates, roamers, ...map } = dungeon;
    const { tiles: plain, ...grid } = generateMap('2026-11-20');
    expect(map).toEqual(grid);
    // Task O6-A2: hazards only ever replace floor.
    tiles.forEach((row, y) =>
      [...row].forEach((tile, x) => {
        if (tile !== plain[y]![x]) expect([plain[y]![x], tile]).toEqual(['.', expect.any(String)]);
      }),
    );
    expect(crates.length + roamers.length).toBeGreaterThan(0);
    expect(Object.keys(encounters).length).toBeGreaterThan(0);
    expect(Object.keys(rewards).length).toBeGreaterThan(0);
  });

  it('over 100 seeds, gives every fight, elite, and boss an encounter of the right tier', () => {
    for (const dungeon of DUNGEONS) {
      const fought = dungeon.nodes.filter((n) => !PEACEFUL.includes(n.type)).map((n) => n.id);
      const roamers = dungeon.roamers.map((r) => r.id);
      expect(Object.keys(dungeon.encounters).sort()).toEqual([...fought, ...roamers].sort());
      for (const node of dungeon.nodes) {
        if (PEACEFUL.includes(node.type)) continue;
        const ids = dungeon.encounters[node.id]!;
        expect(ids.length).toBeGreaterThan(0);
        const tier = node.type === 'fight' ? 'normal' : node.type;
        for (const id of ids) expect(ENEMIES[id]?.tier).toBe(tier);
      }
    }
  });

  it('over 100 seeds, offers three distinct existing cards at every fight and elite', () => {
    for (const dungeon of DUNGEONS) {
      const rewarded = dungeon.nodes
        .filter((n) => n.type === 'fight' || n.type === 'elite')
        .map((n) => n.id);
      expect(Object.keys(dungeon.rewards).sort()).toEqual(rewarded.sort());
      for (const offer of Object.values(dungeon.rewards)) {
        expect(offer).toHaveLength(3);
        expect(new Set(offer).size).toBe(3);
        for (const id of offer) expect(CARDS).toHaveProperty([id]);
      }
    }
  });

  it('over 100 seeds, includes at least one rare in every elite offer', () => {
    let elites = 0;
    for (const dungeon of DUNGEONS) {
      for (const node of dungeon.nodes.filter((n) => n.type === 'elite')) {
        elites++;
        expect(dungeon.rewards[node.id]!.some((id) => CARDS[id]!.rarity === 'rare')).toBe(true);
      }
    }
    expect(elites).toBeGreaterThanOrEqual(100);
  });

  it('draws each site from its own streams, so offers differ between sites', () => {
    const offers = DUNGEONS.flatMap((d) => Object.values(d.rewards).map((o) => o.join()));
    expect(new Set(offers).size).toBeGreaterThan(offers.length / 2);
  });

  it('is plain JSON data', () => {
    expect(JSON.parse(JSON.stringify(DUNGEONS[0]))).toEqual(DUNGEONS[0]);
  });
});
