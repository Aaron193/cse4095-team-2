// Task P4-C3: the How to play tab covers the six topics from the demo feedback.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { HOW_TO_PLAY_TOPICS } from '../components/HowToPlay.tsx';
import { HowToPlayScreen } from './HowToPlayScreen.tsx';

describe('HowToPlayScreen', () => {
  it('shows each of the six topics', () => {
    render(
      <MemoryRouter>
        <HowToPlayScreen />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'How to play' })).toBeInTheDocument();
    const titles = [
      'The daily dungeon',
      'Moving and gates',
      'Energy and cards',
      'Enemy intents',
      'Tags and statuses',
      'Score and leaderboard',
    ];
    expect(HOW_TO_PLAY_TOPICS.map((topic) => topic.title)).toEqual(titles);
    for (const title of titles) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    expect(screen.getByText(/Greyed-out cards cost more than you have/)).toBeInTheDocument();
    // TODO.md P4-C3's four topics: turn order, tags and statuses, scoring, official and practice.
    expect(screen.getByText(/^Turn order:/)).toBeInTheDocument();
    expect(screen.getByText(/^Burn:/)).toBeInTheDocument();
    expect(screen.getByText(/^Score comes from/)).toBeInTheDocument();
    expect(screen.getByText(/one official run a day/)).toBeInTheDocument();
    expect(screen.getByText(/Practice runs are unlimited/)).toBeInTheDocument();
  });
});
