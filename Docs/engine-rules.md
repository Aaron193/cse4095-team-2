# Engine rules, version 1.0.0

This is how the engine in `packages/shared/src/engine` plays a run, as frozen at
`ENGINE_VERSION = '1.0.0'` (task P3-A7). TODO.md, Reference R3 is the spec; this file
writes down the exact order of operations the code follows, including the cases R3 leaves
open. Every number named in `CAPITALS` lives in `content/balance.ts` or `content/layout.ts`.

Any change to the behavior described here, or to the cards and enemies, bumps
`ENGINE_VERSION` and regenerates the replay fixtures in the same pull request (R2 rule 10).

## Determinism

- The engine reads no clock, no `Math.random`, and nothing outside its folder (R2).
- Every number is an integer. Percentages are `Math.floor(value * percent / 100)`.
- All randomness comes from `createRng(seed, stream)`. Each system has its own stream:
  `map` (the grid, sites, and gates), `encounters:<nodeId>`, `rewards:<nodeId>`, and
  `shuffle:<nodeId>` (the deck in that fight). One choice never moves another system's dice.
- `applyAction` never changes its input; it copies the state and returns the copy.
- `simulate(seed, actions)` replays a run from scratch. The server uses it to verify every
  submitted run, so the browser and the server always agree on the result.

## The run

- A run starts on the start tile with `PLAYER_MAX_HP` (60) HP and the 10-card starter deck
  (one each of the first ten cards in `cards.ts`).
- The phase is one of `map`, `combat`, `reward`, `shrine`, or `ended`. Each phase accepts
  only its own actions; anything else is `ILLEGAL_ACTION`. After the run ends every action is
  `RUN_ENDED`. A run has at most `MAX_ACTIONS` (2000) actions.
- The run is won when the boss is defeated and lost when the player's HP reaches 0 or a
  fight reaches `FIGHT_TURN_CAP` turns.

## The dungeon

- A 33 by 19 grid: a 4 by 3 block of rooms joined by one-tile doorways. Tiles are wall `#`,
  floor `.`, or a gate: brambles `B` (Fire), water `~` (Frost), bars `R` (Poison).
- The start and the boss are in opposite corner rooms. The boss stands in its room's only
  doorway. With every gate closed the boss can be reached, and every such route crosses at
  least `MIN_ROUTE_FIGHTS` (4) fight sites standing in doorways.
- Sites: 1 boss, 6 to 9 fights, 1 or 2 elites, 2 or 3 shrines. Every elite and at least one
  shrine is in a side room or behind a gate. Sites are numbered `n0`, `n1`, ... in reading
  order.
- Each fight draws one encounter from the normal pool, each elite from the elite pool (only
  elite-tier enemies), and the boss from the boss pool, on that site's `encounters` stream.
- Each fight and elite has three reward cards drawn on its `rewards` stream. An elite's offer
  always includes at least one rare.

## Moving

1. `move` steps one tile N, E, S, or W. The grid edge and walls refuse the move.
2. A closed gate opens, at no cost, when the deck holds at least `GATE_TAG_CARDS` (4) cards
   with its tag (a card with two tags counts for both). Otherwise the move is refused. An
   opened gate is floor for the rest of the run.
3. Stepping onto an uncleared fight, elite, or boss site starts its fight. Stepping onto an
   uncleared shrine opens the shrine. A cleared site is plain floor.

## A fight

**Start of the fight.** The run's deck is shuffled into the draw pile on the
`shuffle:<nodeId>` stream. Each enemy starts at full HP, with no statuses, showing the first
intent of its cycle, and with Shield equal to its `startShield` trait (capped at
`SHIELD_CAP`), or 0. The player starts with no Shield, statuses, or powers. Then turn 1
starts.

**1. Start of turn.**

