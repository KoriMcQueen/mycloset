import { expect, it } from 'vitest';
import type { ClothingItem, ItemColor } from '../types';
import { clothsOf, othersFor, paletteFor } from './palette';

const photo = (...parts: [number, number, number, number][]) => new Uint8ClampedArray(parts.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat()));
const names = (c: ItemColor[]) => c.map((x) => x.name);
const shoe = clothsOf(photo([235, 235, 232, 400], [205, 205, 203, 150], [28, 32, 52, 300], [100, 145, 205, 150]));

it('sees the cloths and not the folds', () => {
  expect(names(shoe)).toEqual(['white', 'navy', 'blue']);
  expect(names(clothsOf(photo([240, 240, 240, 500], [175, 175, 176, 200])))).toEqual(['white']);
  expect(names(clothsOf(photo([180, 20, 30, 500], [110, 10, 20, 200])))).toEqual(['red']);
});
it('keeps the main colour and adds the others', () => {
  expect(names(othersFor({ name: 'white', hex: '#e8e8e6', ratio: 1 }, shoe))).toEqual(['navy', 'blue']);
  expect(names(othersFor({ name: 'white', hex: '#e8e8e6', ratio: 1 }, shoe, 2))).toEqual(['navy']);
});
it('takes a main colour corrected by name for the largest cloth', () => {
  expect(names(othersFor({ name: 'beige', hex: '#d8c7a9', ratio: 1 }, shoe))).toEqual(['navy', 'blue']);
});
it('gives jewellery one colour', () => {
  expect(paletteFor({ subcategory: 'jewelry', colors: [{ name: 'gray', hex: '#a4a4a2', ratio: 1 }] } as unknown as ClothingItem, shoe)).toHaveLength(1);
});
