// Engine types (TODO.md, Reference R4). Everything here is plain JSON data (R2 rule 5).
import type { RngState } from './rng.ts';

export type { RngState };

export type Tag = 'Fire' | 'Frost' | 'Poison';
export type StatusId = 'Burn' | 'Chill' | 'Poison';
export type Statuses = { Burn: number; Chill: number; Poison: number };

export type Effect =
  | {
      kind: 'damage';
      amount: number;
      target: 'enemy' | 'allEnemies';
      hits?: number;
      perTagPlayed?: { tag: Tag; bonus: number };
      /** Task O2-A1: the damage skips Shield, like Poison. */
      ignoreShield?: boolean;
    }
  | { kind: 'shield'; amount: number }
  | { kind: 'draw'; count: number }
  | { kind: 'energy'; amount: number }
  | {
      kind: 'applyStatus';
      status: StatusId;
      amount: number;
      target: 'enemy' | 'allEnemies' | 'self';
    }
  | { kind: 'shatter'; perStack: number }
  | { kind: 'power'; power: PowerDef };

export type PowerDef =
  { kind: 'turnStart'; effect: Effect } | { kind: 'damageBonus'; tag: Tag; amount: number };

export interface CardDef {
  id: string;
  name: string;
  type: 'Attack' | 'Skill' | 'Power';
  tags: Tag[];
  rarity: 'common' | 'rare';
  cost: number;
  effects: Effect[];
  exhaust?: boolean;
  text: string;
  /** Task O6-A1: a use on the map, `charges` times per run, aimed at the next tile. */
  field?: { effect: FieldEffect; charges: number };
}

/**
 * Task O6-A1: what a field card does to the tile it is aimed at. `burn` opens brambles,
 * `freeze` opens water, `acid` opens bars.
 */
export type FieldEffect = 'burn' | 'freeze' | 'acid';

/** Task O6-A2: a roaming enemy on the map. Its fight is `Dungeon.encounters[id]`. */
export interface Roamer {
  /** 'r0', 'r1', ... */
  id: string;
  /** A slime chases the player when near; a bat patrols back and forth. */
  kind: 'slime' | 'bat';
  x: number;
  y: number;
  /** The way a bat is flying. A slime keeps the direction it was placed with. */
  dir: 'N' | 'E' | 'S' | 'W';
}

/** Task O6-A1: the map-phase state of a run. */
export interface FieldState {
  /** Field-card uses so far, by card id. Each card id has its own `charges` for the run. */
  uses: Record<string, number>;
  /** Task O6-A2: map ticks so far. Spikes and vents cycle with it. */
  clock: number;
  /** Task O6-A2: tile indexes (y * width + x) of the crates where they stand now. */
  crates: number[];
  /** Task O6-A2: tile indexes of pits a crate has filled; a filled pit is floor. */
  filled: number[];
  /** Task O6-A2: the roaming enemies still on the map, where they stand now. */
  roamers: Roamer[];
}

export type Intent =
  | { kind: 'attack'; damage: number; hits: number }
  | { kind: 'block'; amount: number }
  | { kind: 'buff'; strength: number }
  | { kind: 'debuff'; status: StatusId; amount: number };

export type Trait =
  | { kind: 'immune'; status: StatusId }
  | { kind: 'startShield'; amount: number }
  | { kind: 'enrage'; everyTurns: number; strength: number };

export interface EnemyDef {
  id: string;
  name: string;
  tier: 'normal' | 'elite' | 'boss';
  maxHp: number;
  intents: Intent[];
  traits?: Trait[];
  phase2?: { atOrBelowHpPercent: number; intents: Intent[] };
}

/**
 * Hooks (task O1-A3): what a charm, or a daily modifier (O3), changes and when. Every number is
 * a change added to the rule's own number; several sources add up. Data only: the rules that
 * read each hook live in the rule code that owns that moment of the game.
 */
export interface Hooks {
  /** A fight starts. */
  onFightStart?: {
    /** Cards drawn on turn 1, added to HAND_SIZE. */
    firstTurnDraw?: number;
    /** Energy on turn 1, added to ENERGY_PER_TURN. */
    firstTurnEnergy?: number;
    /** HP lost as the fight starts, never below 1. */
    loseHp?: number;
    /** Percent added to the max HP (and HP) of each enemy at an elite site. */
    eliteHpPercent?: number;
  };
  /** A player turn starts. */
  onTurnStart?: {
    /** Shield each living enemy gains. */
    enemyShield?: number;
  };
  /** A card is played (and, for costs, could be played). */
  onCardPlayed?: {
    /** Added to each hit of an Attack card. */
    attackDamage?: number;
    /** Percent added to each hit of the player's damage effects. */
    damagePercent?: number;
    /** Added to the cost of the first Skill played each turn. */
    firstSkillCost?: number;
    /** Added to the cost of a card with this tag (once per tag the card has). */
    tagCost?: { Fire?: number; Frost?: number; Poison?: number };
  };
  /** The player takes attack damage. */
  onDamageTaken?: {
    /** Percent added to each enemy attack hit on the player. */
    percent?: number;
  };
  /** The player gains gold. */
  onGoldGained?: {
    /** Percent added to each gold gain, rounded down. */
    percent?: number;
  };
  /** A merchant opens its stock. */
  onShopOpen?: {
    /** Added to the price of every card in stock. */
    cardPrice?: number;
  };
  /** The player rerolls the merchant's stock. */
  onShopReroll?: {
    /** Added to the reroll cost (never below 0). */
    cost?: number;
  };
}

/** A daily modifier (task O3-A1): a rule change every player of one day shares. */
export interface ModifierDef {
  id: string;
  name: string;
  hooks: Hooks;
  /** The effect, as shown to the player. */
  text: string;
}

