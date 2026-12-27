import type { ClothingItem } from '../types';
import { readTop, type TopShape } from './anatomy';

/** A garment on the rail: seen from the front as in its photo, and from the side. Sizes are for a rail 300 high. */
export interface Hung {
  front: HTMLCanvasElement;
  side?: HTMLCanvasElement;
  /** Height and widths it is shown at. */
  h: number;
  w: number;
  sideW: number;
  /** Where the hook goes, as a share of the width. */
  neck: number;
  sideNeck: number;
  /** Hangs from shoulders, from clips, or from a string. */
  by: 'hanger' | 'clips' | 'string';
  /** Where the string is tied, as shares of the width and height. */
  ties?: [number, number][];
}

const TALLEST = 292;
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const blank = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** The photo without its empty margins, at most `max` high. */
function trimmed(photo: ImageBitmap, max: number) {
  const k = Math.min(1, max / Math.max(photo.width, photo.height));
  const all = blank(photo.width * k, photo.height * k);
  const ctx = all.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, all.width, all.height);
  const { data, width, height } = ctx.getImageData(0, 0, all.width, all.height);
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0 || y1 <= y0) return all;
  const out = blank(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d', { willReadFrequently: true })!.drawImage(all, -x0, -y0);
  return out;
}

interface Pixels { data: Uint8ClampedArray; width: number; height: number }

/** Reads between pixels, so stretched cloth stays smooth. */
function sample({ data, width, height }: Pixels, x: number, y: number, out: number[]) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  let [r, g, b, a] = [0, 0, 0, 0];
  for (let q = 0; q < 4; q++) {
    const [px, py] = [ix + (q & 1), iy + (q >> 1)];
    if (px < 0 || py < 0 || px >= width || py >= height) continue;
    const o = (py * width + px) * 4;
    const m = data[o + 3] * (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy);
    r += data[o] * m; g += data[o + 1] * m; b += data[o + 2] * m; a += m;
  }
  if (a < 1) { out[3] = 0; return; }
  out[0] = r / a; out[1] = g / a; out[2] = b / a; out[3] = a;
}

const read = (c: HTMLCanvasElement): Pixels => c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);

