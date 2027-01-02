import { expect, it } from 'vitest';
import { boxOf, followEdges, inputSize, mainParts } from './cloth';

it('keeps both trouser legs and drops specks', () => {
  const w = 20;
  const on = new Uint8Array(w * 20);
  for (let y = 2; y < 18; y++) for (const x of [3, 4, 5, 12, 13, 14]) on[y * w + x] = 1;
  on[19 * w + 19] = 1;
  const kept = mainParts(on, w);
  expect(kept.reduce((a, b) => a + b, 0)).toBe(96);
  expect(kept[19 * w + 19]).toBe(0);
  const box = boxOf(kept, w, 20, 0)!;
  expect([box.x, box.y, box.w, box.h].map((v) => +v.toFixed(2))).toEqual([0.15, 0.1, 0.6, 0.8]);
});
it('asks the model for sizes it can take', () => {
  for (const r of [0.2, 0.45, 0.8, 1, 2]) { const { w, h } = inputSize(r); expect([w % 32, h % 32]).toEqual([0, 0]); expect(w * h).toBeLessThan(290_000); }
  expect(inputSize(0.4)).toEqual({ w: 384, h: 640 });
});
it('moves a mask to the edge of the photo', () => {
  const [w, h] = [40, 10];
  const light = Float32Array.from({ length: w * h }, (_, i) => (i % w < 20 ? 0.1 : 0.9));
  const mask = Float32Array.from({ length: w * h }, (_, i) => (i % w < 23 ? 1 : 0));
  const out = followEdges(light, mask, w, h, 6);
  expect(out[5 * w + 18]).toBeGreaterThan(0.8);
  expect(out[5 * w + 21]).toBeLessThan(0.5);
});
