// The charm bar (task O1-C1): the run's charms, under the HP display, each naming its effect and
// drawback. A charm glows while it is in `glowing` (the ones that just triggered).
import { CHARMS } from '@daily-delve/shared';
import './CharmBar.css';

export interface CharmBarProps {
  charms: readonly string[];
  /** Charm ids that just triggered. */
  glowing?: readonly string[];
}

export function CharmBar({ charms, glowing = [] }: CharmBarProps) {
  if (charms.length === 0) return null;
  return (
    <ul className="charm-bar" aria-label="Charms">
      {charms.map((id) => {
        const charm = CHARMS[id];
        const name = charm?.name ?? id;
        const glow = glowing.includes(id);
        return (
          <li
            key={id}
            className={glow ? 'charm charm--glow' : 'charm'}
            title={charm ? `${charm.text} ${charm.drawback}` : name}
            data-glowing={glow ? 'true' : undefined}
          >
            <span className="charm__gem" aria-hidden="true" />
            <span className="charm__name">{name}</span>
            {charm ? (
              <span className="visually-hidden">
                {' '}
                {charm.text} Drawback: {charm.drawback}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
