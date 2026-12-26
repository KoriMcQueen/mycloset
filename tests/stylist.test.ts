import { expect, test, vi } from 'vitest';
import { newItem } from '../src/db';
import { hear } from '../src/lib/ask';
import { askClaude, closetText, readAnswer } from '../src/lib/claude';
import { propose, type Closet } from '../src/lib/stylist';
import { readForecast, type Day } from '../src/lib/weather';
import type { Category, ClothingItem, ColorName, Season, Style, Subcategory } from '../src/types';

let n = 0;
const make = (category: Category, subcategory: Subcategory, warmth: number, seasons: Season[], styles: Style[], name: ColorName = 'black', hex = '#222222') =>
  newItem({ id: `i${n++}`, category, subcategory, warmth, seasons, styles, colors: [{ hex, name, ratio: 1 }] });
const items: ClothingItem[] = [
  make('top', 'tshirt', 2, ['spring', 'summer'], ['casual'], 'white', '#f4f4f4'), make('top', 'tshirt', 2, ['spring', 'summer'], ['casual'], 'red', '#c02020'), make('top', 'polo', 2, ['spring', 'summer'], ['casual', 'work'], 'navy', '#1c2440'),
  make('top', 'shirt', 2, ['spring', 'fall', 'winter'], ['work', 'evening'], 'white', '#f7f7f7'), make('top', 'shirt', 2, ['spring', 'fall', 'winter'], ['work', 'evening'], 'black'), make('top', 'knit', 4, ['fall', 'winter'], ['casual', 'work'], 'burgundy', '#5c1524'), make('top', 'knit', 4, ['fall', 'winter'], ['casual', 'work'], 'gray', '#888888'), make('top', 'sweatshirt', 4, ['fall', 'winter'], ['casual', 'sport'], 'gray', '#777777'),
  make('bottom', 'shorts', 1, ['summer'], ['casual', 'sport'], 'beige', '#d0c0a0'), make('bottom', 'shorts', 1, ['summer'], ['casual', 'sport'], 'navy', '#1c2440'), make('bottom', 'jeans', 3, ['spring', 'fall', 'winter'], ['casual'], 'blue', '#6080a0'), make('bottom', 'jeans', 3, ['spring', 'fall', 'winter'], ['casual']), make('bottom', 'trousers', 3, ['spring', 'fall', 'winter'], ['work', 'evening']), make('bottom', 'trousers', 3, ['spring', 'fall', 'winter'], ['work', 'evening'], 'gray', '#808080'), make('bottom', 'joggers', 3, ['fall', 'winter'], ['sport', 'casual']),
  make('outerwear', 'coat', 5, ['winter'], ['casual']), make('outerwear', 'jacket', 3, ['fall', 'winter'], ['casual', 'work']), make('shoes', 'sneakers', 3, [], ['casual', 'sport'], 'white', '#ffffff'), make('shoes', 'loafers', 3, [], ['work', 'evening']),
];
const closet = (over: Partial<Closet> = {}): Closet => ({ items, outfits: [], logs: [], nos: [], ...over });
const cold: Day = { date: '2026-12-27', min: 4, max: 10, warm: 8, cool: 2, rain: false };
const hot: Day = { date: '2026-07-27', min: 24, max: 33, warm: 35, cool: 25, rain: false };
const subs = (look: { items: ClothingItem[] }) => look.items.map((i) => i.subcategory);

test('three different ideas, the same all day', () => {
  const a = propose(closet(), { today: '2026-12-27', seed: 'x', day: cold });
  expect(a).toHaveLength(3);
  expect(propose(closet(), { today: '2026-12-27', seed: 'x', day: cold }).map((i) => i.key)).toEqual(a.map((i) => i.key));
  const tops = a.flatMap((i) => i.items.filter((x) => x.category === 'top').map((x) => x.id));
  expect(new Set(tops).size).toBe(tops.length);
});

test('weather decides warmth', () => {
  for (const look of propose(closet(), { today: cold.date, seed: 'a', day: cold })) {
    expect(subs(look)).not.toContain('shorts');
    expect(Math.max(...look.items.filter((i) => i.category === 'top' || i.category === 'outerwear').map((i) => i.warmth))).toBeGreaterThanOrEqual(4);
  }
  for (const look of propose(closet(), { today: hot.date, seed: 'a', day: hot })) {
    expect(look.items.some((i) => i.category === 'outerwear' || i.subcategory === 'knit' || i.subcategory === 'sweatshirt')).toBe(false);
  }
});

test('the occasion decides how dressed up it is', () => {
  const [work] = propose(closet(), { today: cold.date, seed: 'b', day: cold, wish: { style: 'work' } });
  expect(subs(work)).toEqual(expect.arrayContaining(['trousers', 'loafers']));
  const [sport] = propose(closet(), { today: cold.date, seed: 'b', wish: { style: 'sport' } });
  expect(subs(sport)).toContain('sneakers');
  expect(subs(sport)).not.toContain('trousers');
});

