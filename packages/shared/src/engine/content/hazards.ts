// Dungeon hazards and roaming enemies (task O6-A2): data only (R2 rule 9).

/** A spike trap is up for SPIKE_UP_TICKS of every SPIKE_CYCLE map ticks. */
export const SPIKE_CYCLE = 4;
export const SPIKE_UP_TICKS = 2;
/** HP lost when a tick ends with the player on a raised spike trap. Never below 1 HP. */
export const SPIKE_DAMAGE = 2;

/** A gas vent puffs for VENT_ON_TICKS of every VENT_CYCLE map ticks. */
export const VENT_CYCLE = 6;
export const VENT_ON_TICKS = 3;
/** HP lost when a tick ends with the player next to (or diagonal to) a puffing vent. */
export const VENT_DAMAGE = 1;

/** A slime moves on every other tick, toward a player at most this many steps away. */
export const SLIME_SIGHT = 5;

/** The enemy each kind of roamer fights as. */
export const ROAMER_ENEMIES = { slime: 'gel-slime', bat: 'cave-bat' } as const;

// How many of each a dungeon gets.
export const SPIKES_MIN = 2;
export const SPIKES_MAX = 3;
export const VENTS_MIN = 1;
export const VENTS_MAX = 2;
/** Each pit comes with one crate that can be pushed into it. */
export const PITS_MIN = 1;
export const PITS_MAX = 2;
export const SLIMES_MIN = 1;
export const SLIMES_MAX = 2;
export const BATS = 1;
/** Roamers start at least this many tiles (row plus column distance) from the start. */
export const ROAMER_MIN_DISTANCE = 6;
