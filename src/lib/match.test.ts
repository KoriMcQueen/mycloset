import { expect, it } from 'vitest';
import type { ClothingItem, Piece } from '../types';
import { closest, dress } from './match';

const item = (id: string, category: string, subcategory: string, hex: string, name: string) => ({ id, category, subcategory, colors: [{ hex, name, ratio: 1 }] }) as unknown as ClothingItem;
const piece = (category: string, subcategory: string, hex: string, color: string, more = {}) => ({ id: subcategory, x: 0, y: 0, category, subcategory, hex, color, ...more }) as unknown as Piece;
const closet = [
  item('navy knit', 'top', 'knit', '#1b2238', 'navy'), item('green knit', 'top', 'knit', '#24402f', 'green'), item('green tee', 'top', 'tshirt', '#24402f', 'green'),
  item('watch', 'accessory', 'watch', '#3a2018', 'brown'), item('white shirt', 'top', 'shirt', '#f4f4f2', 'white'),
];

it('prefers the same kind in the same colour', () => {
  expect(closest(piece('top', 'knit', '#1f3b2a', 'green'), closet)[0].item.id).toBe('green knit');
});
it('never offers one accessory for another', () => {
  expect(closest(piece('accessory', 'belt', '#3a2018', 'brown'), closet)).toEqual([]);
});
it('does not put the same item on twice', () => {
  const p = piece('top', 'knit', '#1f3b2a', 'green');
  const ids = dress([p, { ...p, id: 'again' }], closet).map((r) => r.chosen?.id);
  expect(ids[0]).toBe('green knit');
  expect(ids[1]).not.toBe('green knit');
});
it('keeps what was chosen, and what was left out', () => {
  const p = piece('top', 'knit', '#1f3b2a', 'green');
  expect(dress([{ ...p, itemId: 'navy knit' }], closet)[0].chosen?.id).toBe('navy knit');
  expect(dress([{ ...p, itemId: '' }], closet)[0].chosen).toBeUndefined();
});
it('does not pass black off as dark green', () => {
  const black = item('black knit', 'top', 'knit', '#141414', 'black');
  expect(dress([piece('top', 'knit', '#1f3326', 'green')], [black])[0].close).toBe(false);
});
it('admits when nothing is close', () => {
  const [row] = dress([piece('top', 'shirt', '#c01818', 'red')], closet);
  expect([row.close, row.chosen]).toEqual([false, undefined]);
});
