// The merchant screen and the charm bar (task O1-C1): a purchase, a reroll, a disabled
// purchase, and a charm that glows when it triggers. The screen runs on the real engine.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { applyAction, CARDS, CHARMS, createRun } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { describe, expect, it, vi } from 'vitest';
import { CharmBar } from '../components/CharmBar.tsx';
import { charmTriggers } from '../game/charmTriggers.ts';
import { MerchantScreen } from './MerchantScreen.tsx';

const DIRS = [
  ['N', 0, -1],
  ['E', 1, 0],
  ['S', 0, 1],
  ['W', -1, 0],
] as const;

/** A run on a fixed seed standing in its first merchant's shop with `gold`. */
function atMerchant(gold: number, charms: string[] = []): RunState {
  const run = createRun('merchant-screen');
  const merchant = run.dungeon.nodes.find((n) => n.type === 'merchant')!;
  for (const [dir, dx, dy] of DIRS) {
    const x = merchant.x - dx;
    const y = merchant.y - dy;
    if (run.dungeon.tiles[y]?.[x] !== '.') continue;
    if (run.dungeon.nodes.some((n) => n.x === x && n.y === y)) continue;
    const result = applyAction({ ...run, pos: { x, y }, gold, charms }, { type: 'move', dir });
    if (result.ok) return result.state;
  }
  throw new Error('no way into the merchant');
}

/** The screen with a store that applies each action through the engine. */
function Harness({ start, onAction }: { start: RunState; onAction?: (a: Action) => void }) {
  const [state, setState] = useState(start);
  return (
    <MerchantScreen
      state={state}
      onAction={(action) => {
        onAction?.(action);
        const result = applyAction(state, action);
        if (result.ok) setState(result.state);
      }}
    />
  );
}

describe('MerchantScreen', () => {
  it('buys a card: the gold goes down and the card is marked sold', async () => {
    const start = atMerchant(100);
    const item = start.shop!.cards[0]!;
    const name = CARDS[item.id]!.name;
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<Harness start={start} onAction={onAction} />);

    expect(screen.getByTestId('gold')).toHaveTextContent('100 gold');
    await user.click(screen.getByRole('button', { name: `Buy ${name} for ${item.price} gold` }));
    expect(onAction).toHaveBeenCalledWith({ type: 'buyCard', index: 0 });
    expect(screen.getByTestId('gold')).toHaveTextContent(`${100 - item.price} gold`);
    const sold = screen.getByRole('button', { name: `Buy ${name} for ${item.price} gold` });
    expect(sold).toBeDisabled();
    expect(sold).toHaveTextContent('Sold');
  });

  it('buys a charm, which then shows on the charm bar', async () => {
    const start = atMerchant(100);
    const item = start.shop!.charms[0]!;
    const name = CHARMS[item.id]!.name;
    const user = userEvent.setup();
    render(<Harness start={start} />);
    await user.click(screen.getByRole('button', { name: `Buy ${name} for ${item.price} gold` }));
    const bar = screen.getByRole('list', { name: 'Charms' });
    expect(within(bar).getByText(name)).toBeInTheDocument();
  });

  it('rerolls for the cost shown, which then rises', async () => {
    const start = atMerchant(100);
    const user = userEvent.setup();
    render(<Harness start={start} />);
    await user.click(screen.getByRole('button', { name: 'Reroll for 2 gold' }));
    expect(screen.getByTestId('gold')).toHaveTextContent('98 gold');
    expect(screen.getByRole('button', { name: 'Reroll for 3 gold' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Reroll for 3 gold' }));
    await user.click(screen.getByRole('button', { name: 'Reroll for 4 gold' }));
    expect(screen.getByRole('button', { name: 'No rerolls left' })).toBeDisabled();
  });

  it('disables a purchase the player cannot afford, and the reroll too', () => {
    const start = atMerchant(0);
    render(<Harness start={start} />);
    for (const item of start.shop!.cards) {
      const name = CARDS[item.id]!.name;
      expect(
        screen.getByRole('button', { name: `Buy ${name} for ${item.price} gold` }),
      ).toBeDisabled();
    }
    expect(screen.getByRole('button', { name: 'Reroll for 2 gold' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Leave' })).toBeEnabled();
  });

  it('disables a charm already held', () => {
    const held = atMerchant(100).shop!.charms[0]!;
    render(<Harness start={atMerchant(100, [held.id])} />);
    const name = CHARMS[held.id]!.name;
    expect(
      screen.getByRole('button', { name: `Buy ${name} for ${held.price} gold` }),
    ).toBeDisabled();
  });

  it('leaves', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<Harness start={atMerchant(0)} onAction={onAction} />);
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onAction).toHaveBeenCalledWith({ type: 'leaveShop' });
  });
});

describe('CharmBar', () => {
  it('names each charm with its effect and drawback, and marks the glowing ones', () => {
    render(<CharmBar charms={['magpie-ring', 'quick-fuse']} glowing={['quick-fuse']} />);
    const items = within(screen.getByRole('list', { name: 'Charms' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Magpie Ring');
    expect(items[0]).toHaveTextContent(`Drawback: ${CHARMS['magpie-ring']!.drawback}`);
    expect(items[0]).not.toHaveAttribute('data-glowing');
    expect(items[1]).toHaveAttribute('data-glowing', 'true');
  });

  it('glows a charm whose hook the last action set off', () => {
    const start = atMerchant(100, ['hagglers-tongue', 'heavy-heart']);
    const after = applyAction(start, { type: 'rerollShop' });
    if (!after.ok) throw new Error('reroll refused');
    expect(charmTriggers(start, { type: 'rerollShop' }, after.state)).toEqual(['hagglers-tongue']);
  });
});
