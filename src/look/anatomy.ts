/** What the shape of a garment photo tells about how it sits on a body. All values are in image pixels. */
export interface TopShape {
  kind: 'top';
  /** Middle of the torso. */
  cx: number;
  /** Half the torso's width. */
  half: number;
  /** Row where the shoulders reach full width. */
  shoulder: number;
  hem: number;
  /** Middle of each sleeve opening, image left first. */
  cuffs?: [Point, Point];
  longSleeves: boolean;
  /** Where the body ends and each sleeve starts, image left first: one distance from the middle per row. */
  edges?: [Float32Array, Float32Array];
  /** Row of the armpits. */
  armpit: number;
}

export interface BottomShape {
  kind: 'bottom';
  cx: number;
  waistHalf: number;
  /** Middle of each leg opening. */
  legs: [number, number];
  /** Row where the legs part. */
  crotch: number;
  /** Outer half width at the leg openings, and half the space between them. */
  outer: number;
  inner: number;
}

export interface Point { x: number; y: number }

const N = 170;

/** Opaque pixels of the photo on a small grid. */
function solidGrid(image: CanvasImageSource, w: number, h: number) {
  const scale = N / Math.max(w, h);
  const [gw, gh] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  const canvas = document.createElement('canvas');
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, gw, gh);
  const { data } = ctx.getImageData(0, 0, gw, gh);
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && data[(y * gw + x) * 4 + 3] > 110;
  return { gw, gh, at, scale };
}

const runs = (at: (x: number, y: number) => boolean, y: number, gw: number) => {
  const out: [number, number][] = [];
  for (let x = 0, from = -1; x <= gw; x++) {
    if (at(x, y)) { if (from < 0) from = x; } else if (from >= 0) { if (x - from > 2) out.push([from, x - 1]); from = -1; }
  }
  return out;
};
const quantile = (list: number[], q: number) => [...list].sort((a, b) => a - b)[Math.floor(q * (list.length - 1))] ?? 0;

