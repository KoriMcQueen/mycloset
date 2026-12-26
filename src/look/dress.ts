import type { ClothingItem } from '../types';
import { readBottom, readTop, type BottomShape, type Point, type TopShape } from './anatomy';
import { layerOf, neckOf, opens, TORSO, type Neck } from './fit';
import { buildShoe } from './shoe';

/** The figure lives in a 600 x 960 space. Only clothes and bare arms and legs show: collar at the top, soles at the bottom. */
export const SPACE = { w: 600, h: 960 };
const CX = 300;
const SHOULDER = 104;
const WAIST = 344;
const HIP_HALF = 95;
const HEM = 890;
/** Where the ankles stand. Toes reach further down, as the figure is seen from a little above. */
const GROUND = 893;
const LONGEST = 462;
/** Widest the trouser legs stand at the hem, from the middle. */
const STANCE = 124;
/** How far each foot turns out, image left first. */
const TOES = [-0.3, 0.62] as const;

/** One flat piece, already in figure space. `puff` is how far its middle stands out. */
export interface Piece {
  canvas: HTMLCanvasElement; x: number; y: number; scale: number; puff: number;
  /** The outline that gives the piece its depth, when it is part of a larger one. */
  shape?: HTMLCanvasElement;
}

export interface Dressing { item: ClothingItem; image: ImageBitmap | HTMLCanvasElement }

type Ctx = CanvasRenderingContext2D;
type Paint = (ctx: Ctx) => void;
interface Look { shadow?: number; shape?: HTMLCanvasElement; /** Rows between which the shadow comes in. */ fade?: [number, number] }

/** Photos can carry an empty margin, which would leave gaps between garments. */
function trim({ item, image }: Dressing): Dressing {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(image, 0, 0);
  const cut = crop(canvas, 1, 90, 0);
  return { item, image: cut?.canvas ?? image };
}

