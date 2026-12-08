// How to play (task P4-C3, from the demo feedback): six short topics for a first-time player.
// Drawn as the /how-to-play tab and, from the combat screen, as a modal over the fight, so a
// player can check a rule without leaving the run.
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { GLOSSARY } from '../game/glossary.ts';
import { GATE_TAG_CARDS } from '../game/map/moves.ts';
import './HowToPlay.css';

export interface HowToPlayTopic {
  id: string;
  title: string;
  points: readonly string[];
}

/** The six topics, in the order a first run meets them. */
export const HOW_TO_PLAY_TOPICS: readonly HowToPlayTopic[] = [
  {
    id: 'daily',
    title: 'The daily dungeon',
    points: [
      'Everyone gets the same dungeon each day, from the same seed.',
      'You get one official run a day; it goes on the leaderboard.',
      'Practice runs are unlimited and never count.',
    ],
  },
  {
    id: 'moving',
    title: 'Moving and gates',
    points: [
      'Walk the map one tile at a time, with the arrow keys, WASD, or a click on a tile.',
      'Step onto a site to enter it: a fight, a shrine, or the boss.',
      `A gate of one tag opens when your deck holds ${GATE_TAG_CARDS} cards of that tag.`,
    ],
  },
  {
    id: 'energy',
    title: 'Energy and cards',
    points: [
      'Each turn you draw 5 cards and get 3 energy.',
      'A card costs the energy in its top-left gem. Greyed-out cards cost more than you have.',
      'Click a card to play it. A card that needs a target is played on the enemy you click next.',
      'Turn order: your Shield ends and you draw; you play cards and press End Turn; each enemy does what its intent showed; then Burn and Poison tick and new intents appear.',
    ],
  },
  {
    id: 'intents',
    title: 'Enemy intents',
    points: [
      'The badge above each enemy shows what it will do on its next turn.',
      'A sword is an attack, with the damage it will really deal; a shield means it will block.',
      'Plan around it: gain Shield before a big hit, or finish an enemy before it acts.',
    ],
  },
  {
    id: 'tags',
    title: 'Tags and statuses',
    points: [
      'Cards carry a tag: Fire, Frost or Poison. Some cards grow stronger for each card of their tag played this turn; they glow when that bonus is live.',
      `Burn: ${GLOSSARY.Burn}`,
      `Chill: ${GLOSSARY.Chill}`,
      `Poison: ${GLOSSARY.Poison}`,
      `Shatter: ${GLOSSARY.Shatter}`,
    ],
  },
  {
    id: 'score',
    title: 'Score and leaderboard',
    points: [
      'Score comes from sites cleared, a bonus for beating the boss quickly, and combos.',
      'The leaderboard ranks by sites cleared, then score, then fewest turns.',
      'The server replays every official run to check it before it is ranked.',
    ],
  },
];

/** The six topics as sections. `headingLevel` fits them under the page's or dialog's title. */
export function HowToPlayTopics({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <ol className="how-to-play__topics">
      {HOW_TO_PLAY_TOPICS.map((topic, i) => (
        <li key={topic.id} className={`how-to-play__topic how-to-play__topic--${topic.id}`}>
          <span className="how-to-play__number" aria-hidden="true">
            {i + 1}
          </span>
          <section aria-labelledby={`how-to-play-${topic.id}`}>
            <Heading id={`how-to-play-${topic.id}`} className="how-to-play__topic-title">
              {topic.title}
            </Heading>
            <ul className="how-to-play__points">
              {topic.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        </li>
      ))}
    </ol>
  );
}

/**
 * How to play as a modal, closed with its button, Escape, or a click outside it. It is drawn
 * into the page's body: the combat screen is its own stacking context, under the app header.
 */
export function HowToPlayDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="how-to-play-dialog"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="how-to-play how-to-play--dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="how-to-play__head">
          <h2 id={titleId} className="how-to-play__title">
            How to play
          </h2>
          <button
            ref={close}
            type="button"
            className="how-to-play__close"
            aria-label="Close how to play"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <HowToPlayTopics headingLevel={3} />
      </div>
    </div>,
    document.body,
  );
}
