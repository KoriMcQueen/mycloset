import type { ClothingItem, Placed, Subcategory } from '../types';
import { itemTitle } from '../i18n';
import { TINY } from '../lib/photos';
import { Photo, useNear } from './parts';
import { useRef } from 'react';

/** The board is 400 x 500. */
export const BOARD = { w: 400, h: 500 };
export interface Spot { item: ClothingItem; x: number; y: number; w: number; h: number }

/** Largest size of small things, so a watch never looks as big as a shirt. */
const SIZE: Partial<Record<Subcategory, [number, number]>> = {
  watch: [72, 104], belt: [118, 58], sunglasses: [108, 46], tie: [44, 158], hat: [104, 84], scarf: [92, 130],
};
const JEWELRY: [number, number] = [92, 100];
const BAG: [number, number] = [136, 128];
/** Outer layers go beside the shirt they are worn over. */
const isOver = (i: ClothingItem) => i.category === 'outerwear' || i.subcategory === 'cardigan' || i.subcategory === 'vest' || i.subcategory === 'sweatshirt' || i.subcategory === 'knit' || i.subcategory === 'tank';

const smallSize = (i: ClothingItem) => (i.category === 'bag' ? BAG : (i.subcategory && SIZE[i.subcategory]) || JEWELRY);
/** The box a piece fills on the free board at its usual size. */
export const boxOf = (i: ClothingItem): [number, number] =>
  i.category === 'top' || i.category === 'outerwear' ? [184, 196] : i.category === 'dress' ? [196, 400] : i.category === 'bottom' ? [184, 236] : i.category === 'shoes' ? [152, 100] : smallSize(i);

/** Where pieces start on the free board: the automatic arrangement. */
export const placeAll = (items: ClothingItem[]): Placed[] =>
  layFlat(items).map(({ item, x, y, w, h }, z) => { const [bw, bh] = boxOf(item); return { itemId: item.id, x: x + w / 2, y: y + h / 2, scale: Math.min(w / bw, h / bh), rotation: 0, z }; });

/** Lays an outfit out like clothes on a table: garments large on the left, small things on the right, nothing overlapping. */
export function layFlat(items: ClothingItem[]): Spot[] {
  const of = (...c: ClothingItem['category'][]) => items.filter((i) => c.includes(i.category));
  const tops = of('top', 'outerwear').sort((a, b) => +isOver(a) - +isOver(b));
  const lower = of('bottom', 'dress');
  const shoes = of('shoes');
  const small = items.filter((i) => !tops.includes(i) && !lower.includes(i) && !shoes.includes(i));
  const spots: Spot[] = [];
  const put = (item: ClothingItem, x: number, y: number, w: number, h: number) => spots.push({ item, x, y, w, h });

  // A dress or overalls take the whole left side, with everything else on the right.
  const whole = lower.some((i) => i.category === 'dress');
  const left = whole ? lower : [...tops.slice(0, 1), ...lower];
  const right = whole ? tops : tops.slice(1);
  const each = 476 / Math.max(1, left.length);
  left.forEach((i, n) => put(i, 12, 12 + n * each, 206, each - 8));

  let from = 14;
  const share = Math.min(196, 330 / Math.max(1, right.length));
  for (const i of right) { put(i, 226, from, 164, share - 6); from += share; }
  let to = 488;
  for (const i of shoes) { to -= 100; put(i, 232, to, 154, 94); }

  const [w, h] = [166, to - from - 8];
  if (small.length && h > 0) {
    const natural = smallSize;
    // The number of columns that lets the things stay largest.
    const fit = (cols: number) => {
      const [cw, ch] = [w / cols, h / Math.ceil(small.length / cols)];
      return small.reduce((s, i) => { const [a, b] = natural(i); return s + Math.min(1, (cw - 6) / a, (ch - 6) / b); }, 0);
    };
    const cols = [1, 2, 3].reduce((a, b) => (fit(b) > fit(a) + 0.01 ? b : a));
    const rows = Math.ceil(small.length / cols);
    small.forEach((i, n) => {
      const row = Math.floor(n / cols);
      const inRow = Math.min(cols, small.length - row * cols);
      const [cw, ch] = [w / inRow, h / rows];
      const [a, b] = natural(i);
      const [iw, ih] = [Math.min(a, cw - 6), Math.min(b, ch - 6)];
      put(i, 226 + (n % cols) * cw + (cw - iw) / 2, from + 4 + row * ch + (ch - ih) / 2, iw, ih);
    });
  }
  return spots;
}

/** Where every piece lies: as the person placed them, or by the automatic arrangement. */
export function spotsOf(items: ClothingItem[], layout?: Placed[]): (Spot & { turn?: number })[] {
  if (!layout || !items.every((i) => layout.some((p) => p.itemId === i.id))) return layFlat(items);
  return [...layout].sort((a, b) => a.z - b.z).flatMap((p) => {
    const item = items.find((i) => i.id === p.itemId);
    if (!item) return [];
    const [w, h] = boxOf(item).map((n) => n * p.scale);
    return [{ item, w, h, x: p.x - w / 2, y: p.y - h / 2, turn: p.rotation }];
  });
}

/** The pieces of an outfit side by side, without the figure. */
export function FlatLook({ items, layout, onOpen, small = false, className = '' }: { items: ClothingItem[]; layout?: Placed[]; /** For grids: light photos, loaded only near the screen. */ small?: boolean; onOpen?: (item: ClothingItem) => void; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const near = useNear(box, small);
  const spots = spotsOf(items, layout);
  return (
    <span ref={box} className={`grid place-items-center [container-type:size] ${className}`}>
      <span data-board className="relative block aspect-[4/5] w-[min(100cqw,80cqh)]" dir="ltr">
        {(!small || near) && spots.map(({ item, x, y, w, h, turn }) => {
          const style = { left: `${(x / BOARD.w) * 100}%`, top: `${(y / BOARD.h) * 100}%`, width: `${(w / BOARD.w) * 100}%`, height: `${(h / BOARD.h) * 100}%`, rotate: turn ? `${turn}deg` : undefined };
          // Large views use the full photo, small ones the thumbnail.
          const photo = <Photo id={small ? item.thumbId && TINY + item.thumbId : onOpen ? item.imageId ?? item.thumbId : item.thumbId} alt="" className="block size-full" />;
          return onOpen
            ? <button key={item.id} type="button" aria-label={[item.brand, itemTitle(item)].filter(Boolean).join(' ')} onClick={() => onOpen(item)} style={style} className="absolute transition-transform active:opacity-70">{photo}</button>
            : <span key={item.id} style={style} className="absolute">{photo}</span>;
        })}
      </span>
    </span>
  );
}
