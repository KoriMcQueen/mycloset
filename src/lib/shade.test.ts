import { expect, it } from 'vitest';
import type { ClothingItem, ColorName } from '../types';
import { NO_FILTERS, filterItems, shadesIn } from './closet';
import { SWATCH } from './color';
import { NO_EDIT } from './recolor';
import { shadeOf, SHADES, withShade } from './shade';

const item = (name: ColorName, hex: string, more = {}) => ({ id: hex, colors: [{ name, hex, ratio: 1 }], seasons: [], styles: [], ...more }) as unknown as ClothingItem;
it('has every shade once', () => {
  const ids = Object.values(SHADES).flat().map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});
it('goes by the real colour of the cloth', () => {
  const of = (n: ColorName, h: string) => shadeOf(item(n, h))?.id;
  expect([of('gray', '#a4a4a2'), of('gray', '#3b3f44'), of('white', '#e2e2e2'), of('white', '#e6e2da'), of('brown', '#665d55'), of('purple', '#534657')]).toEqual(['light-gray', 'charcoal', 'pure-white', 'off-white', 'taupe', 'mauve']);
});
it('trusts a correction over the photo', () => {
  const edit = { ...NO_EDIT, from: '#6a5a50', to: '#4b3226' };
  expect(shadeOf(item('brown', '#5b4437', { edit }))?.id).toBe('chocolate');
  expect(shadeOf(item('brown', '#766a5e', { edit: { ...NO_EDIT, from: '#111111', to: '#ffffff' } }))?.id).toBe('taupe');
});
it('does not guess from a colour chosen only by name', () => {
  const purple = item('purple', SWATCH.purple);
  expect(shadeOf(purple)).toBeUndefined();
  const lilac = { ...purple, colors: [withShade(purple.colors[0], SHADES.purple[0])] };
  expect([shadeOf(lilac)?.id, lilac.colors[0].hex]).toEqual(['lilac', SHADES.purple[0].hex]);
});
it('keeps a shade chosen by hand, until the main colour is another', () => {
  expect(shadeOf(item('gray', '#a4a4a2', { shade: 'slate' }))?.id).toBe('slate');
  expect(shadeOf(item('brown', '#665d55', { shade: 'slate' }))?.id).toBe('taupe');
});
it('narrows one colour and leaves the others whole', () => {
  const all = [item('gray', '#a4a4a2'), item('gray', '#3b3f44'), item('brown', '#665d55')];
  const ids = (colors: ColorName[], shades: string[]) => filterItems(all, { ...NO_FILTERS, colors, shades }, () => '').length;
  expect([ids(['gray'], []), ids(['gray'], ['charcoal']), ids(['gray', 'brown'], ['charcoal'])]).toEqual([2, 1, 2]);
  expect(shadesIn(all, 'gray').map((s) => s.id)).toEqual(['light-gray', 'charcoal']);
});
