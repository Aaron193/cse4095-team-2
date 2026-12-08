// Public surface of the engine (TODO.md, Reference R4).
export { ENGINE_VERSION } from './version.ts';

export { generateDungeon } from './dungeon.ts';
export { applyAction, createRun, createTestFight, legalActions, simulate } from './run.ts';
export { summarize } from './score.ts';
export { hashState } from './hash.ts';

/** Every playable card, the forge's fusion results included (task O2-A1). */
export { ALL_CARDS as CARDS } from './defs.ts';
export { FUSION_CARDS, RECIPES } from './content/fusions.ts';
export { ENEMIES } from './content/enemies.ts';
export { CHARMS } from './content/charms.ts';
export { MAX_MODIFIERS, MODIFIERS } from './content/modifiers.ts';
export { dailyModifiers } from './modifiers.ts';
export { cardCost } from './combat.ts';
export { fieldCharges } from './field.ts';
export { spikesUp, ventsOn } from './hazards.ts';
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
  FieldEffect,
  FieldState,
  Roamer,
  EnemyDef,
  EnemyState,
  EngineError,
  Hooks,
  Intent,
  MapNode,
  ModifierDef,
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
