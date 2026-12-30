import type { ClothingItem, ColorName, Piece, Subcategory } from '../types';
import { hexToLab } from './color';

/** Kinds that can stand in for one another. */
const ALIKE: Subcategory[][] = [
  ['knit', 'sweatshirt', 'cardigan'], ['tshirt', 'polo', 'tank'], ['shirt', 'polo'], ['trousers', 'jeans'], ['joggers', 'trousers'],
  ['loafers', 'formalShoes'], ['jacket', 'overshirt', 'leather'], ['blazer', 'coat'], ['shirt', 'overshirt'], ['knit', 'vest'],
];
/** Colours that pass for each other. In dark cloth the shades lie close together, so the name has to count as well. */
const NEAR: ColorName[][] = [['black', 'gray'], ['black', 'navy'], ['gray', 'white'], ['white', 'beige'], ['beige', 'brown'], ['brown', 'burgundy'], ['burgundy', 'red'], ['blue', 'navy'], ['blue', 'lightblue'], ['olive', 'green'], ['olive', 'brown']];
const nameGap = (a: ColorName, b?: ColorName) => (a === b ? 0 : b && NEAR.some((g) => g.includes(a) && g.includes(b)) ? 8 : 26);

/** Up to here a piece passes for the one in the picture. */
export const CLOSE = 32;

function typeGap(piece: Piece, item: ClothingItem) {
  if (item.subcategory === piece.subcategory) return 0;
  if (ALIKE.some((g) => g.includes(piece.subcategory) && g.includes(item.subcategory!))) return 14;
  // A belt is never an answer to a watch.
  return item.category === piece.category && piece.category !== 'accessory' ? 30 : undefined;
}

function colorGap(hex: string, item: ClothingItem) {
  if (!item.colors.length) return 40;
  const [L, a, b] = hexToLab(hex);
  return Math.min(...item.colors.map((c, n) => {
    const [l, p, q] = hexToLab(c.hex);
    // Light and shade differ between photos more than the hue does.
    return Math.hypot((L - l) * 0.6, a - p, b - q) + (n ? 12 : 0);
  }));
}

/** The clothes most like a piece in a picture, closest first. The smaller the gap, the more alike. */
export const closest = (piece: Piece, items: ClothingItem[]) => items
  .flatMap((item) => { const type = typeGap(piece, item); return type === undefined ? [] : [{ item, gap: type + colorGap(piece.hex, item) + nameGap(piece.color, item.colors[0]?.name) }]; })
  .sort((a, b) => a.gap - b.gap);

/** What stands in for every piece: the chosen item, or the closest one that is not already used. */
export function dress(pieces: Piece[], items: ClothingItem[]) {
  const used = new Set(pieces.flatMap((p) => (p.itemId ? [p.itemId] : [])));
  return pieces.map((piece) => {
    const list = closest(piece, items);
    let chosen = piece.itemId ? items.find((i) => i.id === piece.itemId) : undefined;
    if (!chosen && piece.itemId !== '') {
      chosen = list.find((m) => m.gap <= CLOSE && !used.has(m.item.id))?.item;
      if (chosen) used.add(chosen.id);
    }
    const near = list.filter((m, n) => n < 6 || m.gap <= CLOSE + 18).slice(0, 10).map((m) => m.item);
    return { piece, chosen, options: chosen && !near.includes(chosen) ? [chosen, ...near] : near, close: list.length > 0 && list[0].gap <= CLOSE };
  });
}
