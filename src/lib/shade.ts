import type { ClothingItem, ColorEdit, ColorName, ItemColor } from '../types';
import { hexToLab, SWATCH } from './color';
import { recolor } from './recolor';

export interface Shade { id: string; hex: string; names: [en: string, he: string] }
const s = (id: string, hex: string, en: string, he: string): Shade => ({ id, hex, names: [en, he] });

/** The second level of colour: every main colour with the shades it is worn in. */
export const SHADES: Record<ColorName, Shade[]> = {
  black: [s('jet', '#131314', 'Jet black', 'שחור עמוק'), s('washed-black', '#3a3a3d', 'Washed black', 'שחור דהוי'), s('warm-black', '#2c231e', 'Warm black', 'שחור חם')],
  gray: [s('light-gray', '#b9babc', 'Light gray', 'אפור בהיר'), s('mid-gray', '#838487', 'Mid gray', 'אפור בינוני'), s('greige', '#a39c92', 'Greige', "אפור בז'"), s('slate', '#6d7883', 'Slate', 'אפור כחלחל'), s('charcoal', '#434447', 'Charcoal', 'פחם')],
  white: [s('pure-white', '#f6f6f7', 'Pure white', 'לבן נקי'), s('off-white', '#e9e7e2', 'Off-white', 'שבור לבן'), s('cream', '#eee5d3', 'Cream', 'שמנת'), s('cool-white', '#d8dce6', 'Cool white', 'לבן קר')],
  beige: [s('ivory', '#ebe1cf', 'Ivory', 'שנהב'), s('sand', '#d2c0a3', 'Sand', 'חול'), s('stone', '#c2bcae', 'Stone', 'אבן'), s('dark-beige', '#b39b7c', 'Dark beige', "בז' כהה")],
  brown: [s('camel', '#a8794c', 'Camel', 'קאמל'), s('cognac', '#8a4b2a', 'Cognac', 'קוניאק'), s('taupe', '#766a5e', 'Taupe', 'טאופ'), s('chocolate', '#4f3428', 'Chocolate', 'שוקולד'), s('espresso', '#33251f', 'Espresso', 'אספרסו')],
  burgundy: [s('wine', '#6a1a2c', 'Wine', 'יין'), s('oxblood', '#47151a', 'Oxblood', 'בורדו כהה'), s('berry', '#7a2848', 'Berry', 'פירות יער')],
  red: [s('bright-red', '#d3202a', 'Bright red', 'אדום עז'), s('cherry', '#a5101f', 'Cherry', 'דובדבן'), s('brick', '#9c3b28', 'Brick', 'לבנה'), s('coral', '#e4604f', 'Coral', 'אלמוג')],
  pink: [s('blush', '#ecd0cb', 'Blush', 'ורוד עדין'), s('dusty-pink', '#c6969a', 'Dusty pink', 'ורוד עתיק'), s('salmon', '#eb9f8b', 'Salmon', 'סלמון'), s('hot-pink', '#e0468c', 'Hot pink', 'פוקסיה')],
  orange: [s('apricot', '#eeb079', 'Apricot', 'אפרסק'), s('bright-orange', '#ec7420', 'Bright orange', 'כתום עז'), s('burnt-orange', '#bd5418', 'Burnt orange', 'כתום שרוף'), s('amber', '#cc8c3f', 'Amber', 'ענבר')],
  yellow: [s('butter', '#f1e5b0', 'Butter', 'חמאה'), s('lemon', '#f2dc3e', 'Lemon', 'לימון'), s('golden', '#edb02c', 'Golden', 'צהוב זהוב'), s('mustard', '#c99a25', 'Mustard', 'חרדל')],
  olive: [s('khaki', '#9a9468', 'Khaki', 'חאקי'), s('olive-green', '#6b6a3c', 'Olive green', 'ירוק זית'), s('army', '#45452b', 'Army', 'ירוק צבאי')],
  green: [s('mint', '#b5dcc6', 'Mint', 'מנטה'), s('sage', '#9db09c', 'Sage', 'מרווה'), s('emerald', '#0f7a4c', 'Emerald', 'אזמרגד'), s('teal', '#23706a', 'Teal', 'טורקיז כהה'), s('forest', '#1d3a29', 'Forest', 'ירוק יער')],
  lightblue: [s('ice', '#d2e0ef', 'Ice blue', 'תכלת קרח'), s('sky', '#9fc4ee', 'Sky blue', 'תכלת שמיים'), s('dusty-blue', '#8fa9b8', 'Dusty blue', 'תכלת מעושן')],
  blue: [s('royal', '#2250b8', 'Royal blue', 'כחול רויאל'), s('denim', '#4b6186', 'Denim', "כחול ג'ינס"), s('steel', '#4c5b6b', 'Steel blue', 'כחול פלדה'), s('cornflower', '#6f8fd0', 'Cornflower', 'כחול בהיר')],
  navy: [s('classic-navy', '#1f2746', 'Classic navy', 'נייבי'), s('midnight', '#12162b', 'Midnight', 'כחול לילה'), s('marine', '#122d78', 'Marine', 'כחול ימי'), s('ink', '#2d3441', 'Ink', 'כחול דיו')],
  purple: [s('lilac', '#cdb6de', 'Lilac', 'לילך'), s('lavender', '#9c88c6', 'Lavender', 'לבנדר'), s('violet', '#6b3fa6', 'Violet', 'סגול עז'), s('eggplant', '#43234c', 'Eggplant', 'חציל'), s('mauve', '#6a5a6d', 'Smoky purple', 'סגול מעושן')],
};
const ALL = new Map(Object.values(SHADES).flat().map((x) => [x.id, x]));
export const isShade = (id: unknown): id is string => typeof id === 'string' && ALL.has(id);
export const shadeById = (id: string) => ALL.get(id);