export function dress(photos: Dressing[], scale: number): Piece[] {
  const items = photos.map(trim);
  const pieces: Piece[] = [];
  const sheet = (paint?: Paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = SPACE.w * scale;
    canvas.height = SPACE.h * scale;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(scale, scale);
    paint?.(ctx);
    return canvas;
  };
  const stamp = (ctx: Ctx, canvas: HTMLCanvasElement) => ctx.drawImage(canvas, 0, 0, SPACE.w, SPACE.h);
  // Everything already placed, used to keep contact shadows on the figure.
  const under = sheet();
  const push = (canvas: HTMLCanvasElement, puff: number, shape?: HTMLCanvasElement) => {
    const cut = crop(canvas, scale, 4, 4, shape);
    if (cut) pieces.push({ ...cut, scale, puff });
  };
  const add = (what: Paint | HTMLCanvasElement, puff: number, { shadow = 0, shape, fade }: Look = {}) => {
    const canvas = typeof what === 'function' ? sheet(what) : what;
    if (shadow) {
      push(sheet((ctx) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.shadowColor = `rgb(0 0 0 / ${shadow})`;
        ctx.shadowBlur = 13 * scale;
        // Safari has no canvas blur filter; a shadow cast from off the canvas does the same.
        ctx.shadowOffsetX = canvas.width * 2;
        ctx.shadowOffsetY = 4 * scale;
        ctx.drawImage(canvas, -canvas.width * 2, 0);
        ctx.shadowColor = 'transparent';
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(under, 0, 0);
        if (fade) {
          const ramp = ctx.createLinearGradient(0, fade[0] * scale, 0, fade[1] * scale);
          ramp.addColorStop(0, 'rgb(0 0 0 / 0)');
          ramp.addColorStop(1, '#000');
          ctx.fillStyle = ramp;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }), puff * 0.9, shape);
    }
    push(canvas, puff, shape);
    stamp(under.getContext('2d')!, canvas);
  };

  const of = (...c: ClothingItem['category'][]) => items.filter(({ item }) => c.includes(item.category));
  const sub = (s: ClothingItem['subcategory']) => items.filter(({ item }) => item.subcategory === s);

  // Tops, from the skin outwards.
  const tops = of('top', 'outerwear').sort((a, b) => layerOf(a.item) - layerOf(b.item))
    .map((d) => ({ ...d, shape: shapeOf(d) }));
  const overall = of('dress')[0];
  const bottom = of('bottom')[0];
  const bottomFit = bottom && fitBottom(bottom);
  const overallFit = overall && fitOverall(overall);
  const belt = sub('belt')[0];
  const placed = tops.map((top, n) => {
    const over = tops[n + 1];
    const half = ((top.item.subcategory && TORSO[top.item.subcategory]) ?? 102) * (over ? 0.94 : 1);
    const k = half / top.shape.half;
    // Long shirts end at the hip, however tall the photo is.
    const length = (top.shape.hem - top.shape.shoulder) * k;
    const ky = k * Math.max(0.8, Math.min(1, (LONGEST - SHOULDER) / length));
    return { ...top, k, ky, half, over, open: n > 0 && opens(top.item), x: CX - top.shape.cx * k, y: SHOULDER - top.shape.shoulder * ky };
  });
  const first = placed[0];
  const tuck = !!first && !!bottom && !(first.item.subcategory === 'shirt' && !first.shape.longSleeves)
    && first.item.subcategory !== 'sweatshirt' && !first.open
    && (bottom.item.subcategory === 'trousers' || (first.item.subcategory === 'shirt' && (!!belt || sub('tie').length > 0)));
  for (const p of placed) {
    // A tucked shirt has to reach the waistband, and a cropped layer still ends near the waist.
    const tucked = p === first && tuck;
    const reach = (WAIST + (tucked ? 18 : 10) - SHOULDER) / (p.shape.hem - p.shape.shoulder);
    p.ky = Math.max(p.ky, Math.min(reach, p.k * (tucked ? 1.4 : 1.25)));
    p.y = SHOULDER - p.shape.shoulder * p.ky;
  }

  // Sleeves show unless a layer over them has sleeves as long.
  const bare = placed.map((p, n) => !!p.shape.cuffs && !placed.slice(n + 1).some((q) => q.shape.cuffs && (q.shape.longSleeves || !p.shape.longSleeves)));
  const hems = placed.filter((p) => !(p === first && tuck)).map((p) => p.y + p.shape.hem * p.ky);
  // Hands rest in the pockets, just under the hem.
  const pocket = Math.min(436, Math.max(WAIST + 14, ...hems.map((y) => y - 6)));
  const joints = ([-1, 1] as const).map((side): Joints => ({
    shoulder: { x: CX + side * 90, y: SHOULDER + 32 }, elbow: { x: CX + side * 134, y: SHOULDER + 178 + (pocket - WAIST) * 0.25 }, wrist: { x: CX + side * 113, y: pocket + 24 },
  }));

  const legs = overallFit?.legs ?? bottomFit?.legs ?? [CX - 52, CX + 52];
  add((ctx) => drawFloor(ctx, legs), 1);
  const bareLegs = !overallFit && !bottomFit?.long;
  if (bareLegs) add((ctx) => drawLegs(ctx, legs), 30);
  const shoe = of('shoes')[0];
  if (shoe) [0, 1].forEach((n) => {
    const s = buildShoe(shoe, TOES[n], scale);
    const x = legs[n];
    add((ctx) => { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(s.canvas, x + s.left, GROUND + s.up, s.w, s.h); }, 14);
    if (bareLegs) add((ctx) => drawSock(ctx, x, { x: x + s.mouth.x * 0.45, y: GROUND + s.mouth.y }), 14);
  });

  // The inside of each collar shows behind whatever is worn under it.
  for (const p of [...placed].reverse()) {
    if (p === first) continue;
    add((ctx) => { neckPath(ctx, p, neckOf(p.item), 1.15); ctx.clip(); drawTop(ctx, p); }, 26);
  }

  const drawBottom = () => bottomFit && add((ctx) => bottomFit.paint(ctx), 38, { shadow: 0.3 });
  if (!tuck) drawBottom();
  const necklaces = sub('jewelry').filter(({ image }) => image.height > image.width * 1.3);
  const wristwear = sub('jewelry').filter((j) => !necklaces.includes(j));
  const tie = sub('tie')[0];
  const bag = of('bag')[0];
  let armed = false;

  for (const [n, p] of placed.entries()) {
    const whole = sheet((ctx) => { drawTop(ctx, p); if (n > 0) hole(ctx, (c) => neckPath(c, p, neckOf(p.item))); });
    const armpit = p.y + p.shape.armpit * p.ky;
    const body = p.shape.cuffs ? sheet((ctx) => { bodyPath(ctx, p, 12); ctx.clip(); stamp(ctx, whole); }) : whole;
    // Depth comes from body and shoulders together, so no crease runs around the armhole.
    const form = p.shape.cuffs ? sheet((ctx) => { stamp(ctx, body); ctx.beginPath(); ctx.rect(0, 0, SPACE.w, armpit); ctx.clip(); stamp(ctx, whole); }) : undefined;
    if (p.open) {
      for (const side of [-1, 1] as const) add(sheet((ctx) => drawFront(ctx, body, p, side)), 40, { shadow: 0.42, shape: form && sheet((ctx) => drawFront(ctx, form, p, side)) });
    } else if (n === 0 && tuck) {
      add(sheet((ctx) => drawTucked(ctx, body, p)), 44, { shape: form && sheet((ctx) => drawTucked(ctx, form, p)) });
      drawBottom();
      if (belt) add((ctx) => { drawBelt(ctx, belt.item, bottomFit!.waistHalf); ctx.globalCompositeOperation = 'destination-in'; stamp(ctx, under); }, 40, { shadow: 0.3 });
    } else {
      add(body, 44 + n, { shadow: 0.34, shape: form });
    }
    if (n === 0 && tie) add((ctx) => drawTie(ctx, tie, p), 47, { shadow: 0.3 });
    if (!p.open && !placed.slice(n + 1).some((q) => !q.open)) necklaces.forEach((j, i) => add((ctx) => drawNecklace(ctx, j, p, i), 49, { shadow: 0.3 }));
    if (!bare[n]) continue;
    if (!armed) {
      if (bag) add((ctx) => drawBag(ctx, bag), 34, { shadow: 0.35 });
      if (!p.shape.longSleeves) drawArms(([0, 1] as const).map((i) => p.y + p.shape.cuffs![i].y * p.ky - 26));
      armed = true;
    }
    ([-1, 1] as const).forEach((side, i) => {
      const cloth = sheet((ctx) => { bodyPath(ctx, p, -1, side); ctx.clip(); stamp(ctx, whole); });
      const path = pose(p, side, joints[i]);
      const sleeve = bend(cloth, path, scale);
      const root = sheet((ctx) => { stamp(ctx, sleeve); ctx.beginPath(); ctx.rect(0, 0, SPACE.w, armpit); ctx.clip(); stamp(ctx, body); });
      if (p.shape.longSleeves) joints[i] = { ...joints[i], elbow: path.points[Math.floor(path.points.length * 0.6)], wrist: path.points[path.points.length - 1] };
      if (p.shape.longSleeves) add((ctx) => drawHand(ctx, joints[i], side, pocket), 16, { shadow: 0.25 });
      add(sleeve, 30, { shadow: 0.42, shape: root, fade: [SHOULDER + 20, armpit + 14] });
    });
  }
  if (!armed) {
    if (bag) add((ctx) => drawBag(ctx, bag), 34, { shadow: 0.35 });
    drawArms([0, 0]);
  }
  if (overallFit) add((ctx) => overallFit.paint(ctx), 47, { shadow: 0.32 });

  /** `from` is the row where each arm comes into view. */
  function drawArms(from: number[]) {
    joints.forEach((j, i) => {
      const side = i ? 1 : -1;
      add((ctx) => { ctx.beginPath(); ctx.rect(0, from[i], SPACE.w, SPACE.h); ctx.clip(); drawArm(ctx, j); }, 22, { shadow: 0.3, fade: [SHOULDER + 60, SHOULDER + 130] });
      add((ctx) => drawHand(ctx, j, side, pocket), 16, {});
    });
  }

  // Below the cuff, where a wrist shows.
  const down = placed.some((p, n) => bare[n] && p.shape.longSleeves) ? 11 : -6;
  const watch = sub('watch')[0];
  if (watch) add((ctx) => atWrist(ctx, watch.image, joints[1], 25, down), 20, { shadow: 0.3 });
  wristwear.forEach((j, n) => add((ctx) => atWrist(ctx, j.image, joints[0], 28, down - n * 10, true), 20, { shadow: 0.3 }));
  return pieces;
}

