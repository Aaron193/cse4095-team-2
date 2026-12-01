// The reward screen, shown when `state.phase === 'reward'` (task P2-C4; Docs/screens.md, Reward
// and deck): the three offered cards, each with a Take button, and Skip. It dispatches
// `pickReward`; the engine adds the card and returns the run to the map.
import { CARDS } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { Card } from '../components/Card.tsx';
import { DeckButton } from '../components/DeckViewer.tsx';
import { Button } from '../components/ui/Button.tsx';
import './RunPanels.css';

export interface RewardScreenProps {
  state: RunState;
  /** An offer index, or null to skip. Left out, the screen is read-only. */
  onPick?: (choice: number | null) => void;
}

export function RewardScreen({ state, onPick }: RewardScreenProps) {
  const offers = state.rewardOffers ?? [];
  return (
    <section className="run-panel reward">
      <header className="run-panel__head">
        <h1 className="run-panel__title">Choose a card</h1>
        <p className="run-panel__sub">
          Victory! HP {state.hp} / {state.maxHp}. Add one card to your deck, or skip.
        </p>
        <div className="run-panel__tools">
          <DeckButton deck={state.deck} />
        </div>
      </header>

      {offers.length === 0 ? (
        <p className="run-panel__sub" role="status">
          No cards are on offer here.
        </p>
      ) : null}
      <ul className="reward__offers" aria-label="Offered cards">
        {offers.map((id, index) => {
          const card = CARDS[id];
          const name = card?.name ?? id;
          return (
            <li key={index} className="reward__offer">
              {card ? <Card card={card} /> : null}
              <Button
                variant="primary"
                onClick={onPick ? () => onPick(index) : undefined}
                disabled={!onPick}
                aria-label={`Take ${name}`}
              >
                Take
              </Button>
              <span className="visually-hidden">{name}</span>
            </li>
          );
        })}
      </ul>

      <Button onClick={onPick ? () => onPick(null) : undefined} disabled={!onPick}>
        Skip
      </Button>
    </section>
  );
}