/** A colour picked by name has a stand-in for its value, which another choice may replace. */
export const standIn = (name: ColorName, hex: string) => hex === SWATCH[name] || SHADES[name].some((x) => x.hex === hex);

/** The cloth after a correction in the colour editor, free of the folds and light the photo has. */
function corrected(e: ColorEdit) {
  if (!e.from || !e.to) return undefined;
  const n = parseInt(e.from.slice(1), 16);
  const px = new Uint8ClampedArray([n >> 16, (n >> 8) & 255, n & 255, 255]);
  recolor(px, { ...e, contrast: 0 });
  return '#' + [...px.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** How much lightness and tint count. Light in the photo changes how bright a white looks, while a trace of yellow makes it another white. */
const WEIGHT: Partial<Record<ColorName, [light: number, tint: number]>> = { white: [0.3, 1.5], gray: [0.8, 1.7], black: [0.5, 1.5] };
const gap = (p: string, q: string, name?: ColorName) => {
  const [light, tint] = (name && WEIGHT[name]) ?? [0.8, 1];
  const [a, b] = [hexToLab(p), hexToLab(q)];
  return Math.hypot((a[0] - b[0]) * light, (a[1] - b[1]) * tint, (a[2] - b[2]) * tint);
};

/** The shade of one of an item's colours, the main one unless told otherwise: as chosen by hand, or the closest one to its real colour. */
export function shadeOf(item: Pick<ClothingItem, 'colors' | 'shade' | 'edit'>, n = 0): Shade | undefined {
  const color = item.colors[n];
  if (!color) return undefined;
  const list = SHADES[color.name];
  const id = color.shade ?? (n ? undefined : item.shade);
  const chosen = list.find((x) => x.id === id);
  if (chosen) return chosen;
  if (color.hex === SWATCH[color.name]) return undefined;
  const real = item.edit && corrected(item.edit);
  // The correction was of one cloth. It counts for the colour it is near.
  const hex = real && gap(real, color.hex) < 14 ? real : color.hex;
  return list.reduce((best, x) => (gap(x.hex, hex, color.name) < gap(best.hex, hex, color.name) ? x : best));
}

/** A colour with a shade chosen by hand. */
export const withShade = (color: ItemColor, shade: Shade): ItemColor => ({ ...color, shade: shade.id, hex: standIn(color.name, color.hex) ? shade.hex : color.hex });
