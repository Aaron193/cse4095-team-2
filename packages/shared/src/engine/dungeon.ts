// The day's dungeon (task P2-A2): the grid from generateMap, an encounter for every fight,
// elite, and boss site, and three reward cards for every fight and elite site.
//
// Each site has its own streams, `encounters:<nodeId>` and `rewards:<nodeId>` (R2 rule 4), so
// changing one site's draw never shifts another's.
import { CARDS } from './content/cards.ts';
import { BOSS_ENCOUNTERS, ELITE_ENCOUNTERS, FIGHT_ENCOUNTERS } from './content/enemies.ts';
import { REWARD_OFFER_SIZE } from './content/layout.ts';
import { placeHazards, roamerEncounter } from './hazards.ts';
import { generateMap } from './map.ts';
import { createRng, pick, shuffle } from './rng.ts';
import type { Dungeon, MapNode } from './types.ts';

/** The enemy ids at a site, drawn from its `encounters:<nodeId>` stream. */
function encounterFor(seed: string, node: MapNode): string[] {
  const rng = createRng(seed, `encounters:${node.id}`);
  const pool =
    node.type === 'boss'
      ? BOSS_ENCOUNTERS
      : node.type === 'elite'
        ? ELITE_ENCOUNTERS
        : FIGHT_ENCOUNTERS;
  return pick(rng, pool).slice();
}

/**
 * Three distinct card ids from every card, drawn from the site's `rewards:<nodeId>` stream.
 * An elite's offer always includes at least one rare.
 */
function rewardsFor(seed: string, node: MapNode): string[] {
  const rng = createRng(seed, `rewards:${node.id}`);
  const all = Object.keys(CARDS);
  if (node.type !== 'elite') return shuffle(rng, all).slice(0, REWARD_OFFER_SIZE);
  const rare = pick(
    rng,
    all.filter((id) => CARDS[id]?.rarity === 'rare'),
  );
  const rest = shuffle(
    rng,
    all.filter((id) => id !== rare),
  ).slice(0, REWARD_OFFER_SIZE - 1);
  return shuffle(rng, [rare, ...rest]);
}

/**
 * Builds the day's map, hazards and roamers (task O6-A2), encounters, and reward offers from
 * the seed. A roamer's encounter is listed under its id.
 */
export function generateDungeon(seed: string): Dungeon {
  const map = generateMap(seed);
  const { tiles, crates, roamers } = placeHazards(map);
  const encounters: Record<string, string[]> = {};
  const rewards: Record<string, string[]> = {};
  for (const node of map.nodes) {
    if (node.type === 'shrine' || node.type === 'merchant' || node.type === 'forge') continue;
    encounters[node.id] = encounterFor(seed, node);
    if (node.type !== 'boss') rewards[node.id] = rewardsFor(seed, node);
  }
  for (const roamer of roamers) encounters[roamer.id] = roamerEncounter(roamer);
  return { ...map, tiles, encounters, rewards, crates, roamers };
}
