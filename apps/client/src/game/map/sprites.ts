// 8x8 pixel sprites, drawn at 2x onto 16px tiles. Each sprite is 8 rows separated by '/',
// one character per pixel. A dot is transparent and every other character is a palette key.
// Tasks O1-A2, O2-A1, and O6-A2 add the merchant, forge, roamer, and crate sprites.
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
  I: '#4aa0d0',
  p: '#8a5fb8',
  P: '#5a3a80',
  m: '#8a6a3a',
  M: '#5d4526',
};

export type SpriteName = 'player' | MapNode['type'] | 'slime' | 'bat' | 'crate';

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
  // A bulging coin purse for a merchant (task O1-A2).
  merchant: '...kk.../..kyyk../...yy.../.yyyyyy./yyyYYyyy/yyYyyYyy/yyyYYyyy/.YYYYYY.',
  // An anvil with a spark for a forge (task O2-A1).
  forge: '....y.../...yry../....y.../.SSSSSS./SssssssS/..SssS../.SSSSSS./SSSSSSSS',
  // Task O6-A2: the roamers and the crate.
  slime: '......../......../..iiii../.iiiiii./iwkiiwki/iiiiiiii/IiiiiiiI/.IIIIII.',
  bat: '......../p......p/pp.pp.pp/pppppppp/pPrpprPp/.PppppP./..p..p../........',
  crate: 'MMMMMMMM/MmmMMmmM/MmMmmMmM/MMmmmmMM/MMmmmmMM/MmMmmMmM/MmmMMmmM/MMMMMMMM',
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
