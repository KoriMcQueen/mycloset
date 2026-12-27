import type { Placed } from '../types';

/** Where the cloth lies inside its photo box, as shares of the box. Photos have empty margins. */
export interface Cloth { l: number; t: number; r: number; b: number }
export const WHOLE: Cloth = { l: 0, t: 0, r: 1, b: 1 };

export interface Guides { x?: number; y?: number; turn?: boolean }
interface Lines { middle: [x: number, y: number]; left?: number; right?: number; top?: number; bottom?: number }

const RIGHT_ANGLE = 90;
/** Brings a tilt back to within half a turn, and holds it at the nearest right angle when it is close. */
export function straighten(deg: number, within = 5): { deg: number; straight: boolean } {
  const d = ((((deg + 180) % 360) + 360) % 360) - 180;
  const near = Math.round(d / RIGHT_ANGLE) * RIGHT_ANGLE;
  return Math.abs(d - near) <= within ? { deg: near === -180 ? 180 : near || 0, straight: true } : { deg: d, straight: false };
}

/** The lines a piece can be lined up by. A tilted one has no straight edges, only a middle. */
export function linesOf(p: Placed, [w, h]: [number, number], c: Cloth): Lines {
  const a = (p.rotation * Math.PI) / 180;
  const [bw, bh] = [w * p.scale, h * p.scale];
  const [dx, dy] = [((c.l + c.r) / 2 - 0.5) * bw, ((c.t + c.b) / 2 - 0.5) * bh];
  const middle: [number, number] = [p.x + dx * Math.cos(a) - dy * Math.sin(a), p.y + dx * Math.sin(a) + dy * Math.cos(a)];
  if (!straighten(p.rotation, 0.5).straight) return { middle };
  const across = Math.round(Math.abs(p.rotation) / RIGHT_ANGLE) % 2 === 1;
  const [cw, ch] = [(c.r - c.l) * bw, (c.b - c.t) * bh];
  const [hw, hh] = across ? [ch / 2, cw / 2] : [cw / 2, ch / 2];
  return { middle, left: middle[0] - hw, right: middle[0] + hw, top: middle[1] - hh, bottom: middle[1] + hh };
}

/** The smallest shift that puts one of `mine` on one of its targets, if any is close enough. */
function pull(pairs: [mine: number | undefined, targets: (number | undefined)[]][], within: number) {
  let best: { by: number; at: number } | undefined;
  for (const [from, targets] of pairs) {
    for (const at of targets) {
      if (from === undefined || at === undefined) continue;
      const by = at - from;
      // Middles come first in the list, so they win a tie.
      if (Math.abs(by) <= within && (!best || Math.abs(by) < Math.abs(best.by) - 0.01)) best = { by, at };
    }
  }
  return best;
}

/** Holds a moved piece where it lines up with the board's middle or with another piece, and says along which lines. */
export function align(mine: Lines, others: Lines[], board: { w: number; h: number }, within: number): { dx: number; dy: number; guides: Guides } {
  const x = pull([
    [mine.middle[0], [board.w / 2, ...others.map((o) => o.middle[0])]],
    [mine.left, others.map((o) => o.left)],
    [mine.right, others.map((o) => o.right)],
  ], within);
  const y = pull([
    [mine.middle[1], [board.h / 2, ...others.map((o) => o.middle[1])]],
    [mine.top, others.map((o) => o.top)],
    [mine.bottom, others.map((o) => o.bottom)],
  ], within);
  return { dx: x?.by ?? 0, dy: y?.by ?? 0, guides: { x: x?.at, y: y?.at } };
}

/** Finds the cloth in a photo that is fitted into a box of the given shape. */
export function clothIn(photo: ImageBitmap, [w, h]: [number, number]): Cloth {
  const k = 220 / Math.max(photo.width, photo.height);
  const canvas = document.createElement('canvas');
  const [cw, ch] = [Math.max(1, Math.round(photo.width * k)), Math.max(1, Math.round(photo.height * k))];
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0, cw, ch);
  const { data } = ctx.getImageData(0, 0, cw, ch);
  let [x0, y0, x1, y1] = [cw, ch, 0, 0];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (data[(y * cw + x) * 4 + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  if (x1 <= x0) return WHOLE;
  // The photo keeps its shape, so it fills the box in one direction only.
  const fit = Math.min(w / cw, h / ch);
  const [mx, my] = [(w - cw * fit) / 2, (h - ch * fit) / 2];
  return { l: (mx + x0 * fit) / w, t: (my + y0 * fit) / h, r: (mx + x1 * fit) / w, b: (my + y1 * fit) / h };
}
