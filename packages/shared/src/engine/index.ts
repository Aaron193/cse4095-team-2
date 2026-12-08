// Public surface of the engine (TODO.md, Reference R4).
export { ENGINE_VERSION } from './version.ts';

export { generateDungeon } from './dungeon.ts';
export { applyAction, createRun, createTestFight, legalActions, simulate } from './run.ts';
export { summarize } from './score.ts';
export { hashState } from './hash.ts';

export { CARDS } from './content/cards.ts';
export { ENEMIES } from './content/enemies.ts';
export { CHARMS } from './content/charms.ts';
export { cardCost } from './combat.ts';
export { nextRerollCost } from './shop.ts';

export { createRng, nextInt, nextU32, pick, shuffle } from './rng.ts';

export type {
  Action,
  ApplyResult,
  CardDef,
  CharmDef,
  CombatState,
  Dungeon,
  Effect,
  EnemyDef,
  EnemyState,
  EngineError,
  Hooks,
  Intent,
  MapNode,
  PowerDef,
  RngState,
  RunResult,
  RunState,
  ShopItem,
  ShopState,
  SimResult,
  StatusId,
  Statuses,
  Tag,
  Trait,
} from './types.ts';