1. The turn counter goes up by 1 (for the fight and for the run's `turns`).
2. The cards-played-by-tag counts reset to 0.
3. The player's Shield expires (unless `SHIELD_PERSISTS`).
4. Each `turnStart` power triggers its effect, in the order the powers were played. These
   effects have no target and no card, so they get no power bonus. If one wins the fight, the
   turn stops here.
5. The player draws `HAND_SIZE` (5) cards, stopping at `MAX_HAND` (10). An empty draw pile
   is refilled by shuffling the discard pile; if both are empty, drawing stops.
6. Energy is set to `ENERGY_PER_TURN` (3).

**2. Player phase.** The player plays any number of cards, then ends the turn. Playing a card:

1. It is refused if the hand index is wrong, the card costs more than the energy left, or the
   target is missing, out of range, or already dead. A card takes a target exactly when one
   of its effects is aimed at a single enemy (`target: 'enemy'` or Shatter). A card that takes
   no target is refused if one is given.
2. The card leaves the hand and its cost is paid.
3. Its effects resolve in the listed order. If the fight ends during an effect, the remaining
   effects do not resolve.
4. Each of its tags adds 1 to the cards-played-by-tag counts.
5. A Power goes to no pile and is gone for the rest of the fight. A card with Exhaust goes to
   the exhaust pile. Anything else goes to the discard pile.

**3. Enemy phase.** Each living enemy, in index order, loses its Shield (unless
`SHIELD_PERSISTS`) and then carries out the intent it was showing:

- `attack`: `hits` times, deal `damage + strength − its Chill` (not below 0) to the player.
- `block`: gain that much Shield, up to `SHIELD_CAP`.
- `buff`: gain that much strength (no cap).
- `debuff`: give the player that status, up to `STATUS_CAP`.

**4. End of turn.**

1. The hand goes to the discard pile.
2. Statuses tick on the player, then on each living enemy in index order: Burn deals its
   stacks as damage that Shield absorbs, then halves (rounded down); Poison takes its stacks
   from HP ignoring Shield, then falls by 1; Chill falls by 1.
3. For each living enemy, in index order: each `enrage` trait adds its strength when the
   fight's turn number is a multiple of its `everyTurns`; then the enemy shows its next
   intent. An enemy that entered phase 2 during step 2 keeps showing its first phase 2 intent.
4. If this was turn `FIGHT_TURN_CAP` (40), the run is lost. Otherwise the next turn starts.

**Winning and losing.** The fight is won the moment every enemy is at 0 HP. The run is lost
the moment the player is at 0 HP, even if the last enemy died in the same step. Shield,
statuses, and powers end with the fight; HP carries over.

## Effects

| Effect        | What it does                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `damage`      | `hits` times (default 1), hit the chosen enemy or every living enemy with the damage below.                                                                      |
| `shield`      | The player gains that much Shield, up to `SHIELD_CAP` (99).                                                                                                      |
| `draw`        | Draw that many cards, stopping at `MAX_HAND`.                                                                                                                    |
| `energy`      | Gain that much energy, up to `ENERGY_CAP` (9).                                                                                                                   |
| `applyStatus` | Add that status to the chosen enemy, every living enemy, or the player, up to `STATUS_CAP` (30). An enemy `immune` to the status does not get it.                |
| `shatter`     | Remove all Chill from the chosen enemy and deal `perStack` damage for each stack removed, as one hit that Shield absorbs. The player's Chill does not reduce it. |
| `power`       | Add the power to the player for the rest of the fight.                                                                                                           |

**Damage of one hit**, in the order of R2 rule 7 (all in `calc.ts`):

1. the card's base amount,
2. plus the tag bonus: `perTagPlayed.bonus` × cards with that tag played earlier this turn,
3. plus the power bonus: the sum of every `damageBonus` power whose tag the card has,
4. minus the player's Chill,
5. then the floor of 0,
6. then the target's Shield absorbs what it can, and the rest comes off HP.

The damage is worked out once per effect, so every hit and every target of one effect take
the same number.

## Powers

- `turnStart`: its effect resolves at step 1.4 of every later turn of the fight.
- `damageBonus`: adds `amount` to every hit of every card with its tag.
- Two copies of a power both apply: two `turnStart` powers trigger twice, two `damageBonus`
  powers add together.

## Enemy traits and phases

- `immune`: the enemy never gets that status.
- `startShield`: the enemy starts the fight with that much Shield. Like any Shield it expires
  when the enemy acts, so it guards the player's first turn only.
- `enrage`: at the end of every `everyTurns`-th turn the enemy gains `strength`.
- `phase2`: after any damage, a living enemy whose HP is at or below `atOrBelowHpPercent` of
  its max HP (rounded down) enters phase 2 if it has not already. It switches to the phase 2
  intent cycle at its first intent. This happens once per fight; healing does not undo it.

## After a fight

- Winning a fight or an elite adds 1 to `nodesCleared` and offers that site's three reward
  cards. `pickReward` with an offer index adds that card to the deck; `null` skips. Then the
  run returns to the map.
- Winning the boss fight ends the run as `won` and sets `nodesCleared` to the number of sites,
  so every won run ranks above every lost one.

## Shrines

- `heal` restores `SHRINE_HEAL_PERCENT` (30) percent of max HP, rounded down, not above max.
- `remove` takes one card out of the deck; refused when the deck has `MIN_DECK_SIZE` (5)
  cards or fewer.
- Either choice clears the shrine and adds 1 to `nodesCleared`.

## Score

```
score = SCORE_PER_NODE × nodesCleared
      + (won ? SCORE_CLEAR_BONUS + max(0, SCORE_SPEED_BASE − SCORE_SPEED_PER_TURN × turns) : 0)
      + min(SCORE_STYLE_CAP, SCORE_PER_COMBO × comboTriggers)
```

`turns` counts every player turn started in the run. A combo trigger is one damage effect
whose tag bonus is above 0, or one Shatter that removes at least one Chill. Power bonuses are
not combo triggers.

## Content at 1.0.0

- 28 cards: 9 Fire, 9 Frost, 9 Poison, and Ysra (Fire and Frost); 22 common and 6 rare;
  three Powers (Ignis, Glacia, Morrow), one for each tag; three Shatter cards.
- 6 normal enemies, 3 elites (Stone Warden: `startShield`; Mire Hulk: `immune` Poison;
  Frenzied Ghoul: `enrage`), and 1 boss (The Hollow King, phase 2 at 50 percent).
- Balance at freeze (`npm run bot:stats -w packages/shared`, 200 seeds): the greedy bot wins
  24 percent of runs, the random bot 0 percent.
