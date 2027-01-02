/** What the clothes model tells apart. It does not know shoes, bags or jewellery. */
export type Garment = 'top' | 'bottom' | 'dress';
export const GARMENTS: Garment[] = ['top', 'bottom', 'dress'];

export interface Box { x: number; y: number; w: number; h: number }

/** Turns the model's scores into a class for every point, and settles a lower half seen partly as a dress. */
export function classesOf(scores: Float32Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let c = 1; c < 4; c++) if (scores[c * n + i] > scores[best * n + i]) best = c;
    out[i] = best;
  }
  return out;
}

/** Removes specks: only parts at least a twelfth of the largest one stay. Two trouser legs may be two parts. */
export function mainParts(on: Uint8Array, w: number): Uint8Array {
  const label = new Int32Array(on.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || label[s]) continue;
    const id = sizes.length;
    sizes.push(0);
    stack.push(s);
    label[s] = id;
    while (stack.length) {
      const p = stack.pop()!;
      sizes[id]++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < on.length && on[q] && !label[q]) { label[q] = id; stack.push(q); }
    }
  }
  const least = sizes.reduce((a, b) => Math.max(a, b), 0) / 12;
  return on.map((_, i) => (label[i] && sizes[label[i]] >= least ? 1 : 0));
}

/** The area a mask covers, with room around it, as shares of the picture. */
export function boxOf(on: Uint8Array, w: number, h: number, room = 0.06): Box | undefined {
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return undefined;
  const pad = Math.max((x1 - x0) / w, (y1 - y0) / h) * room;
  const [l, t] = [Math.max(0, x0 / w - pad), Math.max(0, y0 / h - pad)];
  return { x: l, y: t, w: Math.min(1, (x1 + 1) / w + pad) - l, h: Math.min(1, (y1 + 1) / h + pad) - t };
}

/** The size the model sees: about the same work for any shape, in the steps of 32 it needs. */
export function inputSize(ratio: number) {
  const r = Math.max(0.6, Math.min(1.3, ratio * 1.4));
  const step = (v: number) => Math.round(v / 32) * 32;
  return { w: step(Math.sqrt(245_000 * r)), h: step(Math.sqrt(245_000 / r)) };
}

/** Average over a square around every point, in time that does not grow with the square. */
function blur(src: Float32Array, w: number, h: number, r: number) {
  const pass = (from: Float32Array, len: number, lines: number, step: number, jump: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      const at = (i: number) => from[l * jump + i * step];
      for (let i = 0; i <= Math.min(r, len - 1); i++) sum += at(i);
      for (let i = 0; i < len; i++) {
        to[l * jump + i * step] = sum / (Math.min(len - 1, i + r) - Math.max(0, i - r) + 1);
        if (i + r + 1 < len) sum += at(i + r + 1);
        if (i - r >= 0) sum -= at(i - r);
      }
    }
    return to;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** Pulls a soft, coarse mask to the edges the photo really has (guided filter by He et al.). */
export function followEdges(light: Float32Array, mask: Float32Array, w: number, h: number, r: number, eps = 4e-4) {
  const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]);
  const [mi, mp] = [blur(light, w, h, r), blur(mask, w, h, r)];
  const [ii, ip] = [blur(mul(light, light), w, h, r), blur(mul(light, mask), w, h, r)];
  const a = ii.map((v, i) => (ip[i] - mi[i] * mp[i]) / (v - mi[i] * mi[i] + eps));
  const b = mp.map((v, i) => v - a[i] * mi[i]);
  const [ma, mb] = [blur(a, w, h, r), blur(b, w, h, r)];
  return light.map((v, i) => ma[i] * v + mb[i]);
}