/** Light from the front left, soft folds, and dark edges where the cloth turns away. */
function shade(canvas: HTMLCanvasElement, middle: number, width: number, seed: number) {
  const ctx = canvas.getContext('2d')!;
  ctx.globalCompositeOperation = 'source-atop';
  const round = ctx.createLinearGradient(middle - width / 2, 0, middle + width / 2, 0);
  for (const [at, a] of [[0, 0.46], [0.16, 0.2], [0.4, 0], [0.62, 0.05], [0.86, 0.22], [1, 0.48]]) round.addColorStop(at, `rgb(0 0 0 / ${a})`);
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let n = 0; n < 5; n++) {
    const x = middle + width * (((seed * (n + 3) * 0.137) % 0.8) - 0.4);
    const r = width * (0.05 + 0.03 * (n % 3));
    const fold = ctx.createLinearGradient(x - r, 0, x + r, 0);
    fold.addColorStop(0, 'rgb(0 0 0 / 0)');
    fold.addColorStop(0.45, 'rgb(0 0 0 / 0.13)');
    fold.addColorStop(0.62, 'rgb(255 255 255 / 0.09)');
    fold.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.fillStyle = fold;
    ctx.fillRect(x - r, 0, r * 2, canvas.height);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * A top from the side. The near sleeve hangs down the middle, over a body that comes to a point at the shoulder.
 * There is no side photo, so the cloth is taken from the near half of the front one.
 */
function sideOfTop(front: HTMLCanvasElement, shape: TopShape) {
  const src = read(front);
  const { half, shoulder, cx, hem } = shape;
  const armpit = Math.max(shape.armpit, shoulder + (hem - shoulder) * 0.2);
  const depth = half * 1.22;
  const cuff = shape.cuffs?.[0];
  const root = { x: cx - half * 0.9, y: shoulder + (armpit - shoulder) * 0.28 };
  const length = cuff ? Math.hypot(cuff.x - root.x, cuff.y - root.y) : 0;
  const top = shoulder + half * 0.06;
  // Sleeves reach past the hem a little when they are long.
  const W = Math.ceil(depth * 1.5);
  const H = Math.ceil(Math.max(hem, cuff ? top + length + half * 0.12 : 0) + 3);
  const mid = W / 2;
  const edges = shape.edges?.[0];
  const reach = (y: number) => {
    const row = Math.max(0, Math.min(src.height - 1, Math.round(y)));
    // Kept off the very edge, where photos often have a pale outline.
    const inset = half * 0.07;
    if (edges && y > shoulder + half * 0.12) return edges[row] - inset;
    // Collars, hoods and straps: up to the outermost cloth of the row.
    let x = Math.max(0, Math.round(cx - half * 1.02));
    while (x < cx && src.data[(row * src.width + x) * 4 + 3] < 120) x++;
    return Math.max(3, cx - x - inset * 0.6);
  };
  /** Front to back, from the collar down. */
  const broad = (y: number) => {
    if (y < shoulder) return half * (0.3 + 0.115 * ease(y / Math.max(1, shoulder)));
    const t = (y - shoulder) / (hem - shoulder);
    return depth * (0.34 + 0.52 * ease(t / 0.3) + 0.14 * t);
  };
  const body = blank(W, H);
  const out = new ImageData(W, H);
  const c = [0, 0, 0, 0];
  // The hem hangs a little lower at the front than at the back, never as straight as in the photo.
  const drop = (s: number) => half * 0.05 * (s * s - s * 0.5);
  for (let y = 0; y < Math.min(H, hem); y++) {
    const [w, e] = [broad(y), reach(y)];
    const lean = y < shoulder ? half * 0.08 : 0;
    const from = Math.floor(mid - w / 2 - 1);
    for (let x = Math.max(0, from); x < Math.min(W, from + w + 3); x++) {
      const s = ((x + 0.5 - mid + lean) / w) * 2;
      if (Math.abs(s) > 1.02) continue;
      // The seam is at the middle: forward of it the chest, behind it the back.
      const near = s >= 0 ? Math.sin((s * Math.PI) / 2) * 0.86 : Math.sin((-s * Math.PI) / 2) * 0.5;
      sample(src, cx - e * (1 - near), Math.min(y + 0.5 + drop(s) * ease(y / hem), hem + drop(s)), c);
      if (c[3] < 20) continue;
      const cover = Math.max(0, Math.min(1, (w / 2 - Math.abs(x + 0.5 - mid + lean)) + 0.5));
      out.data.set([c[0], c[1], c[2], Math.min(255, c[3] * 1.1) * cover], (y * W + x) * 4);
    }
  }
  body.getContext('2d')!.putImageData(out, 0, 0);
  shade(body, mid, depth, half);
  if (!cuff || !edges) return { canvas: body, neck: 0.5 };

  // The sleeve, straightened and hung from the shoulder point.
  const dir = { x: (cuff.x - root.x) / length, y: (cuff.y - root.y) / length };
  const arm = blank(W, H);
  const cloth = new ImageData(W, H);
  let widest = 0;
  for (let y = Math.floor(top); y < H; y++) {
    const along = y + 0.5 - top;
    // Rounded over the hanger's end, then falling straight, a little forward at the wrist.
    const cap = 0.42 + 0.58 * ease(along / (half * 0.62));
    const bow = shape.longSleeves ? half * (0.05 * Math.sin((along / length) * 3) + 0.1 * ease((along / length - 0.5) * 2)) : 0;
    for (let x = 0; x < W; x++) {
      const beside = (x + 0.5 - mid - bow) / cap;
      if (Math.abs(beside) > half) continue;
      const [sx, sy] = [root.x + dir.x * along + dir.y * beside, root.y + dir.y * along - dir.x * beside];
      const row = Math.max(0, Math.min(edges.length - 1, Math.round(sy)));
      if (sx > cx - edges[row] + (sy < armpit ? half * 0.1 : 0)) continue;
      sample(src, sx, sy, c);
      if (c[3] < 20) continue;
      cloth.data.set(c, (y * W + x) * 4);
      widest = Math.max(widest, Math.abs(x - mid) * 2);
    }
  }
  arm.getContext('2d')!.putImageData(cloth, 0, 0);
  shade(arm, mid, Math.max(widest, half * 0.5), half + 7);
  const all = blank(W, H);
  const ctx = all.getContext('2d')!;
  ctx.drawImage(body, 0, 0);
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.5)';
  ctx.shadowBlur = half * 0.1;
  ctx.shadowOffsetY = half * 0.03;
  ctx.drawImage(arm, 0, 0);
  ctx.restore();
  // Keeps the sleeve's shadow on the cloth, off the wall.
  ctx.globalCompositeOperation = 'destination-in';
  const both = blank(W, H);
  const solid = both.getContext('2d')!;
  solid.drawImage(body, 0, 0);
  solid.drawImage(arm, 0, 0);
  ctx.drawImage(both, 0, 0);
  return { canvas: all, neck: 0.5 };
}

