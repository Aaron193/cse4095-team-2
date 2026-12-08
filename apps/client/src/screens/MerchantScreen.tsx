// The merchant screen, shown when `state.phase === 'shop'` (task O1-C1): the stock with prices,
// a reroll with its cost, and Leave. It dispatches buyCard, buyCharm, rerollShop, and leaveShop.
//
// The UI never computes a game result: a purchase or a reroll is offered only when
// `legalActions` lists it, and the reroll's cost is the engine's own (`nextRerollCost`).
import { useMemo } from 'react';
import { CARDS, CHARMS, legalActions, nextRerollCost } from '@daily-delve/shared';
import type { Action, RunState, ShopItem } from '@daily-delve/shared';
import { Card } from '../components/Card.tsx';
import { CharmBar } from '../components/CharmBar.tsx';
import { DeckButton } from '../components/DeckViewer.tsx';
import { Button } from '../components/ui/Button.tsx';
import './RunPanels.css';

export interface MerchantScreenProps {
  state: RunState;
  /** Left out, the screen is read-only. */
  onAction?: (action: Action) => void;
  /** Charms that just triggered, for the charm bar's glow. */
  glowing?: readonly string[];
}

function priceLabel(item: ShopItem): string {
  return item.sold ? 'Sold' : `${item.price} gold`;
}

export function MerchantScreen({ state, onAction, glowing }: MerchantScreenProps) {
  const legal = useMemo(() => legalActions(state), [state]);
  const allowed = (match: (a: Action) => boolean) => Boolean(onAction) && legal.some(match);
  const shop = state.shop;
  if (!shop) return null;
  const rerollCost = nextRerollCost(state);
  const canReroll = allowed((a) => a.type === 'rerollShop');

  return (
    <section className="run-panel merchant">
      <header className="run-panel__head">
        <h1 className="run-panel__title">The merchant</h1>
        <p className="run-panel__sub">
          HP {state.hp} / {state.maxHp} · <span data-testid="gold">{state.gold} gold</span>
        </p>
        <CharmBar charms={state.charms} glowing={glowing} />
        <div className="run-panel__tools">
          <DeckButton deck={state.deck} />
        </div>
      </header>

      <h2 className="merchant__heading">Cards</h2>
      <ul className="reward__offers" aria-label="Cards for sale">
        {shop.cards.map((item, index) => {
          const card = CARDS[item.id];
          const name = card?.name ?? item.id;
          const ok = allowed((a) => a.type === 'buyCard' && a.index === index);
          return (
            <li key={`${shop.rerolls}-${index}`} className="reward__offer">
              {card ? <Card card={card} /> : null}
              <Button
                variant="primary"
                disabled={!ok}
                aria-label={`Buy ${name} for ${item.price} gold`}
                onClick={() => onAction?.({ type: 'buyCard', index })}
              >
                {priceLabel(item)}
              </Button>
            </li>
          );
        })}
      </ul>

      <h2 className="merchant__heading">Charms</h2>
      <ul className="merchant__charms" aria-label="Charms for sale">
        {shop.charms.map((item, index) => {
          const charm = CHARMS[item.id];
          const name = charm?.name ?? item.id;
          const ok = allowed((a) => a.type === 'buyCharm' && a.index === index);
          const held = state.charms.includes(item.id);
          return (
            <li key={`${shop.rerolls}-${index}`} className="merchant__charm">
              <h3>{name}</h3>
              <p>{charm?.text}</p>
              <p className="run-panel__sub">Drawback: {charm?.drawback}</p>
              {held ? <p className="run-panel__sub">Already held</p> : null}
              <Button
                variant="primary"
                disabled={!ok}
                aria-label={`Buy ${name} for ${item.price} gold`}
                onClick={() => onAction?.({ type: 'buyCharm', index })}
              >
                {priceLabel(item)}
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="run-panel__tools">
        <Button
          disabled={!canReroll}
          onClick={() => onAction?.({ type: 'rerollShop' })}
          aria-label={rerollCost === null ? 'No rerolls left' : `Reroll for ${rerollCost} gold`}
        >
          {rerollCost === null ? 'No rerolls left' : `Reroll (${rerollCost} gold)`}
        </Button>
        <Button
          variant="secondary"
          disabled={!onAction}
          onClick={() => onAction?.({ type: 'leaveShop' })}
        >
          Leave
        </Button>
      </div>
    </section>
  );
}
