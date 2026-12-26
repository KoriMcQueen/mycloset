import { describe, expect, it } from 'vitest';
import { newItem } from '../src/db';
import { cleanItem } from '../src/lib/backup';
import { extractColors, hexToLab, nameColor } from '../src/lib/color';
import { filterItems, NO_FILTERS } from '../src/lib/closet';
import { openZip, writeZip } from '../src/lib/zip';

const swatch = (...px: [number, number, number, number, number][]) =>
  new Uint8ClampedArray(px.flatMap(([r, g, b, a, n]) => Array.from({ length: n }, () => [r, g, b, a]).flat()));

describe('colour', () => {
  it.each([
    ['#0b0c10', 'black'], ['#1a1a1c', 'black'], ['#8a8a8d', 'gray'], ['#f3f3f1', 'white'], ['#5a1a26', 'burgundy'], ['#4a2c29', 'brown'],
    ['#7b6d60', 'brown'], ['#e0d3b8', 'beige'], ['#f0d98a', 'yellow'], ['#c23a1c', 'red'], ['#e07a2c', 'orange'], ['#2a2b5c', 'navy'],
    ['#b7d2fb', 'lightblue'], ['#2f5fa8', 'blue'], ['#2f6b46', 'green'], ['#6b6a3b', 'olive'], ['#e8a7b5', 'pink'], ['#6a4c93', 'purple'],
  ])('%s is %s', (hex, name) => expect(nameColor(hexToLab(hex))).toBe(name));

  it('ignores the transparent background and puts the dominant colour first', () => {
    const c = extractColors(swatch([255, 0, 0, 0, 900], [32, 34, 80, 255, 300], [250, 250, 250, 255, 100]));
    expect(c.map((x) => x.name)).toEqual(['navy', 'white']);
    expect(c[0].ratio).toBeCloseTo(0.75, 1);
  });
  it('returns nothing for an empty image', () => expect(extractColors(swatch([0, 0, 0, 0, 10]))).toEqual([]));
});

describe('filters', () => {
  const items = [
    newItem({ id: 'a', category: 'top', brand: 'ZARA', seasons: ['winter'], sortOrder: 2, price: 100 }),
    newItem({ id: 'b', category: 'bottom', brand: 'H&M', seasons: ['summer', 'winter'], manualLaundry: true, sortOrder: 1 }),
    newItem({ id: 'c', category: 'top', brand: 'H&M', seasons: ['summer'], sortOrder: 3, price: 0 }),
  ];
  const ids = (p: object) => filterItems(items, { ...NO_FILTERS, ...p }, (i) => `${i.brand} ${i.category}`).map((i) => i.id);
  it('keeps my order', () => expect(ids({})).toEqual(['b', 'a', 'c']));
  it('matches any choice in a group and every group', () => expect(ids({ seasons: ['winter'], brands: ['H&M'] })).toEqual(['b']));
  it('splits by laundry', () => { expect(ids({ status: 'laundry' })).toEqual(['b']); expect(ids({ status: 'available' })).toEqual(['a', 'c']); });
  it('needs every search word', () => expect(ids({ query: 'h&m TOP' })).toEqual(['c']));
  it('has a reset value for every filter', () => expect(Object.keys(NO_FILTERS).sort()).toEqual(['brands', 'category', 'colors', 'query', 'seasons', 'sort', 'status', 'styles']));
  it('puts items without a price last', () => expect(ids({ sort: 'price' })).toEqual(['a', 'c', 'b']));
});

describe('zip', () => {
  it('reads back what it wrote, including non-English names', async () => {
    const big = new Uint8Array(300_000).map((_, i) => i * 7);
    async function* files() {
      yield { path: 'images/חולצה.png', blob: new Blob([big]) };
      yield { path: 'manifest.json', blob: new Blob(['{"a":1}']) };
    }
    const zip = await openZip(await writeZip(files()));
    expect(zip.paths).toEqual(['images/חולצה.png', 'manifest.json']);
    expect(await zip.read('images/חולצה.png')).toEqual(big);
    expect(new TextDecoder().decode(await zip.read('manifest.json'))).toBe('{"a":1}');
    expect(await zip.read('nope')).toBeUndefined();
  });
  it('rejects other files', async () => { await expect(openZip(new Blob(['hello']))).rejects.toThrow('not-a-zip'); });
});

describe('import cleaning', () => {
  it('drops unknown values and keeps valid ones', () => {
    const i = cleanItem({ category: 'top', subcategory: 'boots', brand: ' ZARA ', price: -5, seasons: ['fall', 'fall', 'x'], colors: [{ name: 'navy', hex: 'url(x)' }], purchaseDate: 'soon', warmth: 99 }, 4);
    expect(i).toMatchObject({ category: 'top', subcategory: undefined, brand: 'ZARA', price: undefined, seasons: ['fall'], colors: [], purchaseDate: undefined, warmth: 3, sortOrder: 4 });
  });
  it('sends items without a category to the new items page', () => expect(cleanItem({ brand: 'ZARA' }, 0).draft).toBe(true));
});