/** Photos where the sleeves lie against the torso can carry its real width in `fit`. */
function shapeOf({ item, image }: Dressing): TopShape {
  const shape = readTop(image, image.width, image.height, item.subcategory === 'tank' || item.fit?.sleeveless, item.fit?.half);
  if (item.fit?.shoulder) shape.shoulder = item.fit.shoulder * image.height;
  const long = item.category === 'outerwear' || item.subcategory === 'sweatshirt' || item.subcategory === 'knit' || item.subcategory === 'cardigan';
  return { ...shape, longSleeves: !!shape.cuffs && (long || shape.longSleeves) };
}

type Placed = { image: Dressing['image']; item: ClothingItem; shape: TopShape; k: number; ky: number; half: number; x: number; y: number };

/** Removes what `shape` outlines. */
function hole(ctx: CanvasRenderingContext2D, shape: (c: CanvasRenderingContext2D) => void) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  shape(ctx);
  ctx.fill();
  ctx.restore();
}
function neckPath(ctx: CanvasRenderingContext2D, p: Placed, neck: Neck, grow = 1) {
  const [w, h] = [p.image.width * p.k, p.image.height * p.ky];
  const [rx, ry] = [neck.rx * w * grow, neck.ry * h * grow];
  ctx.beginPath();
  ctx.moveTo(CX - rx, p.y - 4);
  if (neck.v) { ctx.lineTo(CX - rx * 0.85, p.y + ry * 0.3); ctx.lineTo(CX, p.y + ry); ctx.lineTo(CX + rx * 0.85, p.y + ry * 0.3); } else ctx.bezierCurveTo(CX - rx, p.y + ry * 1.25, CX + rx, p.y + ry * 1.25, CX + rx, p.y - 4);
  ctx.lineTo(CX + rx, p.y - 4);
  ctx.closePath();
}

