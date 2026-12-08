// The forge screen, shown when `state.phase === 'forge'` (task O2-C1): pick two cards from the
// deck, see what they would fuse into, and confirm. It dispatches `fuse` or `leaveForge`.
//
// The UI never computes a game result: the preview is the engine's own fusion (`applyAction` on
// the current state, which never changes it), and Confirm is enabled only when that succeeds.
import { useMemo, useState } from 'react';
import { applyAction, CARDS, RECIPES } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { Card } from '../components/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import './RunPanels.css';

export interface ForgeScreenProps {
  state: RunState;
  /** Left out, the screen is read-only. */
  onAction?: (action: Action) => void;
}

/** What fusing the deck cards at `first` and `second` would give, as the engine decides. */
export function fusionPreview(
  state: RunState,
  first: number,
  second: number,
): { ok: true; cardId: string } | { ok: false; reason: string } {
  try {
    const result = applyAction(state, { type: 'fuse', first, second });
    if (!result.ok) return { ok: false, reason: result.error.message };
    return { ok: true, cardId: result.state.deck[result.state.deck.length - 1] as string };
  } catch {
    return { ok: false, reason: 'The forge is cold.' };
  }
}

const cardName = (id: string) => CARDS[id]?.name ?? id;

export function ForgeScreen({ state, onAction }: ForgeScreenProps) {
  const [picked, setPicked] = useState<number[]>([]);
  const pair = useMemo(
    () => (picked.length === 2 ? ([...picked].sort((a, b) => a - b) as [number, number]) : null),
    [picked],
  );
  const preview = useMemo(
    () => (pair ? fusionPreview(state, pair[0], pair[1]) : null),
    [state, pair],
  );

  const toggle = (index: number) =>
    setPicked((current) =>
      current.includes(index)
        ? current.filter((i) => i !== index)
        : current.length < 2
          ? [...current, index]
          : [current[1] as number, index],
    );

  const result = preview?.ok ? CARDS[preview.cardId] : undefined;

  return (
    <section className="run-panel forge">
      <header className="run-panel__head">
        <h1 className="run-panel__title">The forge</h1>
        <p className="run-panel__sub">Fuse two cards into one, or walk on.</p>
        <p className="run-panel__sub">
          Recipes:{' '}
          {RECIPES.map((r) => `${r.tags[0]} + ${r.tags[1]} → ${cardName(r.result)}`).join('; ')}
        </p>
      </header>

      <ul className="shrine__deck" aria-label="Your deck">
        {state.deck.map((id, index) => (
          <li key={index}>
            <Button
              size="sm"
              variant={picked.includes(index) ? 'primary' : 'secondary'}
              aria-pressed={picked.includes(index)}
              disabled={!onAction}
              onClick={() => toggle(index)}
            >
              {cardName(id)}
            </Button>
          </li>
        ))}
      </ul>

      <div className="forge__preview" aria-live="polite" data-testid="forge-preview">
        {pair === null ? (
          <p className="run-panel__sub">Pick two cards.</p>
        ) : preview?.ok ? (
          <>
            <p>
              {cardName(state.deck[pair[0]] as string)} + {cardName(state.deck[pair[1]] as string)}{' '}
              → <strong>{cardName(preview.cardId)}</strong>
            </p>
            {result ? <Card card={result} /> : null}
          </>
        ) : (
          <p role="alert">{preview?.reason}</p>
        )}
      </div>

      <div className="run-panel__tools">
        <Button
          variant="primary"
          disabled={!onAction || !pair || !preview?.ok}
          onClick={() => pair && onAction?.({ type: 'fuse', first: pair[0], second: pair[1] })}
        >
          Fuse
        </Button>
        <Button
          variant="secondary"
          disabled={!onAction}
          onClick={() => onAction?.({ type: 'leaveForge' })}
        >
          Leave
        </Button>
      </div>
    </section>
  );
}