test('wishes, laundry, refusals and recent wear are respected', () => {
  for (const look of propose(closet(), { today: cold.date, seed: 'c', wish: { avoid: ['jeans', 'black'] } })) {
    expect(look.items.some((i) => i.subcategory === 'jeans' || (i.category !== 'accessory' && i.colors[0].name === 'black'))).toBe(false);
  }
  expect(propose(closet(), { today: cold.date, seed: 'c', wish: { want: ['burgundy'] } })[0].items.some((i) => i.colors[0].name === 'burgundy')).toBe(true);
  const dirty = items.map((i) => (i.subcategory === 'knit' ? { ...i, manualLaundry: true } : i));
  expect(propose(closet({ items: dirty }), { today: cold.date, seed: 'c' }).flatMap(subs)).not.toContain('knit');
  const [first] = propose(closet(), { today: cold.date, seed: 'c', day: cold });
  const ids = first.items.map((i) => i.id);
  expect(propose(closet({ nos: [ids] }), { today: cold.date, seed: 'c', day: cold }).map((i) => i.key)).not.toContain(first.key);
  const top = first.items.find((i) => i.category === 'top')!.id;
  expect(propose(closet({ logs: [{ wornOn: '2026-12-26', itemIds: ids }] }), { today: cold.date, seed: 'c', day: cold })[0].items.map((i) => i.id)).not.toContain(top);
  expect(propose(closet({ items: [] }), { today: cold.date, seed: 'c' })).toEqual([]);
});

test('saved outfits come up, but not with a piece missing', () => {
  const ids = [items[5].id, items[12].id, items[18].id];
  const all = propose(closet({ outfits: [{ id: 'o', itemIds: ids }] }), { today: cold.date, seed: 'd', day: cold, wish: { want: ['burgundy'] }, count: 3 });
  expect(all.some((i) => i.outfitId === 'o')).toBe(true);
  expect(propose(closet({ outfits: [{ id: 'o', itemIds: [...ids, 'gone'] }] }), { today: cold.date, seed: 'd' }).some((i) => i.outfitId)).toBe(false);
});

test.each([
  ['work, no jeans', { style: 'work', avoid: ['jeans'], want: [] }],
  ["עבודה בלי ג'ינס", { style: 'work', avoid: ['jeans'], want: [] }],
  ['יש לי דייט בערב', { date: true }],
  ['משהו חם יותר עם חולצה שחורה', { heat: 1, want: ['black'] }],
  ["דייט בלי מכנסי ג'ינס", { date: true, avoid: ['jeans'], want: [] }], ['ערב בלי חולצה לבנה', { style: 'evening', avoid: ['white'], want: [] }], ['no black shoes', { avoid: ['black'], want: [] }],
  ['קר לי', { heat: 1 }], ['חם לי מדי', { heat: -1 }], ['something lighter', { heat: -1 }], ['warmer', { heat: 1 }],
  ['פחות רשמי', { dress: -1 }], ['יותר אלגנטי', { dress: 1 }], ['less formal please', { dress: -1 }],
  ['navy polo without a belt', { want: ['polo', 'navy'], avoid: ['belt'] }],
  ['מחר לחתונה', { tomorrow: true, style: 'evening', dress: 1 }],
  ['סוודר לבן ונעלי ספורט', { want: ['knit', 'sneakers', 'white'] }],
  ['overshirt', { want: ['overshirt'] }],
])('understands "%s"', (text, want) => {
  const heard = hear(text);
  expect(heard.understood).toBe(true);
  expect(heard.wish).toMatchObject(want);
});

test('remembers the earlier wish, starts over, and admits confusion', () => {
  const first = hear('work without jeans').wish;
  expect(hear('warmer', first).wish).toMatchObject({ style: 'work', avoid: ['jeans'], heat: 1 });
  expect(hear('משהו אחר', first)).toMatchObject({ again: true, understood: true });
  expect(hear('start over', first).wish).toEqual({});
  expect(hear('blah blah').understood).toBe(false);
  expect(hear('jeans', first).wish).toMatchObject({ want: ['jeans'], avoid: [] });
});

test('reads a forecast and refuses other data', () => {
  const daily = { time: ['2026-12-27'], temperature_2m_min: [8.6], temperature_2m_max: [17.2], apparent_temperature_max: [16], apparent_temperature_min: [6], precipitation_sum: [4], precipitation_probability_max: [30] };
  expect(readForecast({ daily })).toEqual([{ date: '2026-12-27', min: 9, max: 17, warm: 16, cool: 6, rain: true }]);
  expect(() => readForecast({ error: true })).toThrow();
});

test('Claude: only real, complete looks are shown, and the request carries no photos', async () => {
  const content = [{ type: 'thinking' }, { type: 'tool_use', name: 'show_outfits', input: { message: 'Hi', outfits: [{ items: [1, 11, 18] }, { items: [1, 999] }, { items: 'x' }] } }];
  const answer = readAnswer({ content }, items);
  expect(answer.text).toBe('Hi');
  expect(answer.looks.map((l) => l.map((i) => i.id))).toEqual([[items[0].id, items[10].id, items[17].id]]);
  expect(readAnswer({ content: [{ type: 'text', text: 'No idea' }] }, items)).toEqual({ text: 'No idea', looks: [] });
  expect(closetText([{ ...items[0], imageId: 'secret' }])).not.toContain('secret');
  const fetched = vi.fn(async (..._: unknown[]) => new Response(JSON.stringify({ content }), { status: 200 }));
  vi.stubGlobal('fetch', fetched);
  await askClaude({ key: 'k', items, turns: [{ role: 'user', content: 'hi' }], lang: 'en', recent: '', nos: '' });
  expect(fetched.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/messages');
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
  await expect(askClaude({ key: 'k', items, turns: [], lang: 'en', recent: '', nos: '' })).rejects.toThrow('ai-key');
  vi.unstubAllGlobals();
});
