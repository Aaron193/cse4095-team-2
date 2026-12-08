// The day's modifiers (task O3-C1): each one's name and effect, on the Today screen and in
// combat. Nothing is drawn on a day without modifiers.
import { MODIFIERS } from '@daily-delve/shared';
import './ModifierList.css';

export interface ModifierListProps {
  modifiers: readonly string[];
  /** `compact` puts the effect in a tooltip and a screen-reader line (combat). */
  variant?: 'full' | 'compact';
}

export function ModifierList({ modifiers, variant = 'full' }: ModifierListProps) {
  if (modifiers.length === 0) return null;
  return (
    <ul className={`modifiers modifiers--${variant}`} aria-label="Today's modifiers">
      {modifiers.map((id) => {
        const modifier = MODIFIERS[id];
        const name = modifier?.name ?? id;
        const text = modifier?.text ?? '';
        return (
          <li key={id} className="modifier" title={variant === 'compact' ? text : undefined}>
            <span className="modifier__name">{name}</span>
            {variant === 'full' ? (
              <span className="modifier__text">{text}</span>
            ) : (
              <span className="visually-hidden">: {text}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