/** Trousers, skirts and one-pieces from the side: the near leg, with its outer seam in the middle. */
function sideOfLeg(front: HTMLCanvasElement) {
  const src = read(front);
  const { width, height } = src;
  const cx = width / 2;
  const spans: [number, number][] = [];
  const solid = (x: number, y: number) => src.data[(y * width + x) * 4 + 3] > 110;
  let last: [number, number] = [0, cx];
  for (let y = 0; y < height; y++) {
    // The widest stretch of cloth on the near side; thin things such as drawstrings are passed over.
    let best: [number, number] | undefined;
    for (let x = 0, from = -1; x <= cx + 1; x++) {
      if (x <= cx && solid(Math.min(width - 1, x), y)) { if (from < 0) from = x; } else if (from >= 0) { if (!best || x - from > best[1] - best[0]) best = [from, x - 1]; from = -1; }
    }
    if (best && best[1] - best[0] > width * 0.07) last = best;
    spans.push(best && best[1] - best[0] > width * 0.07 ? best : last);
  }
  // Rows above the first solid one take its shape.
  const start = spans.findIndex(([a]) => a > 0);
  for (let y = 0; y < start; y++) spans[y] = spans[start];
  const wide = (y: number) => { let s = 0; let n = 0; for (let i = Math.max(0, y - 6); i <= Math.min(height - 1, y + 6); i++) { s += spans[i][1] - spans[i][0]; n++; } return (s / n) * 0.84; };
  const W = Math.ceil(Math.max(...spans.map((_, y) => wide(y))) + 6);
  const canvas = blank(W, height);
  const out = new ImageData(W, height);
  const c = [0, 0, 0, 0];
  const mid = W / 2;
  for (let y = 0; y < height; y++) {
    const [[a, b], w] = [spans[y], wide(y)];
    for (let x = 0; x < W; x++) {
      const s = ((x + 0.5 - mid) / w) * 2;
      if (Math.abs(s) > 1.03) continue;
      const near = s >= 0 ? Math.sin((s * Math.PI) / 2) * 0.88 : Math.sin((-s * Math.PI) / 2) * 0.6;
      sample(src, a + 2 + (b - a - 4) * near, y, c);
      if (c[3] < 20) continue;
      out.data.set([c[0], c[1], c[2], c[3] * Math.max(0, Math.min(1, w / 2 - Math.abs(x + 0.5 - mid) + 0.5))], (y * W + x) * 4);
    }
  }
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  shade(canvas, mid, W, width);
  return { canvas, neck: 0.5 };
}

/** Prepares one item for the rail. `max` is how sharp the front has to be. */
export function hang(photo: ImageBitmap, item: ClothingItem, max = 540): Hung {
  const front = trimmed(photo, max);
  const [w, h] = [front.width, front.height];
  if (item.category === 'top' || item.category === 'outerwear') {
    const bare = item.fit?.sleeveless ?? (item.subcategory === 'tank' || item.subcategory === 'vest');
    const shape = readTop(front, w, h, bare);
    // Every body is about as wide, so a coat comes out longer than a T-shirt.
    const k = Math.min((item.category === 'outerwear' ? 62 : 58) / shape.half, TALLEST / h, 236 / w);
    const side = sideOfTop(front, shape);
    return { front, side: side.canvas, h: h * k, w: w * k, sideW: side.canvas.width * k, neck: shape.cx / w, sideNeck: side.neck, by: 'hanger' };
  }
  if (item.category === 'bottom' || item.category === 'dress') {
    const side = sideOfLeg(front);
    const k = Math.min(TALLEST / h, 150 / w);
    return { front, side: side.canvas, h: h * k, w: w * k, sideW: side.canvas.width * k, neck: 0.5, sideNeck: side.neck, by: item.category === 'dress' ? 'hanger' : 'clips' };
  }
  const k = Math.min(190 / h, 170 / w);
  const { data } = read(front);
  /** Highest cloth between two columns. */
  const peak = (from: number, to: number): [number, number] => {
    for (let y = 0; y < h; y++) for (let x = Math.floor(from * w); x < to * w; x++) if (data[(y * w + x) * 4 + 3] > 140) return [x / w, Math.min(1, (y + h * 0.02) / h)];
    return [0.5, 0];
  };
  const ties = w > h * 0.9 ? [peak(0.18, 0.4), peak(0.6, 0.82)] : [peak(0, 1)];
  const neck = ties.reduce((sum, [x]) => sum + x, 0) / ties.length;
  return { front, h: h * k, w: w * k, sideW: w * k * 0.45, neck, sideNeck: neck, by: 'string', ties };
}
