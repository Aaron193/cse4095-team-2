// The forge screen (task O2-C1): a fusion, and a pair with no recipe.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRun } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it, vi } from 'vitest';
import { ForgeScreen } from './ForgeScreen.tsx';

/** A run standing on its forge, with a small deck: Fire, Fire, Frost, Poison, Fire, Frost. */
function atForge(): RunState {
  const run = createRun('forge-screen');
  const forge = run.dungeon.nodes.find((n) => n.type === 'forge')!;
  return {
    ...run,
    phase: 'forge',
    pos: { x: forge.x, y: forge.y },
    deck: ['kip', 'pyra', 'nix', 'vex', 'sera', 'bryn'],
  };
}

describe('ForgeScreen', () => {
  it('previews a fusion and confirms it', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<ForgeScreen state={atForge()} onAction={onAction} />);

    expect(screen.getByRole('button', { name: 'Fuse' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Nix, the Icebreaker' }));
    await user.click(screen.getByRole('button', { name: 'Kip, the Matchstick Kid' }));

    const preview = screen.getByTestId('forge-preview');
    expect(preview).toHaveTextContent('→ Steam Burst');
    expect(screen.getByRole('article', { name: 'Steam Burst' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fuse' }));
    // Deck order, whatever order the cards were picked in.
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ type: 'fuse', first: 0, second: 2 });
  });

  it('refuses a pair with no recipe', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<ForgeScreen state={atForge()} onAction={onAction} />);
    await user.click(screen.getByRole('button', { name: 'Kip, the Matchstick Kid' }));
    await user.click(screen.getByRole('button', { name: 'Pyra, the Ember Witch' }));

    expect(screen.getByRole('alert')).toHaveTextContent('No recipe fuses those two cards');
    expect(screen.getByRole('button', { name: 'Fuse' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ type: 'leaveForge' });
  });

  it('lists the recipes', () => {
    render(<ForgeScreen state={atForge()} />);
    expect(screen.getByText(/Fire \+ Frost → Steam Burst/)).toBeInTheDocument();
  });
});