/** `known` gives the torso's half width when the caller already has it. */
export function readTop(image: CanvasImageSource, w: number, h: number, sleeveless = false, known?: number): TopShape {
  const { gw, gh, at, scale } = solidGrid(image, w, h);
  const middles: number[] = [];
  for (let y = Math.round(gh * 0.15); y < gh * 0.6; y++) {
    const all = runs(at, y, gw);
    if (all.length) middles.push((all[0][0] + all[all.length - 1][1]) / 2);
  }
  const cx = Math.round(quantile(middles, 0.5));
  let hem = gh - 1;
  while (hem > 0 && !at(cx, hem) && !at(cx - 3, hem) && !at(cx + 3, hem)) hem--;
  const widths: number[] = [];
  for (let y = Math.round(hem * 0.55); y < hem * 0.93; y++) {
    let [l, r] = [cx, cx];
    while (at(l - 1, y)) l--;
    while (at(r + 1, y)) r++;
    if (r > l) widths.push((r - l) / 2);
  }
  let half = known ? known * gw : quantile(widths, 0.2) || gw / 3;
  // Sleeves that touch the torso hide its edge. Such tops are about 0.3 of the photo's width to each side.
  if (!sleeveless && !known && half > gw * 0.36) half = gw * 0.3;
  let shoulder = sleeveless ? Math.round(gh * 0.05) : 0;
  while (!sleeveless && shoulder < hem && !(at(cx - Math.round(half * 0.8), shoulder) && at(cx + Math.round(half * 0.8), shoulder))) shoulder++;

  const cuff = (side: -1 | 1): Point | undefined => {
    const from = { x: cx + side * half * 0.9, y: shoulder };
    const far: { x: number; y: number; d: number }[] = [];
    let max = 0;
    for (let y = shoulder; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        // Past the hem's corners, which can flare out as far as a short sleeve.
        if ((x - cx) * side < half * 1.2 || !at(x, y)) continue;
        const d = Math.hypot(x - from.x, y - from.y);
        far.push({ x, y, d });
        max = Math.max(max, d);
      }
    }
    if (max < half * 0.8) return undefined;
    const tip = far.filter((p) => p.d > max * 0.88);
    return { x: tip.reduce((s, p) => s + p.x, 0) / tip.length, y: tip.reduce((s, p) => s + p.y, 0) / tip.length };
  };
  const [left, right] = sleeveless ? [] : [cuff(-1), cuff(1)];
  const up = 1 / scale;

  // How far the body reaches in each row. A gap beside it shows its real edge; sleeves that touch it do not.
  const reach = (side: -1 | 1, y: number) => { let x = 0; while (at(cx + side * (x + 1), y)) x++; return x; };
  const deepest = shoulder + (hem - shoulder) * 0.4;
  let armpit = Math.round(shoulder + (hem - shoulder) * 0.22);
  while (armpit < deepest && Math.min(reach(-1, armpit), reach(1, armpit)) > half * 1.16) armpit++;
  const edge = (side: -1 | 1) => {
    const rows = new Float32Array(h);
    const coarse = Array.from({ length: gh }, (_, y) => {
      if (y <= armpit) { const f = Math.max(0, Math.min(1, (y - shoulder) / (armpit - shoulder))); return half * (0.86 + 0.14 * f * f); }
      const x = reach(side, y);
      return x > half * 0.7 && x < half * 1.2 ? x + 1.5 : half * 1.02;
    });
    for (let y = 0; y < h; y++) {
      const c = y * scale;
      let [sum, n] = [0, 0];
      for (let i = Math.max(0, Math.floor(c) - 2); i <= Math.min(gh - 1, Math.floor(c) + 2); i++) { sum += coarse[i]; n++; }
      rows[y] = (n ? sum / n : half) * up;
    }
    return rows;
  };
  return {
    kind: 'top', cx: cx * up, half: half * up, shoulder: shoulder * up, hem: hem * up,
    cuffs: left && right ? [{ x: left.x * up, y: left.y * up }, { x: right.x * up, y: right.y * up }] : undefined,
    edges: left && right ? [edge(-1), edge(1)] : undefined, armpit: armpit * up,
    longSleeves: !!left && !!right && (left.y + right.y) / 2 > shoulder + (hem - shoulder) * 0.64,
  };
}

export function readBottom(image: CanvasImageSource, w: number, h: number): BottomShape {
  const { gw, gh, at, scale } = solidGrid(image, w, h);
  const row = (y: number) => { const all = runs(at, Math.round(y), gw); return all.length ? [all[0][0], all[all.length - 1][1]] : [0, gw - 1]; };
  const waist = row(gh * 0.05);
  // Hems can slant, so the legs are read a little above them. Drawstrings are too thin to count.
  let legs: [number, number] = [gw * 0.27, gw * 0.73];
  let [outer, inner, crotch] = [gw / 2, 0, gh * 0.4];
  for (let y = Math.round(gh * 0.94); y > gh * 0.5; y--) {
    const wide = runs(at, y, gw).filter(([a, b]) => b - a > gw * 0.13);
    if (wide.length !== 2) continue;
    legs = [(wide[0][0] + wide[0][1]) / 2, (wide[1][0] + wide[1][1]) / 2];
    outer = (wide[1][1] - wide[0][0]) / 2;
    inner = (wide[1][0] - wide[0][1]) / 2;
    break;
  }
  for (let y = gh - 2; y > gh * 0.2; y--) if (runs(at, y, gw).filter(([a, b]) => b - a > gw * 0.13).length < 2 && y < gh * 0.85) { crotch = y; break; }
  const up = 1 / scale;
  return { kind: 'bottom', crotch: crotch * up, outer: outer * up, inner: inner * up, cx: ((waist[0] + waist[1]) / 2) * up, waistHalf: ((waist[1] - waist[0]) / 2) * up, legs: [legs[0] * up, legs[1] * up] };
}
