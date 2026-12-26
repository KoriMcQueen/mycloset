import type { Dressing } from './dress';

/** A foot is about this long next to a figure of this height. */
const LENGTH = 170;
/** The figure is seen from a little above, so the laces and the toe both show. */
const PITCH = 0.42;
const COLUMNS = 56;
const RING = 28;

/** Half the width of a sole along its length, heel to toe, as a share of the length. */
const SOLE_WIDTH: [number, number][] = [
  [0, 0.03], [0.02, 0.07], [0.08, 0.108], [0.2, 0.125], [0.4, 0.13], [0.55, 0.153], [0.7, 0.176], [0.82, 0.17], [0.9, 0.152], [0.95, 0.124], [0.98, 0.086], [0.995, 0.045], [1, 0],
];
function widthAt(u: number) {
  const i = Math.max(1, SOLE_WIDTH.findIndex(([x]) => x >= u));
  const [[a, p], [b, q]] = [SOLE_WIDTH[i - 1], SOLE_WIDTH[i]];
  return p + ((q - p) * (u - a)) / (b - a);
}

/** One shoe from the photo, on its own, with the toe to the right. */
function single({ image, item }: Dressing) {
  const { shoe, toe = 'right' } = item.fit ?? {};
  let [x0, x1, y0, y1] = [0, 1, 0, 1];
  if (shoe) {
    const [xs, ys] = [shoe.map((p) => p[0]), shoe.map((p) => p[1])];
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  }
  const w = 360;
  const k = w / ((x1 - x0) * image.width);
  const h = Math.round((y1 - y0) * image.height * k);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  if (toe === 'left') { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.scale(k, k);
  ctx.translate(-x0 * image.width, -y0 * image.height);
  if (shoe) {
    ctx.beginPath();
    for (const [px, py] of shoe) ctx.lineTo(px * image.width, py * image.height);
    ctx.closePath();
    ctx.clip();
  }
  ctx.drawImage(image, 0, 0);
  return { w, h, data: ctx.getImageData(0, 0, w, h).data };
}

/**
 * Product photos show a shoe from the side, but on a person it is seen from the front.
 * So the side photo is wrapped around a shoe-shaped solid, which is then turned to the viewer.
 * `turn` is how far the toe points away from the viewer, to the left when negative.
 * `x` and `y` are where the ankle stands. Returns the picture and the height of the opening.
 */
export function buildShoe(d: Dressing, turn: number, scale: number) {
  const photo = single(d);
  const { w, h, data } = photo;
  // Outline of the photo: highest and lowest solid pixel of each column.
  const [top, low] = [new Float32Array(w), new Float32Array(w)];
  for (let x = 0; x < w; x++) {
    let [a, b] = [-1, -1];
    for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 150) { if (a < 0) a = y; b = y; }
    top[x] = a < 0 ? (x ? top[x - 1] : h * 0.5) : a;
    low[x] = b < 0 ? (x ? low[x - 1] : h) : b;
  }
  const smooth = (line: Float32Array, u: number, r: number) => {
    let [sum, n] = [0, 0];
    const c = Math.round(u * (w - 1));
    for (let x = Math.max(2, c - r); x <= Math.min(w - 3, c + r); x++) { sum += line[x]; n++; }
    return sum / n;
  };

  // Some photos look down on the shoe, which makes it seem taller than it is.
  const highest = (Math.max(...low) - Math.min(...top.subarray(2, w - 2))) / w;
  const squat = Math.min(1, (d.item.subcategory === 'loafers' ? 0.42 : 0.62) / highest);

  // How far around the toe each column is, so the photo is not smeared across the front.
  const FROM = 0.6;
  const around = (u: number) => {
    if (u <= FROM) return u;
    const arc = (to: number) => { let s = 0; for (let i = 0; i < 30; i++) { const [a, b] = [FROM + ((to - FROM) * i) / 30, FROM + ((to - FROM) * (i + 1)) / 30]; s += Math.hypot(b - a, widthAt(b) - widthAt(a)); } return s; };
    return FROM + (0.955 - FROM) * (arc(u) / arc(1));
  };

  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const [sp, cp] = [Math.sin(PITCH), Math.cos(PITCH)];
  interface V { x: number; y: number; z: number; tx: number; ty: number; light: number }
  const place = (u: number, side: number, up: number) => {
    // Along the foot, across it, and up, in units of the figure. The ankle is the origin.
    const [f, s, v] = [(u - 0.22) * LENGTH, side * LENGTH, up * LENGTH];
    const [X, Z] = [f * sin + s * cos, f * cos - s * sin];
    return { x: X, y: -v * cp + Z * sp, z: Z * cp + v * sp };
  };
  const grid: V[][] = [];
  for (let c = 0; c <= COLUMNS; c++) {
    // More columns towards the toe, where the outline turns fastest.
    const u = 1 - (1 - c / COLUMNS) ** 1.6;
    const half = widthAt(u);
    const t = around(u);
    const [lowU, topU] = [smooth(low, u, 3), smooth(top, u, 5)];
    const base = Math.min(0.035, Math.max(0, (h - lowU) / w));
    const tall = Math.max(0.03, ((lowU - topU) / w) * squat);
    const ring: V[] = [];
    for (let r = 0; r <= RING; r++) {
      const a = (r / RING) * Math.PI;
      const [across, rise] = [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, Math.sin(a) ** 0.85];
      const up = base + tall * rise;
      const narrow = 1 - 0.38 * Math.min(1, Math.max(0, (up - 0.17) / 0.25));
      const p = place(u, across * half * narrow, up);
      // On the sides the photo is used as it is. Over the top it is drawn out a little.
      const share = 0.45 * rise + 0.55 * (1 - Math.abs(1 - (2 * r) / RING));
      const column = Math.min(0.955, t + (u - t) * (1 - Math.abs(across)) * 0.6);
      const [a0, b0] = [smooth(top, column, 1) + 2, smooth(low, column, 1) - 3];
      ring.push({ ...p, tx: column * (w - 1), ty: b0 + (a0 - b0) * share, light: 1 });
    }
    grid.push(ring);
  }
  for (let c = 0; c <= COLUMNS; c++) for (let r = 0; r <= RING; r++) {
    const [a, b] = [grid[Math.min(COLUMNS, c + 1)][r], grid[Math.max(0, c - 1)][r]];
    const [p, q] = [grid[c][Math.min(RING, r + 1)], grid[c][Math.max(0, r - 1)]];
    const [ux, uy, uz, vx, vy, vz] = [a.x - b.x, a.y - b.y, a.z - b.z, p.x - q.x, p.y - q.y, p.z - q.z];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const n = (Math.hypot(nx, ny, nz) || 1) * (nz < 0 ? -1 : 1);
    [nx, ny, nz] = [nx / n, ny / n, nz / n];
    grid[c][r].light = 0.7 + 0.36 * Math.max(0, -nx * 0.35 - ny * 0.75 + nz * 0.56);
  }

  // Twice the size it is shown at, for clean edges.
  const px = scale * 2;
  const all = grid.flat();
  const pad = 2;
  const left = Math.min(...all.map((v) => v.x)) - pad;
  const up = Math.min(...all.map((v) => v.y)) - pad;
  const [W, H] = [Math.ceil((Math.max(...all.map((v) => v.x)) + pad - left) * px), Math.ceil((Math.max(...all.map((v) => v.y)) + pad - up) * px)];
  const out = new ImageData(W, H);
  const depth = new Float32Array(W * H).fill(-1e9);
  const triangle = (a: V, b: V, c: V) => {
    const [ax, ay, bx, by, cx, cy] = [(a.x - left) * px, (a.y - up) * px, (b.x - left) * px, (b.y - up) * px, (c.x - left) * px, (c.y - up) * px];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) return;
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)))];
    const [y0, y1] = [Math.max(0, Math.floor(Math.min(ay, by, cy))), Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const j = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
      const k = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
      const i = 1 - j - k;
      if (i < -0.01 || j < -0.01 || k < -0.01) continue;
      const z = a.z * i + b.z * j + c.z * k;
      const at = y * W + x;
      if (z <= depth[at]) continue;
      const tx = Math.min(w - 1.01, Math.max(0, a.tx * i + b.tx * j + c.tx * k));
      const ty = Math.min(h - 1.01, Math.max(0, a.ty * i + b.ty * j + c.ty * k));
      const light = a.light * i + b.light * j + c.light * k;
      const [X, Y] = [Math.floor(tx), Math.floor(ty)];
      const [fx, fy] = [tx - X, ty - Y];
      let [R, G, B, A] = [0, 0, 0, 0];
      for (const [q, g] of [[0, (1 - fx) * (1 - fy)], [1, fx * (1 - fy)], [w, (1 - fx) * fy], [w + 1, fx * fy]]) {
        const o = (Y * w + X + q) * 4;
        const m = data[o + 3] * g;
        R += data[o] * m; G += data[o + 1] * m; B += data[o + 2] * m; A += m;
      }
      if (A < 60) continue;
      depth[at] = z;
      out.data.set([(R / A) * light, (G / A) * light, (B / A) * light, 255], at * 4);
    }
  };
  for (let c = 0; c < COLUMNS; c++) for (let r = 0; r < RING; r++) {
    const [a, b, e, f] = [grid[c][r], grid[c + 1][r], grid[c][r + 1], grid[c + 1][r + 1]];
    triangle(a, b, e);
    triangle(b, f, e);
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  const lace = 0.36;
  const mouth = place(lace, 0, ((h - smooth(top, lace, 6)) / w) * squat);
  return { canvas, left, up, w: W / px, h: H / px, mouth };
}
