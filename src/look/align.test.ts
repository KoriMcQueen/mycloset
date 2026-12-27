import { describe, expect, it } from 'vitest';
import { align, linesOf, straighten, WHOLE } from './align';

const at = (x: number, y: number, rotation = 0, scale = 1) => ({ itemId: 'a', x, y, scale, rotation, z: 0 });
const board = { w: 400, h: 500 };

describe('straighten', () => {
  it('holds near right angles and leaves other tilts alone', () => {
    expect(straighten(3)).toEqual({ deg: 0, straight: true });
    expect(straighten(-3).deg).toBe(0);
    expect(straighten(93)).toEqual({ deg: 90, straight: true });
    expect(straighten(357).deg).toBe(0);
    expect(straighten(20)).toEqual({ deg: 20, straight: false });
  });
});

describe('align', () => {
  it('lines up by the cloth, not by the empty margin of its photo', () => {
    const l = linesOf(at(100, 100), [100, 100], { l: 0.2, t: 0, r: 1, b: 1 });
    expect(l.left).toBeCloseTo(70);
    expect(l.middle[0]).toBeCloseTo(110);
  });
  it('snaps to the middle of the board', () => {
    const r = align(linesOf(at(204, 100), [100, 100], WHOLE), [], board, 6);
    expect(r).toEqual({ dx: -4, dy: 0, guides: { x: 200, y: undefined } });
  });
  it('snaps an edge to the same edge of another piece', () => {
    const r = align(linesOf(at(100, 103), [80, 100], WHOLE), [linesOf(at(300, 110), [80, 120], WHOLE)], board, 6);
    expect(r.dy).toBeCloseTo(-3);
    expect(r.guides.y).toBe(50);
  });
  it('lets go outside its reach, and uses only the middle of a tilted piece', () => {
    expect(align(linesOf(at(220, 100), [100, 100], WHOLE), [], board, 6).guides).toEqual({ x: undefined, y: undefined });
    expect(linesOf(at(100, 100, 20), [80, 100], WHOLE).left).toBeUndefined();
  });
});
