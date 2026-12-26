import { expect, test } from 'vitest';
import { newItem } from '../src/db';
import { cleanItem, cleanLog, cleanOutfit } from '../src/lib/backup';
import { hexToLab, labToRgb, rgbToLab } from '../src/lib/color';
import { NO_EDIT, recolor } from '../src/lib/recolor';
import { scoreLook, shuffleSlots, suggestLooks } from '../src/lib/suggest';
import { vibeOf } from '../src/lib/vibe';
import type { Category, Subcategory } from '../src/types';

const make = (category: Category, subcategory: Subcategory, hex = '#222222', over = {}) =>
  newItem({ category, subcategory, colors: [{ hex, name: 'black', ratio: 1 }], ...over });
const px = (...rgb: number[]) => new Uint8ClampedArray([...rgb, 255]);

test('Lab converts back to the same colour', () => {
  for (const rgb of [[0, 0, 0], [255, 255, 255], [92, 21, 36], [47, 95, 168], [230, 180, 60]]) labToRgb(rgbToLab(rgb[0], rgb[1], rgb[2])).forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1));
});

test('matching a real colour moves that colour and leaves a distant print alone', () => {
  const edit = { ...NO_EDIT, from: '#5c1524', to: '#7a2038' };
  const cloth = px(0x5c, 0x15, 0x24);
  recolor(cloth, edit);
  expect(Math.abs(cloth[0] - 0x7a)).toBeLessThanOrEqual(2);
  const print = px(40, 180, 90);
  recolor(print, edit);
  expect([...print]).toEqual([40, 180, 90, 255]);
});

test('sliders push the right way and transparent pixels stay', () => {
  const warm = px(128, 128, 128);
  recolor(warm, { ...NO_EDIT, warmth: 60 });
  expect(warm[0]).toBeGreaterThan(warm[2]);
  const bright = px(100, 100, 100);
  recolor(bright, { ...NO_EDIT, brightness: 50 });
  expect(bright[0]).toBeGreaterThan(100);
  const clear = new Uint8ClampedArray([9, 9, 9, 0]);
  recolor(clear, { ...NO_EDIT, brightness: 50 });
  expect([...clear]).toEqual([9, 9, 9, 0]);
});

test('descriptions follow the clothes', () => {
  const [shirt, trousers, loafers] = [make('top', 'shirt', '#f4f4f4'), make('bottom', 'trousers', '#77736c'), make('shoes', 'loafers')];
  expect(vibeOf([shirt, trousers, loafers])).toBe('business_casual');
  expect(vibeOf([make('top', 'shirt'), make('outerwear', 'jacket'), make('bottom', 'trousers'), loafers])).toBe('elegant_evening');
  expect(vibeOf([shirt, trousers, loafers, make('accessory', 'tie')])).toBe('business_formal');
  expect(vibeOf([make('top', 'tshirt'), make('bottom', 'shorts')])).toBe('easy_summer');
  expect(vibeOf([])).toBe('everyday_street');
});

test('a matching level of dress scores higher', () => {
  const [trousers, loafers] = [make('bottom', 'trousers'), make('shoes', 'loafers')];
  expect(scoreLook([make('top', 'shirt', '#ffffff'), trousers, loafers])).toBeGreaterThan(scoreLook([make('top', 'tank', '#ffffff'), trousers, loafers]));
});

test('shuffle keeps pinned pieces and never repeats one', () => {
  const tops = ['#111111', '#eeeeee', '#445566'].map((c) => make('top', 'tshirt', c));
  for (let n = 0; n < 20; n++) {
    const look = shuffleSlots([tops, tops], [tops[1], undefined]);
    expect(look[0]).toBe(tops[1]);
    expect(look[1]?.id).not.toBe(tops[1].id);
  }
});

test('suggestions skip laundry, the wrong season and known outfits', () => {
  const summer = make('top', 'tshirt', '#fff000', { seasons: ['summer'] });
  const dirty = make('top', 'shirt', '#ffffff', { manualLaundry: true });
  const good = make('top', 'knit', '#dddddd', { seasons: ['winter'] });
  const bottom = make('bottom', 'jeans');
  const looks = suggestLooks([summer, dirty, good, bottom], { season: 'winter' });
  expect(looks.map((l) => l.map((i) => i.id))).toEqual([[good.id, bottom.id]]);
  expect(suggestLooks([good, bottom], { season: 'winter', known: [[bottom.id, good.id]] })).toEqual([]);
  expect(suggestLooks([good], { season: 'winter' })).toEqual([]);
});

test('imported edits, layouts and days are checked', () => {
  const item = cleanItem({ category: 'top', edit: { brightness: 900, warmth: 20, turn: 45, from: 'url(x)' } }, 0);
  expect(item.edit).toMatchObject({ brightness: 0, warmth: 20, turn: 0, from: undefined });
  const outfit = cleanOutfit({ id: 'a', itemIds: ['x'], vibe: 'nope', layout: [{ itemId: 'x', x: 10, y: 20, scale: 1, rotation: 0, z: 1 }, { itemId: 'y', x: -4000 }] });
  expect(outfit?.vibe).toBeUndefined();
  expect(outfit?.layout).toHaveLength(1);
  expect(cleanLog({ id: 'a', wornOn: 'today', itemIds: ['x'] })).toBeUndefined();
  expect(cleanLog({ id: 'a', wornOn: '2026-12-26', itemIds: ['x'], evil: 1 })).not.toHaveProperty('evil');
  expect(hexToLab('#ffffff')[0]).toBeCloseTo(100, 0);
});
