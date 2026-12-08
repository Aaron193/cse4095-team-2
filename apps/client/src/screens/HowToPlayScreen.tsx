// The How to play tab at /how-to-play (task P4-C3, from the demo feedback). Open to everyone,
// logged in or not; linked from the header, the Today screen, and the combat screen.
import { ButtonLink } from '../components/ui/ButtonLink.tsx';
import { HowToPlayTopics } from '../components/HowToPlay.tsx';
import { ROUTES } from '../routes.ts';

export function HowToPlayScreen() {
  return (
    <article className="how-to-play" aria-labelledby="how-to-play-title">
      <header className="how-to-play__head">
        <h1 id="how-to-play-title" className="how-to-play__title">
          How to play
        </h1>
      </header>
      <p className="how-to-play__intro">
        Clear as many sites of today&apos;s dungeon as you can, then beat the boss. Here is
        everything a first run needs.
      </p>
      <HowToPlayTopics />
      <nav className="how-to-play__links" aria-label="Start playing">
        <ButtonLink to={ROUTES.home} variant="primary">
          Today&apos;s dungeon
        </ButtonLink>
        <ButtonLink to={ROUTES.leaderboard} variant="ghost">
          Leaderboard
        </ButtonLink>
      </nav>
    </article>
  );
}