function drawTop(ctx: Ctx, p: Placed) {
  ctx.drawImage(p.image, p.x, p.y, p.image.width * p.k, p.image.height * p.ky);
}

/** The body of a top without its sleeves, or with `side` one of the sleeves without the body. */
function bodyPath(ctx: Ctx, p: Placed, extra: number, side?: -1 | 1) {
  const edges = p.shape.edges!;
  const rows = edges[0].length;
  const { shoulder, armpit } = p.shape;
  // The two parts overlap below the shoulder, where a turned sleeve would leave a gap.
  const lap = (row: number) => (row < shoulder ? 0 : row < armpit ? Math.min(1, ((row - shoulder) / (armpit - shoulder)) * 2.5) : row < armpit * 1.1 ? 0.3 : 0);
  const at = (s: -1 | 1, row: number): [number, number] => [CX + s * (edges[s < 0 ? 0 : 1][row] * p.k + extra * lap(row)), p.y + row * p.ky];
  ctx.beginPath();
  if (side) {
    ctx.moveTo(CX + side * 400, p.y);
    for (let row = 0; row < rows; row += 2) ctx.lineTo(...at(side, row));
    ctx.lineTo(CX + side * 400, p.y + rows * p.ky);
  } else {
    for (let row = 0; row < rows; row += 2) ctx.lineTo(...at(-1, row));
    for (let row = rows - 1; row >= 0; row -= 2) ctx.lineTo(...at(1, row));
  }
  ctx.closePath();
}

/** Copies a sheet row by row. `map` gives, for a row, spans to take and where to put them. */
function byRow(ctx: Ctx, from: HTMLCanvasElement, map: (y: number) => [x0: number, x1: number, to0: number, to1: number][] | undefined) {
  const px = ctx.getTransform().a;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Whole device pixels, so no seams show between rows.
  for (let line = 0; line < from.height; line++) {
    for (const [x0, x1, to0, to1] of map(line / px) ?? []) ctx.drawImage(from, x0 * px, line, (x1 - x0) * px, 1, to0 * px, line, (to1 - to0) * px, 1);
  }
  ctx.restore();
}

/** Tucked in: rows narrow towards the waistband. */
function drawTucked(ctx: Ctx, from: HTMLCanvasElement, p: Placed) {
  const start = WAIST - 90;
  byRow(ctx, from, (y) => {
    if (y > WAIST + 14) return undefined;
    const t = Math.max(0, (y - start) / (WAIST - start));
    const s = 1 - (1 - Math.min(1, (HIP_HALF + 1) / p.half)) * Math.min(1, t * t);
    return [[0, SPACE.w, CX - CX * s, CX + CX * s]];
  });
}

/** One front of an open layer. It wraps around the side, so its outer edge stays and it looks narrower. */
function drawFront(ctx: Ctx, from: HTMLCanvasElement, p: Placed, side: -1 | 1) {
  const bottom = p.y + p.shape.hem * p.ky;
  byRow(ctx, from, (y) => {
    const t = Math.max(0, Math.min(1, (y - SHOULDER) / (bottom - SHOULDER)));
    const gap = 13 + 17 * Math.sin(t * 2.1);
    const edge = p.half * 0.92;
    return side < 0
      ? [[0, CX - edge, 0, CX - edge], [CX - edge, CX, CX - edge, CX - gap]]
      : [[CX, CX + edge, CX + gap, CX + edge], [CX + edge, SPACE.w, CX + edge, SPACE.w]];
  });
}

