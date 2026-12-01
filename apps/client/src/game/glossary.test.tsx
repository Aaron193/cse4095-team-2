// Keyword tooltips (task P3-C3): each of the six terms is explained where it appears.
import { CARDS } from '@daily-delve/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card } from '../components/Card.tsx';
import { StatusBadges } from '../components/StatusBadges.tsx';
import { GLOSSARY } from './glossary.ts';
import type { GlossaryTerm } from './glossary.ts';

const TERMS: GlossaryTerm[] = ['Burn', 'Chill', 'Poison', 'Shatter', 'Exhaust', 'Shield'];

describe('GLOSSARY', () => {
  it.each(TERMS)('explains %s in one sentence', (term) => {
    const text = GLOSSARY[term];
    expect(text.trim()).not.toBe('');
    expect(text.endsWith('.')).toBe(true);
    expect(text.slice(0, -1)).not.toMatch(/[.!?]\s/);
  });

  it('matches R3 on the points players need', () => {
    expect(GLOSSARY.Burn).toMatch(/end of the turn.*Shield absorbs.*halves/);
    expect(GLOSSARY.Poison).toMatch(/ignoring Shield.*falls by 1/);
    expect(GLOSSARY.Chill).toMatch(/attack hit.*less damage.*falls by 1/);
    expect(GLOSSARY.Shatter).toMatch(/all Chill.*each stack/);
    expect(GLOSSARY.Exhaust).toMatch(/rest of the fight/);
    expect(GLOSSARY.Shield).toMatch(/before HP/);
  });
});

describe('tooltips', () => {
  it.each(['Burn', 'Chill', 'Poison'] as const)('the %s status badge explains it', (status) => {
    render(<StatusBadges statuses={{ Burn: 0, Chill: 0, Poison: 0, [status]: 3 }} />);
    expect(screen.getByLabelText(`${status} 3`)).toHaveAttribute(
      'title',
      `${status} 3: ${GLOSSARY[status]}`,
    );
  });

  it.each([
    ['Burn', 'pyra'],
    ['Chill', 'bryn'],
    ['Poison', 'bog-witch'],
    ['Shatter', 'nix'],
    ['Exhaust', 'sera'],
    ['Shield', 'halvard'],
  ] as const)('%s in card text (%s) explains it', (term, cardId) => {
    render(<Card card={CARDS[cardId]!} />);
    const word = screen.getByTitle(GLOSSARY[term]);
    expect(word).toHaveTextContent(term);
  });

  it('explains every one of the six terms somewhere on the cards and badges', () => {
    render(
      <>
        <StatusBadges statuses={{ Burn: 1, Chill: 1, Poison: 1 }} />
        {Object.values(CARDS).map((card) => (
          <Card key={card.id} card={card} />
        ))}
      </>,
    );
    for (const term of TERMS) {
      const explained = [
        ...screen.queryAllByTitle(GLOSSARY[term]),
        ...screen.queryAllByTitle(new RegExp(`^${term} \\d+: `)),
      ];
      expect(explained.length, term).toBeGreaterThan(0);
    }
  });
});
