// Economy numbers for the optional charm shop (TODO.md, optional feature O1): data only
// (R2 rule 9). Kept apart from balance.ts, which holds exactly the R3 table.

/** Gold for clearing a fight site (task O1-A1). */
export const GOLD_PER_FIGHT = 10;
/** Gold for clearing an elite site (task O1-A1). */
export const GOLD_PER_ELITE = 25;
/** The most gold a run can hold. */
export const GOLD_CAP = 999;
/** How many charms a run can hold (task O1-A3). */
export const CHARM_SLOTS = 3;

/** Leftover gold adds this percent of itself to the score, rounded down... */
export const SCORE_GOLD_PERCENT = 100;
/** ...up to this many points, so an economy build cannot dominate the leaderboard. */
export const SCORE_GOLD_CAP = 100;