interface Joints { shoulder: Point; elbow: Point; wrist: Point }
/** A sleeve as it lies in the photo (straight from `root` along `heading`) and the line it should follow. */
interface Path { root: Point; heading: Point; points: Point[]; step: number }

const PARTS = 30;
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/** Lets a sleeve hang from the shoulder. Long ones bend at the elbow and end at the wrist. */
function pose(p: Placed, side: -1 | 1, { elbow, wrist }: Joints): Path {
  const cuff = p.shape.cuffs![side < 0 ? 0 : 1];
  const root = { x: CX + side * p.half * 0.88, y: SHOULDER + (p.shape.armpit - p.shape.shoulder) * p.ky * 0.2 };
  const end = { x: p.x + cuff.x * p.k, y: p.y + cuff.y * p.ky };
  const length = Math.hypot(end.x - root.x, end.y - root.y);
  const heading = { x: (end.x - root.x) / length, y: (end.y - root.y) / length };
  // Angles from straight down, positive away from the body.
  const start = Math.atan2(heading.x * side, heading.y);
  const step = length / PARTS;
  const trace = (upper: number, fore: number, size: number) => {
    const points = [root];
    for (let i = 0; i < PARTS; i++) {
      const t = (i + 0.5) / PARTS;
      const a = p.shape.longSleeves
        ? start + (upper - start) * ease(t / 0.3) + (fore - upper) * ease((t - 0.42) / 0.28)
        : start + (upper - start) * ease(t / 0.75);
      const from = points[i];
      points.push({ x: from.x + Math.sin(a) * side * step * size, y: from.y + Math.cos(a) * step * size });
    }
    return points;
  };
  if (!p.shape.longSleeves) {
    const upper = Math.atan2((elbow.x - root.x) * side, elbow.y - root.y);
    return { root, heading, step, points: trace(Math.min(start, upper + 0.04), 0, 0.97) };
  }
  let best = { cost: Infinity, points: [] as Point[] };
  for (let upper = 0; upper <= 0.6; upper += 0.05) for (let fore = -0.75; fore <= 0.15; fore += 0.05) for (const size of [0.76, 0.82, 0.88, 0.94, 1, 1.06, 1.12]) {
    const points = trace(upper, fore, size);
    const tip = points[PARTS];
    const cost = Math.hypot(tip.x - wrist.x, tip.y - wrist.y) + Math.abs(size - 1) * 60 + Math.abs(upper - fore - 0.38) * 40;
    if (cost < best.cost) best = { cost, points };
  }
  return { root, heading, step, points: best.points };
}

