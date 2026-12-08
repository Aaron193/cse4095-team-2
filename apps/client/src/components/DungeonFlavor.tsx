// The day's dungeon name and theme line (task O4-C1), on the Today screen and the leaderboard
// header. The server sends the model's answer or the fixed fallback; both are drawn the same.
import type { DungeonFlavor as Flavor } from '@daily-delve/shared';
import './DungeonFlavor.css';

export interface DungeonFlavorProps {
  flavor: Flavor;
}

export function DungeonFlavor({ flavor }: DungeonFlavorProps) {
  return (
    <div className="flavor" data-testid="dungeon-flavor">
      <p className="flavor__name">{flavor.name}</p>
      <p className="flavor__theme">{flavor.theme}</p>
    </div>
  );
}
