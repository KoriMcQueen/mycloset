import { expect, it } from 'vitest';
import { clothColor } from './color';

const patch = (r: number, g: number, b: number) => clothColor(new Uint8ClampedArray(Array.from({ length: 64 }, () => [r, g, b, 255]).flat())).color;
it('tells dark colours from black', () => {
  expect([patch(30, 42, 32), patch(20, 24, 46), patch(52, 16, 26), patch(24, 24, 25), patch(30, 27, 24)]).toEqual(['green', 'navy', 'burgundy', 'black', 'black']);
});