/** Redraws a straight sleeve along its path. Every pixel looks up the cloth at the same distance along and beside the line. */
function bend(cloth: HTMLCanvasElement, { root, heading, points, step }: Path, scale: number) {
  const [W, H] = [cloth.width, cloth.height];
  const from = cloth.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const reach = 95;
  const [x0, x1] = [Math.max(0, Math.floor((Math.min(...points.map((q) => q.x)) - reach) * scale)), Math.min(W, Math.ceil((Math.max(...points.map((q) => q.x)) + reach) * scale))];
  const [y0, y1] = [Math.max(0, Math.floor((Math.min(...points.map((q) => q.y)) - reach) * scale)), Math.min(H, Math.ceil((Math.max(...points.map((q) => q.y)) + reach) * scale))];
  const out = new ImageData(x1 - x0, y1 - y0);
  const segments = points.slice(1).map((b, i) => {
    const a = points[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: a.x, y: a.y, dx: (b.x - a.x) / l, dy: (b.y - a.y) / l, l };
  });
  const last = segments.length - 1;
  // Neighbouring pixels are close to the same stretch, so each small tile looks for it only once.
  const TILE = 6;
  const across = Math.ceil((x1 - x0) / TILE);
  const nearest = new Int16Array(across * Math.ceil((y1 - y0) / TILE)).fill(-1);
  for (let i = 0; i < nearest.length; i++) {
    const [px, py] = [(x0 + ((i % across) + 0.5) * TILE) / scale, (y0 + (Math.floor(i / across) + 0.5) * TILE) / scale];
    let best = (reach + 8) ** 2;
    segments.forEach((s, n) => { const d = (px - s.x - (s.dx * s.l) / 2) ** 2 + (py - s.y - (s.dy * s.l) / 2) ** 2; if (d < best) { best = d; nearest[i] = n; } });
    // Cloth beyond the ends still belongs to the first and last stretch.
    if (nearest[i] < 0 && (px - root.x) * heading.x + (py - root.y) * heading.y < 0) nearest[i] = 0;
  }
  // The first stretch runs back into the shoulder and the last one past the cuff.
  for (let Y = y0; Y < y1; Y++) for (let X = x0; X < x1; X++) {
    const guess = nearest[Math.floor((Y - y0) / TILE) * across + Math.floor((X - x0) / TILE)];
    if (guess < 0) continue;
    const [px, py] = [(X + 0.5) / scale, (Y + 0.5) / scale];
    let [near, along, beside] = [Infinity, 0, 0];
    for (let i = Math.max(0, guess - 3); i <= Math.min(last, guess + 3); i++) {
      const s = segments[i];
      const [vx, vy] = [px - s.x, py - s.y];
      let t = vx * s.dx + vy * s.dy;
      if (t < 0 && i > 0) t = 0;
      if (t > s.l && i < last) t = s.l;
      const [ex, ey] = [vx - t * s.dx, vy - t * s.dy];
      const d = ex * ex + ey * ey;
      if (d < near) { near = d; along = i * step + (t < 0 || t > s.l ? (t < 0 ? t : step + t - s.l) : (t / s.l) * step); beside = Math.sign(s.dx * vy - s.dy * vx) * Math.sqrt(d); }
    }
    const sx = (root.x + heading.x * along - heading.y * beside) * scale - 0.5;
    const sy = (root.y + heading.y * along + heading.x * beside) * scale - 0.5;
    const [ix, iy] = [Math.floor(sx), Math.floor(sy)];
    if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) continue;
    const [fx, fy] = [sx - ix, sy - iy];
    let [r, g, b, a] = [0, 0, 0, 0];
    for (let q = 0; q < 4; q++) {
      const o = ((iy + (q >> 1)) * W + ix + (q & 1)) * 4;
      const m = from[o + 3] * (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy);
      r += from[o] * m; g += from[o + 1] * m; b += from[o + 2] * m; a += m;
    }
    if (a < 1) continue;
    const o = ((Y - y0) * out.width + X - x0) * 4;
    out.data[o] = r / a; out.data[o + 1] = g / a; out.data[o + 2] = b / a; out.data[o + 3] = a;
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d', { willReadFrequently: true })!.putImageData(out, x0, y0);
  return canvas;
}

function fitBottom({ image, item }: Dressing) {
  const shape: BottomShape = readBottom(image, image.width, image.height);
  const long = item.subcategory !== 'shorts' && item.subcategory !== 'skirt';
  const sy = long ? (HEM - WAIST) / image.height : (HIP_HALF + 10) / shape.waistHalf;
  const sx = Math.min(1.22 * sy, Math.max(0.86 * sy, HIP_HALF / shape.waistHalf));
  // Wide legs are spread out in photos. On a standing person they hang closer together.
  const spread = long ? Math.max(0, shape.outer * sx - STANCE) : 0;
  const close = Math.min(spread, shape.inner * sx * 0.72);
  const slim = (shape.outer * sx - spread) / (shape.outer * sx - close);
  const x = CX - shape.cx * sx;
  const crotch = WAIST + shape.crotch * sy;
  const legX = (l: number) => { const at = x + l * sx - CX; return CX + (at - Math.sign(at) * close) * slim; };
  return {
    waistHalf: shape.waistHalf * sx,
    long,
    legs: shape.legs.map(legX) as [number, number],
    paint: (ctx: Ctx) => {
      const flat = document.createElement('canvas');
      flat.width = ctx.canvas.width;
      flat.height = ctx.canvas.height;
      const c = flat.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.setTransform(ctx.getTransform());
      c.drawImage(image, x, WAIST, image.width * sx, image.height * sy);
      byRow(ctx, flat, (y) => {
        const t = ease((y - crotch + 60) / (HEM - crotch));
        const [shift, m] = [close * t, 1 - (1 - slim) * t];
        // Each leg moves on its own, so the space between them closes.
        return shift < 0.5 && m > 0.995 ? [[0, SPACE.w, 0, SPACE.w]]
          : [[0, CX - shift, CX + (shift - CX) * m, CX], [CX + shift, SPACE.w, CX, CX + (CX - shift) * m]];
      });
    },
  };
}

