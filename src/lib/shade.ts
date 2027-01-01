import type { ClothingItem, ColorEdit, ColorName, ItemColor } from '../types';
import { hexToLab, SWATCH } from './color';
import { recolor } from './recolor';

export interface Shade { id: string; hex: string; names: [en: string, he: string] }
const s = (id: string, hex: string, en: string, he: string): Shade => ({ id, hex, names: [en, he] });

/** The second level of colour: every main colour with the shades it is worn in. */
export const SHADES: Record<ColorName, Shade[]> = {
  black: [s('washed-black', '#3a3a3d', 'Washed black', 'שחור דהוי'), s('warm-black', '#2c231e', 'Warm black', 'שחור חם'), s('blue-black', '#161a26', 'Blue-black', 'שחור כחלחל'), s('jet', '#131314', 'Jet black', 'שחור עמוק')],
  gray: [s('silver', '#cfd0d3', 'Silver', 'כסף'), s('light-gray', '#b9babc', 'Light gray', 'אפור בהיר'), s('greige', '#a39c92', 'Greige', "אפור בז'"), s('mid-gray', '#838487', 'Mid gray', 'אפור בינוני'), s('slate', '#6d7883', 'Slate', 'אפור כחלחל'), s('graphite', '#5e5f63', 'Graphite', 'גרפיט'), s('charcoal', '#434447', 'Charcoal', 'פחם')],
  white: [s('pure-white', '#f6f6f7', 'Pure white', 'לבן נקי'), s('off-white', '#e9e7e2', 'Off-white', 'שבור לבן'), s('cream', '#eee5d3', 'Cream', 'שמנת'), s('ecru', '#e5dec9', 'Ecru', 'אקרו'), s('cool-white', '#d8dce6', 'Cool white', 'לבן קר')],
  beige: [s('ivory', '#ebe1cf', 'Ivory', 'שנהב'), s('champagne', '#e9d6b0', 'Champagne', 'שמפניה'), s('nude', '#dcc0aa', 'Nude', 'ניוד'), s('sand', '#d2c0a3', 'Sand', 'חול'), s('stone', '#c2bcae', 'Stone', 'אבן'), s('dark-beige', '#b39b7c', 'Dark beige', "בז' כהה")],
  brown: [s('tan', '#b38f6c', 'Tan', 'חום בהיר'), s('camel', '#a8794c', 'Camel', 'קאמל'), s('caramel', '#b06f35', 'Caramel', 'קרמל'), s('taupe', '#766a5e', 'Taupe', 'טאופ'), s('cognac', '#8a4b2a', 'Cognac', 'קוניאק'), s('mocha', '#6b4f41', 'Mocha', 'מוקה'), s('rust', '#7d3a1e', 'Rust', 'חלודה'), s('chocolate', '#4f3428', 'Chocolate', 'שוקולד'), s('espresso', '#33251f', 'Espresso', 'אספרסו')],
  burgundy: [s('berry', '#7a2848', 'Berry', 'פירות יער'), s('wine', '#6a1a2c', 'Wine', 'יין'), s('dark-plum', '#4f2034', 'Dark plum', 'שזיף כהה'), s('bordeaux', '#5a101f', 'Bordeaux', 'בורדו'), s('oxblood', '#47151a', 'Oxblood', 'בורדו כהה')],
  red: [s('coral', '#e4604f', 'Coral', 'אלמוג'), s('scarlet', '#e2321d', 'Scarlet', 'ארגמן'), s('bright-red', '#d3202a', 'Bright red', 'אדום עז'), s('brick', '#9c3b28', 'Brick', 'לבנה'), s('cherry', '#a5101f', 'Cherry', 'דובדבן'), s('crimson', '#8c0f1b', 'Crimson', 'אדום עמוק')],
  pink: [s('blush', '#ecd0cb', 'Blush', 'ורוד עדין'), s('bubblegum', '#f3a8c6', 'Bubblegum', 'ורוד מסטיק'), s('salmon', '#eb9f8b', 'Salmon', 'סלמון'), s('dusty-pink', '#c6969a', 'Dusty pink', 'ורוד עתיק'), s('rose', '#d77f90', 'Rose', 'רוז'), s('hot-pink', '#e0468c', 'Hot pink', 'פוקסיה'), s('magenta', '#b92c70', 'Magenta', "מג'נטה")],
  orange: [s('peach', '#f4c5a2', 'Peach', 'אפרסק בהיר'), s('apricot', '#eeb079', 'Apricot', 'אפרסק'), s('tangerine', '#f28c2b', 'Tangerine', 'קלמנטינה'), s('amber', '#cc8c3f', 'Amber', 'ענבר'), s('bright-orange', '#ec7420', 'Bright orange', 'כתום עז'), s('terracotta', '#b9603d', 'Terracotta', 'טרקוטה'), s('burnt-orange', '#bd5418', 'Burnt orange', 'כתום שרוף')],
  yellow: [s('pastel-yellow', '#f6eec9', 'Pastel yellow', 'צהוב פסטל'), s('butter', '#f1e5b0', 'Butter', 'חמאה'), s('neon-yellow', '#e4f13a', 'Neon yellow', 'צהוב ניאון'), s('lemon', '#f2dc3e', 'Lemon', 'לימון'), s('golden', '#edb02c', 'Golden', 'צהוב זהוב'), s('mustard', '#c99a25', 'Mustard', 'חרדל'), s('ochre', '#b5852a', 'Ochre', 'אוכרה')],
  olive: [s('khaki', '#9a9468', 'Khaki', 'חאקי'), s('sage-olive', '#83876a', 'Dusty olive', 'זית מעושן'), s('olive-green', '#6b6a3c', 'Olive green', 'ירוק זית'), s('moss', '#585e30', 'Moss', 'טחב'), s('army', '#45452b', 'Army', 'ירוק צבאי')],
  green: [s('mint', '#b5dcc6', 'Mint', 'מנטה'), s('pistachio', '#bbd197', 'Pistachio', 'פיסטוק'), s('lime', '#9fcf3c', 'Lime', 'ליים'), s('sage', '#9db09c', 'Sage', 'מרווה'), s('grass', '#3f9a49', 'Grass', 'ירוק דשא'), s('teal', '#23706a', 'Blue-green', 'ירוק כחלחל'), s('emerald', '#0f7a4c', 'Emerald', 'אזמרגד'), s('bottle', '#12432d', 'Bottle green', 'ירוק בקבוק'), s('forest', '#1d3a29', 'Forest', 'ירוק יער')],
  cyan: [s('aqua', '#93dce0', 'Aqua', 'אקווה'), s('seafoam', '#a8d3cd', 'Seafoam', 'קצף ים'), s('bright-cyan', '#1fc6dc', 'Bright cyan', 'ציאן'), s('dusty-teal', '#6f9fa3', 'Dusty teal', 'טורקיז מעושן'), s('turquoise', '#2cb3ab', 'Turquoise', 'טורקיז'), s('deep-teal', '#137a80', 'Teal', 'טיל'), s('petrol', '#10505c', 'Petrol', 'פטרול')],
  lightblue: [s('ice', '#d2e0ef', 'Ice blue', 'תכלת קרח'), s('baby-blue', '#bfdcf7', 'Baby blue', 'תכלת בייבי'), s('powder', '#b4c6d4', 'Powder blue', 'תכלת פודרה'), s('sky', '#9fc4ee', 'Sky blue', 'תכלת שמיים'), s('periwinkle', '#a7b2e4', 'Periwinkle', 'תכלת סגלגל'), s('dusty-blue', '#8fa9b8', 'Dusty blue', 'תכלת מעושן')],
  blue: [s('washed-denim', '#7f93ad', 'Washed denim', "ג'ינס משופשף"), s('cornflower', '#6f8fd0', 'Cornflower', 'כחול בהיר'), s('azure', '#2f86d8', 'Azure', 'כחול תכול'), s('denim', '#4b6186', 'Denim', "כחול ג'ינס"), s('steel', '#4c5b6b', 'Steel blue', 'כחול פלדה'), s('royal', '#2250b8', 'Royal blue', 'כחול רויאל'), s('indigo', '#3b3f88', 'Indigo', 'אינדיגו'), s('cobalt', '#1c46a2', 'Cobalt', 'קובלט')],
  navy: [s('dark-denim', '#27354f', 'Dark denim', "ג'ינס כהה"), s('ink', '#2d3441', 'Ink', 'כחול דיו'), s('marine', '#122d78', 'Marine', 'כחול ימי'), s('classic-navy', '#1f2746', 'Classic navy', 'נייבי'), s('midnight', '#12162b', 'Midnight', 'כחול לילה')],
  purple: [s('lilac', '#cdb6de', 'Lilac', 'לילך'), s('lavender', '#9c88c6', 'Lavender', 'לבנדר'), s('orchid', '#b265b9', 'Orchid', 'סחלב'), s('mauve', '#6a5a6d', 'Smoky purple', 'סגול מעושן'), s('violet', '#6b3fa6', 'Violet', 'סגול עז'), s('plum', '#6e2d64', 'Plum', 'שזיף'), s('grape', '#553079', 'Grape', 'ענבים'), s('eggplant', '#43234c', 'Eggplant', 'חציל')],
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

/** Whether a real colour could also go by this name, as on the border of blue and cyan. */
export const fits = (name: ColorName, hex: string) => SHADES[name].some((x) => gap(x.hex, hex, name) < 18);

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
