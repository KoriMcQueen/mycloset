import { expect, test } from 'vitest';
import type { ClothingItem } from '../types';
import { layFlat } from './FlatLook';

const item = (category: string, subcategory: string, n = 0) => ({ id: `${subcategory}${n}`, category, subcategory }) as ClothingItem;

test.each([
  ['one top', [item('top', 'tshirt'), item('bottom', 'jeans'), item('shoes', 'sneakers')]],
  ['many small things', [item('top', 'tshirt'), item('outerwear', 'jacket'), item('bottom', 'jeans'), item('shoes', 'sneakers'), item('bag', 'crossbody'), item('accessory', 'watch'), item('accessory', 'belt'), item('accessory', 'jewelry'), item('accessory', 'jewelry', 1), item('accessory', 'sunglasses')]],
  ['three layers', [item('top', 'tshirt'), item('top', 'knit'), item('outerwear', 'coat'), item('bottom', 'jeans'), item('shoes', 'sneakers'), item('accessory', 'watch')]],
  ['overalls', [item('dress', 'jumpsuit'), item('top', 'tshirt'), item('shoes', 'sneakers')]],
])('%s: every piece is on the board and none overlap', (_, items) => {
  const spots = layFlat(items);
  expect(spots).toHaveLength(items.length);
  for (const [n, a] of spots.entries()) {
    expect(Math.min(a.x, a.y, a.w - 20, a.h - 20, 400 - a.x - a.w, 500 - a.y - a.h)).toBeGreaterThanOrEqual(0);
    for (const b of spots.slice(n + 1)) expect(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01).toBe(true);
  }
});