function fitOverall({ image }: Dressing) {
  const shape = readBottom(image, image.width, image.height);
  const s = (HEM - 92) / image.height;
  const x = CX - (image.width * s * 1.1) / 2;
  return {
    legs: shape.legs.map((l) => x + l * s * 1.1) as [number, number],
    paint: (ctx: CanvasRenderingContext2D) => ctx.drawImage(image, x, 92, image.width * s * 1.1, image.height * s),
  };
}

const SKIN = ['#8d6a53', '#a37d63', '#b68e73', '#c39c81', '#cba68b'];

/** A round limb: the same line drawn narrower and lighter each time. */
function limb(ctx: Ctx, points: Point[], widths: number[], tones = SKIN) {
  tones.forEach((tone, n) => {
    const f = 1 - n * 0.17;
    ctx.fillStyle = tone;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.5);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const r = (widths[i - 1] + (widths[i] - widths[i - 1]) * t) / 2;
        ctx.beginPath();
        // Light comes from the upper left.
        ctx.arc(a.x + (b.x - a.x) * t - (1 - f) * r * 0.25, a.y + (b.y - a.y) * t, r * f, 0, 7);
        ctx.fill();
      }
    }
  });
}

/** Points along a curve that passes near the middle one, so elbows are not sharp. */
function curve(a: Point, b: Point, c: Point, n = 14) {
  const pull = { x: b.x * 1.6 - (a.x + c.x) * 0.3, y: b.y * 1.6 - (a.y + c.y) * 0.3 };
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    return { x: a.x * p + pull.x * q + c.x * r, y: a.y * p + pull.y * q + c.y * r };
  });
}

function drawArm(ctx: Ctx, { shoulder, elbow, wrist }: Joints) {
  const points = curve(shoulder, elbow, wrist);
  limb(ctx, points, points.map((_, i) => { const t = i / (points.length - 1); return 47 - 11 * t - 11 * ease((t - 0.45) / 0.55); }));
}

/** The back of the hand, going into the trouser pocket. */
function drawHand(ctx: Ctx, { elbow, wrist }: Joints, side: -1 | 1, pocket: number) {
  const d = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) || 1;
  const dir = { x: (wrist.x - elbow.x) / d, y: (wrist.y - elbow.y) / d };
  const at = (t: number) => ({ x: wrist.x + dir.x * t, y: wrist.y + dir.y * t });
  ctx.save();
  // The pocket opening slants from the waistband to the side seam.
  ctx.beginPath();
  ctx.moveTo(CX + side * 72, pocket - 60);
  ctx.lineTo(CX + side * 74, pocket + 6);
  ctx.quadraticCurveTo(CX + side * 82, pocket + 34, CX + side * 103, pocket + 60);
  ctx.lineTo(CX + side * 180, pocket + 90);
  ctx.lineTo(CX + side * 180, pocket - 60);
  ctx.closePath();
  ctx.clip();
  limb(ctx, [at(-12), at(8), { x: CX + side * 98, y: pocket + 46 }, { x: CX + side * 82, y: pocket + 66 }], [25, 26, 33, 28]);
  ctx.restore();
}

function drawLegs(ctx: Ctx, legs: [number, number]) {
  legs.forEach((x, n) => {
    const side = n ? 1 : -1;
    limb(ctx, [{ x: CX + side * 46, y: 440 }, { x: (x + CX + side * 56) / 2, y: 640 }, { x: (x * 2 + CX + side * 56) / 3, y: 720 }, { x, y: 860 }], [84, 55, 58, 36]);
  });
}

function drawSock(ctx: Ctx, x: number, mouth: Point) {
  ctx.beginPath();
  ctx.rect(0, 0, SPACE.w, mouth.y + 4);
  ctx.clip();
  limb(ctx, [{ x, y: 792 }, { x, y: 800 }, { x: (x + mouth.x) / 2, y: 850 }, { x: mouth.x, y: mouth.y + 10 }], [43, 43, 37, 40], ['#b9b8b6', '#d2d1cf', '#e4e3e1', '#efeeec', '#f6f5f3']);
}

