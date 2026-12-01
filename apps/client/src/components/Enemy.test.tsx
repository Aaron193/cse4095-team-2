import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fixtureCombat } from '../game/fixtures/index.ts';
import { Enemy } from './Enemy.tsx';

const [archer, slime] = fixtureCombat().enemies;

describe('Enemy', () => {
  it('shows the name, HP, Shield, and the intent with its number', () => {
    render(<Enemy enemy={archer!} index={0} />);
    const enemy = screen.getByRole('region', { name: 'Bone Archer' });
    expect(within(enemy).getByRole('heading', { name: 'Bone Archer' })).toBeInTheDocument();
    expect(within(enemy).getByText('31 / 56')).toBeInTheDocument();
    expect(within(enemy).getByRole('meter', { name: 'Bone Archer HP' })).toHaveAttribute(
      'aria-valuenow',
      '31',
    );
    expect(within(enemy).getByLabelText('Shield 5')).toBeInTheDocument();
    // Attack 6, plus 2 strength, minus 1 Chill (task P3-C6).
    expect(within(enemy).getByText('Attack 7')).toBeInTheDocument();
  });

  it('shows a badge for each status in the fixture, and strength', () => {
    render(<Enemy enemy={archer!} index={0} />);
    for (const badge of ['Burn 2', 'Chill 1', 'Poison 3', 'Strength 2']) {
      expect(screen.getByLabelText(badge)).toBeInTheDocument();
    }
  });

  it('draws no badge for a status at 0 and no Shield at 0', () => {
    render(<Enemy enemy={slime!} index={1} />);
    expect(screen.queryByRole('list', { name: 'Statuses' })).toBeNull();
    expect(screen.queryByLabelText(/^Shield/)).toBeNull();
    expect(screen.getByText('Block 10')).toBeInTheDocument();
  });

  it('names each kind of intent with its number', () => {
    const at = (intentIndex: number, enemy = archer!) => ({ ...enemy, intentIndex });
    const { rerender } = render(<Enemy enemy={at(2)} index={0} />);
    expect(screen.getByText('Attack 12 (4 x3)')).toBeInTheDocument();
    rerender(<Enemy enemy={at(1)} index={0} />);
    expect(screen.getByText('Strength +2')).toBeInTheDocument();
    rerender(<Enemy enemy={at(2, slime!)} index={1} />);
    expect(screen.getByText('Chill 3')).toBeInTheDocument();
  });

  it('is drawn defeated at 0 HP, with no intent and no way to target it', () => {
    render(<Enemy enemy={{ ...archer!, hp: 0 }} index={0} targetable={false} onTarget={vi.fn()} />);
    expect(screen.getByText('Defeated')).toBeInTheDocument();
    expect(screen.queryByText(/^Attack/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  // Task P3-C6: the intent shows what the attack will really deal.
  describe('intent clarity', () => {
    it('a chilled, buffed enemy shows the adjusted total, and the printed number on hover', () => {
      // The fixture archer: Attack 6, strength 2, Chill 1.
      render(<Enemy enemy={archer!} index={0} />);
      const label = screen.getByText('Attack 7');
      expect(label.parentElement).toHaveAttribute(
        'title',
        'What this enemy does next: Attack 6, after its strength and Chill',
      );
    });

    it('a multi-hit attack shows the total and the hit count', () => {
      const buffed = {
        ...archer!,
        intentIndex: 2,
        strength: 4,
        statuses: { ...archer!.statuses, Chill: 2 },
      };
      render(<Enemy enemy={buffed} index={0} />);
      // Attack 3 x3, each hit 3 + 4 - 2 = 5.
      expect(screen.getByText('Attack 15 (5 x3)')).toBeInTheDocument();
    });

    it('Chill never takes a hit below 0', () => {
      const frozen = { ...archer!, strength: 0, statuses: { ...archer!.statuses, Chill: 9 } };
      render(<Enemy enemy={frozen} index={0} />);
      expect(screen.getByText('Attack 0')).toBeInTheDocument();
    });

    it('an enemy with no strength or Chill shows the printed number', () => {
      const plain = { ...archer!, strength: 0, statuses: { Burn: 0, Chill: 0, Poison: 0 } };
      render(<Enemy enemy={plain} index={0} />);
      expect(screen.getByText('Attack 6').parentElement).toHaveAttribute(
        'title',
        'What this enemy does next',
      );
    });
  });

  it('is a button that reports its index while it can be targeted', async () => {
    const onTarget = vi.fn();
    render(<Enemy enemy={slime!} index={1} targetable onTarget={onTarget} />);
    await userEvent.click(screen.getByRole('button', { name: 'Target Gel Slime' }));
    expect(onTarget).toHaveBeenCalledWith(1);
  });
});
