// Painted figures for the combat screen: each enemy by id, and the player's Delver. Each is
// a WebP with a transparent background, trimmed to the figure. Enemies face left, toward
// the player; the Delver faces right.
import boneArcher from '../../assets/enemies/bone-archer.webp';
import caveBat from '../../assets/enemies/cave-bat.webp';
import cinderImp from '../../assets/enemies/cinder-imp.webp';
import frenziedGhoul from '../../assets/enemies/frenzied-ghoul.webp';
import frostKnight from '../../assets/enemies/frost-knight.webp';
import gelSlime from '../../assets/enemies/gel-slime.webp';
import hollowKing from '../../assets/enemies/hollow-king.webp';
import mireHulk from '../../assets/enemies/mire-hulk.webp';
import rotSpider from '../../assets/enemies/rot-spider.webp';
import stoneWarden from '../../assets/enemies/stone-warden.webp';
import delver from '../../assets/delver.webp';

export const ENEMY_PORTRAITS: Record<string, string> = {
  'bone-archer': boneArcher,
  'cave-bat': caveBat,
  'cinder-imp': cinderImp,
  'frenzied-ghoul': frenziedGhoul,
  'frost-knight': frostKnight,
  'gel-slime': gelSlime,
  'hollow-king': hollowKing,
  'mire-hulk': mireHulk,
  'rot-spider': rotSpider,
  'stone-warden': stoneWarden,
};

export const DELVER_PORTRAIT: string = delver;
