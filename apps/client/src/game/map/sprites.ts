// 8x8 pixel sprites, drawn at 2x onto 16px tiles. Each sprite is 8 rows separated by '/',
// one character per pixel. A dot is transparent and every other character is a palette key.
import type { MapNode } from '@daily-delve/shared';

const PAL: Record<string, string> = {
  k: '#15121c',
  w: '#ffffff',
  h: '#e8c170',
  c: '#8170c5',
  d: '#514176',
  s: '#d5e3ec',
  S: '#7e91ad',
  r: '#df6a68',
  y: '#ffe060',
  Y: '#c89a20',
  v: '#a478cc',
  i: '#9fe8ff',
};

export type SpriteName = 'player' | MapNode['type'];

const ART: Record<SpriteName, string> = {
  // The Delver's purple hood and lantern.
  player: '.ccc..../cccdc.../cdkkc.y./dchhc.yY/.dddd.Y./cccdcyY./.cdcc.../.d.d....',
  // Crossed blades for any ordinary encounter.
  fight: 'ss....ss/.ss..ss./..ssss../...ss.../..S..S../.yY..Yy./.Yy..yY./Y......Y',
  // A silver shield with a red center for an elite encounter.
  elite: '..sSSs../.sSSSSs./.sSrrSs./.sSrrSs./.sSSSSs./..sSSs../...ss.../........',
  // A glowing font for a shrine.
  shrine: '...ii.../..iwwi../...ii.../.YyyyyY./..YyyY../...Yy.../..YyyY../.YYYYYY.',
  // The Hollow King's cracked crown and dark visor.
  boss: '.y.y..y./.YyyyYY./..vkkv../.vkyykv./.vvkkvv./vvvkkvvv/.vv..vv./........',
};

/** The pixels of a sprite as [x, y, color] squares on a 16px tile. */
export function spritePixels(name: SpriteName): [number, number, string][] {
  const pixels: [number, number, string][] = [];
  ART[name].split('/').forEach((row, y) => {
    for (let x = 0; x < 8; x++) {
      const key = row[x];
      if (key === undefined || key === '.') continue;
      pixels.push([x * 2, y * 2, PAL[key] ?? '#ff00ff']);
    }
  });
  return pixels;
}

/** Draws a sprite with its top-left corner at (x, y). */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  name: SpriteName,
  x: number,
  y: number,
): void {
  for (const [dx, dy, color] of spritePixels(name)) {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, 2, 2);
  }
}
