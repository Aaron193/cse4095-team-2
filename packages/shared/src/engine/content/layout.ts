// Dungeon layout numbers: data only (R2 rule 9; TODO.md, Reference R3 "Dungeon").
// The grid is ROOM_COLS by ROOM_ROWS rooms. A room's pitch includes one shared wall, so the
// grid is ROOM_COLS * ROOM_PITCH_X + 1 tiles wide (33) and ROOM_ROWS * ROOM_PITCH_Y + 1 high (19).

export const ROOM_COLS = 4;
export const ROOM_ROWS = 3;
export const ROOM_PITCH_X = 8;
export const ROOM_PITCH_Y = 6;

// Site counts (R3, Dungeon): 1 boss, 6 to 9 fights, 1 or 2 elites, 2 or 3 shrines.
export const FIGHTS_MIN = 6;
export const FIGHTS_MAX = 9;
export const ELITES_MIN = 1;
export const ELITES_MAX = 2;
export const SHRINES_MIN = 2;
export const SHRINES_MAX = 3;

/** Route A walks drawn, at most, before one leaves room for route B (task O6-A3). */
export const ROUTE_ATTEMPTS = 50;

/** Chance, in percent, that a side room's doorway is a gate. */
export const SIDE_GATE_PERCENT = 50;
/** Chance, in percent, that an extra fight (one beyond the route's) stands in a doorway. */
export const EXTRA_FIGHT_DOOR_PERCENT = 50;
/** Chance, in percent, that a room gets four pillars. */
export const PILLAR_PERCENT = 30;

/** How many cards a fight or elite reward offers (R3, Rewards). */
export const REWARD_OFFER_SIZE = 3;

/** Merchant sites per map (task O1-A2). */
export const MERCHANTS_MIN = 1;
export const MERCHANTS_MAX = 2;

/** Forge sites per map (task O2-A1). */
export const FORGES_MIN = 1;
export const FORGES_MAX = 1;