function drawFloor(ctx: Ctx, legs: [number, number]) {
  for (const x of legs) {
    ctx.save();
    ctx.translate(x + Math.sign(x - CX) * 12, GROUND + 26);
    ctx.scale(1, 0.32);
    const soft = ctx.createRadialGradient(0, 0, 8, 0, 0, 82);
    soft.addColorStop(0, 'rgb(0 0 0 / 0.34)');
    soft.addColorStop(0.55, 'rgb(0 0 0 / 0.14)');
    soft.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = soft;
    ctx.fillRect(-90, -90, 180, 180);
    ctx.restore();
  }
}

function drawBelt(ctx: CanvasRenderingContext2D, item: ClothingItem, half: number) {
  const [l, w, y, h] = [CX - half - 1, half * 2 + 2, WAIST + 3, 17];
  ctx.fillStyle = item.colors[0]?.hex ?? '#1a1a1a';
  ctx.beginPath();
  ctx.roundRect(l, y, w, h, 3);
  ctx.fill();
  const shine = ctx.createLinearGradient(0, y, 0, y + h);
  shine.addColorStop(0, 'rgb(255 255 255 / 0.22)');
  shine.addColorStop(0.4, 'rgb(255 255 255 / 0)');
  shine.addColorStop(1, 'rgb(0 0 0 / 0.3)');
  ctx.fillStyle = shine;
  ctx.fill();
  ctx.strokeStyle = '#d4d6d9';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(CX - 13, y - 2.5, 26, h + 5, 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(CX - 13, y + h / 2);
  ctx.lineTo(CX + 9, y + h / 2);
  ctx.stroke();
}

function drawTie(ctx: CanvasRenderingContext2D, { image }: Dressing, p: Placed) {
  // The loop at the top of the photo is under the collar.
  const loop = 0.29;
  const top = p.y + neckOf(p.item).ry * p.image.height * p.ky * 0.62;
  const h = 285;
  const k = h / (image.height * (1 - loop));
  ctx.drawImage(image, 0, image.height * loop, image.width, image.height * (1 - loop), CX - (image.width * k) / 2, top, image.width * k, h);
}

function drawNecklace(ctx: CanvasRenderingContext2D, { image }: Dressing, p: Placed, n: number) {
  const [w, h] = [60 - n * 8, 122 + n * 26];
  // The chain comes out from inside the collar.
  ctx.drawImage(image, CX - w / 2, p.y + neckOf(p.item).ry * p.image.height * p.ky * 0.35, w, h);
}

function atWrist(ctx: CanvasRenderingContext2D, image: Dressing['image'], { elbow, wrist }: Joints, width: number, along: number, band = false) {
  const angle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) - Math.PI / 2;
  const h = (width / image.width) * image.height;
  ctx.translate(wrist.x, wrist.y);
  ctx.rotate(angle);
  if (band) {
    // Only the front of the ring is in view.
    const front = 0.45;
    ctx.drawImage(image, 0, image.height * front, image.width, image.height * (1 - front), -width / 2, 2 + along, width, Math.max(7, h * (1 - front)));
  } else {
    ctx.beginPath();
    ctx.rect(-width, along - 13, width * 2, 32);
    ctx.clip();
    ctx.drawImage(image, -width / 2, along + 3 - h / 2, width, h);
  }
}

function drawBag(ctx: CanvasRenderingContext2D, { image, item }: Dressing) {
  const [w, x, y] = [118, CX - 176, 372];
  ctx.strokeStyle = item.colors[0]?.hex ?? '#1a1a1a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(CX + 62, 100);
  ctx.quadraticCurveTo(CX - 10, 250, x + 62, y + 22);
  ctx.stroke();
  ctx.drawImage(image, x, y, w, (w / image.width) * image.height);
}

function crop(canvas: HTMLCanvasElement, scale: number, solid = 4, pad = 4, shape?: HTMLCanvasElement) {
  const { width, height } = canvas;
  const { data } = (shape ?? canvas).getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] < solid) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return undefined;
  [x0, y0, x1, y1] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(width, x1 + pad), Math.min(height, y1 + pad)];
  const copy = (from: HTMLCanvasElement) => {
    const out = document.createElement('canvas');
    out.width = x1 - x0;
    out.height = y1 - y0;
    out.getContext('2d', { willReadFrequently: true })!.drawImage(from, -x0, -y0);
    return out;
  };
  return { canvas: copy(canvas), shape: shape && copy(shape), x: x0 / scale, y: y0 / scale };
}