/** A charm (task O1-A3): a passive, run-long modifier bought at a merchant. */
export interface CharmDef {
  id: string;
  name: string;
  /** Gold price at a merchant. */
  price: number;
  /** Max HP gained (and healed) when the charm is taken. */
  maxHp?: number;
  hooks: Hooks;
  /** The upside, for players. */
  text: string;
  /** The downside, for players. */
  drawback: string;
}

/** A site on the grid: one floor tile holding a fight, an elite, a shrine, or the boss. */
export interface MapNode {
  /** "n<index>", numbered in reading order (top row first, left to right), for example "n4". */
  id: string;
  /** Its tile. */
  x: number;
  y: number;
  type: 'fight' | 'elite' | 'shrine' | 'boss' | 'merchant' | 'forge';
}

export interface Dungeon {
  seed: string;
  width: number;
  height: number;
  /**
   * One string per row: '#' wall, '.' floor, 'B' brambles (Fire), '~' water (Frost),
   * 'R' bars (Poison), and the hazards of task O6-A2: '^' spike trap, 'V' gas vent, 'P' pit.
   * Sites and the start are floor tiles.
   */
  tiles: string[];
  start: { x: number; y: number };
  nodes: MapNode[];
  /** nodeId -> enemy ids */
  encounters: Record<string, string[]>;
  /** nodeId -> three card ids */
  rewards: Record<string, string[]>;
  /** Task O6-A2: tile indexes of the crates at the start of the run. */
  crates: number[];
  /** Task O6-A2: the roaming enemies at the start of the run. */
  roamers: Roamer[];
}

export interface EnemyState {
  defId: string;
  hp: number;
  maxHp: number;
  shield: number;
  statuses: Statuses;
  strength: number;
  intentIndex: number;
  phase: 1 | 2;
}

export interface CombatState {
  nodeId: string;
  turn: number;
  energy: number;
  hand: string[];
  drawPile: string[];
  discardPile: string[];
  exhaustPile: string[];
  enemies: EnemyState[];
  player: { shield: number; statuses: Statuses; powers: PowerDef[] };
  tagsPlayedThisTurn: { Fire: number; Frost: number; Poison: number };
  /** Skill cards played this turn (task O1-A3: Heavy Heart's first Skill each turn). */
  skillsPlayedThisTurn: number;
  rng: RngState;
}

/** One item a merchant stocks (task O1-A2). */
export interface ShopItem {
  id: string;
  price: number;
  sold: boolean;
}

/** The merchant the player is at (task O1-A2). */
export interface ShopState {
  nodeId: string;
  cards: ShopItem[];
  charms: ShopItem[];
  /** Rerolls bought here so far. */
  rerolls: number;
  /** The `shop:<nodeId>` stream: the opening stock, then each reroll in turn. */
  rng: RngState;
}

export interface RunState {
  engineVersion: string;
  seed: string;
  phase: 'map' | 'combat' | 'reward' | 'shrine' | 'shop' | 'forge' | 'ended';
  outcome: 'won' | 'lost' | null;
  dungeon: Dungeon;
  /** The player's tile. */
  pos: { x: number; y: number };
  /** Node ids, in the order cleared. */
  cleared: string[];
  /** Tile indexes (y * width + x) of opened gates, in the order opened. */
  openedGates: number[];
  nodesCleared: number;
  /** Gold held (task O1-A1). Leftover gold adds to the score at a capped rate. */
  gold: number;
  /** Charm ids held, in the order taken: at most CHARM_SLOTS, no duplicates (task O1-A3). */
  charms: string[];
  /** The day's modifier ids, fixed for the whole run (task O3-A1). */
  modifiers: string[];
  hp: number;
  maxHp: number;
  deck: string[];
  combat: CombatState | null;
  rewardOffers: string[] | null;
  /** The open merchant, in phase `shop` only (task O1-A2). */
  shop: ShopState | null;
  /** Field cards (task O6-A1). */
  field: FieldState;
  stats: { turns: number; comboTriggers: number; steps: number };
}

export type Action =
  /** One tile north, east, south, or west. */
  | { type: 'move'; dir: 'N' | 'E' | 'S' | 'W' }
  /** `target` is an enemy index. */
  | { type: 'playCard'; handIndex: number; target?: number }
  | { type: 'endTurn' }
  /** `choice` is an offer index; `null` skips. */
  | { type: 'pickReward'; choice: number | null }
  | { type: 'shrine'; choice: 'heal' }
  | { type: 'shrine'; choice: 'remove'; deckIndex: number }
  /** At a merchant (task O1-A4): `index` is the item's place in the stock. */
  | { type: 'buyCard'; index: number }
  | { type: 'buyCharm'; index: number }
  | { type: 'rerollShop' }
  | { type: 'leaveShop' }
  /** At a forge (task O2-A1): two deck indexes, first < second. */
  | { type: 'fuse'; first: number; second: number }
  | { type: 'leaveForge' }
  /** On the map (task O6-A1): use a field card at `deckIndex` on the next tile in `dir`. */
  | { type: 'useCard'; deckIndex: number; dir: 'N' | 'E' | 'S' | 'W' };

export interface RunResult {
  outcome: 'won' | 'lost';
  nodesCleared: number;
  score: number;
  turns: number;
}

export type EngineError = {
  code: 'ILLEGAL_ACTION' | 'RUN_ENDED' | 'TOO_MANY_ACTIONS';
  message: string;
};

export type ApplyResult = { ok: true; state: RunState } | { ok: false; error: EngineError };

export type SimResult =
  /** `result` is null if the run has not ended. */
  | { ok: true; state: RunState; result: RunResult | null }
  | { ok: false; error: EngineError; atIndex: number };
