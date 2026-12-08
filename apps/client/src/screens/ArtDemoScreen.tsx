import { CARDS, ENEMIES } from '@daily-delve/shared';
import { DELVER_PORTRAIT, ENEMY_PORTRAITS } from '../components/art/portraits.ts';
import { Card } from '../components/Card.tsx';
import { TILE } from '../game/map/render.ts';
import { drawSprite, type SpriteName } from '../game/map/sprites.ts';
import './ArtDemoScreen.css';

const MAP_SPRITE_LABELS = {
  player: 'The Delver',
  fight: 'Fight',
  elite: 'Elite',
  shrine: 'Shrine',
  boss: 'Boss',
  merchant: 'Merchant',
  forge: 'Forge',
  slime: 'Slime (roaming)',
  bat: 'Bat (roaming)',
  crate: 'Crate',
} satisfies Record<SpriteName, string>;

const MAP_SPRITES = Object.keys(MAP_SPRITE_LABELS) as SpriteName[];
const COMBAT_SPRITES = [
  { id: 'delver', name: 'The Delver', src: DELVER_PORTRAIT },
  ...Object.values(ENEMIES).map(({ id, name }) => ({ id, name, src: ENEMY_PORTRAITS[id] })),
];

export function ArtDemoScreen() {
  return (
    <div className="art-demo">
      <h1>Art Demo</h1>

      <section aria-labelledby="art-demo-map">
        <h2 id="art-demo-map">Map sprites</h2>
        <div className="art-demo__grid art-demo__map">
          {MAP_SPRITES.map((sprite) => (
            <figure key={sprite}>
              <canvas
                width={TILE}
                height={TILE}
                aria-hidden="true"
                ref={(canvas) => {
                  const context = canvas?.getContext('2d');
                  if (context) drawSprite(context, sprite, 0, 0);
                }}
              />
              <figcaption>{MAP_SPRITE_LABELS[sprite]}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section aria-labelledby="art-demo-combat">
        <h2 id="art-demo-combat">Combat sprites</h2>
        <div className="art-demo__grid art-demo__combat">
          {COMBAT_SPRITES.map(({ id, name, src }) => (
            <figure key={id}>
              <img src={src} alt="" loading="lazy" />
              <figcaption>{name}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section aria-labelledby="art-demo-cards">
        <h2 id="art-demo-cards">Cards</h2>
        <div className="art-demo__grid art-demo__cards">
          {Object.values(CARDS).map((card) => (
            <Card key={card.id} card={card} />
          ))}
        </div>
      </section>
    </div>
  );
}
