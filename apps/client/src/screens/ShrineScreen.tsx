// The shrine screen, shown when `state.phase === 'shrine'` (task P2-C6; Docs/screens.md, Shrine):
// Heal, showing the amount, or Remove a card chosen from the deck. It dispatches `shrine`.
//
// The UI never computes a game result: the heal amount is read from what the engine's own heal
// would do (`applyAction` on the current state, which never changes it), and whether Remove is
// allowed comes from `legalActions` (it is refused at the minimum deck size).
import { useMemo, useState } from 'react';
import { applyAction, CARDS, legalActions } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { DeckButton } from '../components/DeckViewer.tsx';
import { Button } from '../components/ui/Button.tsx';
import './RunPanels.css';

export type ShrineChoice = { choice: 'heal' } | { choice: 'remove'; deckIndex: number };

export interface ShrineScreenProps {
  state: RunState;
  /** Left out, the screen is read-only. */
  onChoose?: (choice: ShrineChoice) => void;
}

/** The HP the shrine's heal would restore, as the engine computes it. */
export function healAmount(state: RunState): number {
  try {
    const result = applyAction(state, { type: 'shrine', choice: 'heal' });
    return result.ok ? result.state.hp - state.hp : 0;
  } catch {
    return 0; // not standing on a shrine: nothing the player can do here heals
  }
}

export function ShrineScreen({ state, onChoose }: ShrineScreenProps) {
  const [choosing, setChoosing] = useState(false);
  const heal = useMemo(() => healAmount(state), [state]);
  const canRemove = useMemo(
    () => legalActions(state).some((a) => a.type === 'shrine' && a.choice === 'remove'),
    [state],
  );

  return (
    <section className="run-panel shrine">
      <header className="run-panel__head">
        <h1 className="run-panel__title">A quiet shrine</h1>
        <p className="run-panel__sub">
          HP {state.hp} / {state.maxHp}
        </p>
        <div className="run-panel__tools">
          <DeckButton deck={state.deck} />
        </div>
      </header>

      {choosing ? (
        <div className="shrine__remove">
          <h2>Pick the card to remove</h2>
          <ul className="shrine__deck" aria-label="Your deck">
            {state.deck.map((id, deckIndex) => (
              <li key={deckIndex}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!onChoose}
                  onClick={() => onChoose?.({ choice: 'remove', deckIndex })}
                >
                  {CARDS[id]?.name ?? id}
                </Button>
              </li>
            ))}
          </ul>
          <Button variant="ghost" onClick={() => setChoosing(false)}>
            Back
          </Button>
        </div>
      ) : (
        <div className="shrine__choices">
          <article className="shrine__choice" aria-labelledby="shrine-rest">
            <h2 id="shrine-rest">Rest</h2>
            <p>Heal {heal} HP</p>
            <p className="run-panel__sub">
              ({state.hp} → {state.hp + heal})
            </p>
            <Button
              variant="primary"
              disabled={!onChoose}
              onClick={() => onChoose?.({ choice: 'heal' })}
            >
              Heal
            </Button>
          </article>
          <article className="shrine__choice" aria-labelledby="shrine-let-go">
            <h2 id="shrine-let-go">Let go</h2>
            <p>Remove one card from your deck</p>
            {canRemove ? null : (
              <p className="run-panel__sub">Your deck is already as small as it can be.</p>
            )}
            <Button disabled={!onChoose || !canRemove} onClick={() => setChoosing(true)}>
              Remove a card
            </Button>
          </article>
        </div>
      )}
    </section>
  );
}
