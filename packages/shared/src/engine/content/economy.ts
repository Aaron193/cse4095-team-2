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

// The charm shop (tasks O1-A2 and O1-A4).
/** Cards a merchant stocks. */
export const SHOP_CARDS = 3;
/** Charms a merchant stocks. */
export const SHOP_CHARMS = 2;
/** Base gold price of a card at a merchant, by rarity. */
export const CARD_PRICE_COMMON = 8;
export const CARD_PRICE_RARE = 14;
/** The cost of each reroll at one merchant, in order: 2, then 3, then 4, then no more. */
export const REROLL_COSTS: readonly number[] = [2, 3, 4];
