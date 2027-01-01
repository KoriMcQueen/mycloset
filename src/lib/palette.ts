import type { ClothingItem, ItemColor } from '../types';
import { db, unpackImage } from '../db';
import { hexToLab, nameColor, rgbToLab, type Lab } from './color';
import { standIn } from './shade';

/** The most colours one garment is described by. */
export const MOST = 4;

const SHARE = 0.08;
const sq = (p: Lab, q: Lab) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

/** Whether two tones can be one cloth in light and in shade: lightness may differ a lot, the tint only a little. */
function sameCloth(p: Lab, q: Lab) {
  const [cp, cq] = [Math.hypot(p[1], p[2]), Math.hypot(q[1], q[2])];
  const [dark, light] = p[0] < q[0] ? [p, q] : [q, p];
  const dL = light[0] - dark[0];
  const tint = Math.hypot(p[1] - q[1], p[2] - q[2]);
  if (cp < 11 && cq < 11) return dL < (dark[0] < 30 ? 30 : 36) && tint < 13;
  const turn = Math.abs(((Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180) / Math.PI);
  const hue = Math.min(turn, 360 - turn);
  if (cp > 11 && cq > 11) return hue < (Math.min(cp, cq) < 20 ? 40 : 26) && dL < 38;
  // One of them has next to no colour: a deep shade or a shine of the other, or something else.
  return tint < 15 && dL < 26;
}

interface Tone { lab: Lab; rgb: number[]; n: number }

/** The cloths of a garment by how much of it they cover, with folds and shine counted as the cloth they are on. */
export function clothsOf(data: Uint8ClampedArray, k = 9): ItemColor[] {
  const opaque: number[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 230) opaque.push(i);
  if (!opaque.length) return [];
  const step = Math.max(1, Math.floor(opaque.length / 4000));
  const points: { lab: Lab; rgb: number[] }[] = [];
  for (let n = 0; n < opaque.length; n += step) {
    const rgb = [data[opaque[n]], data[opaque[n] + 1], data[opaque[n] + 2]];
    points.push({ rgb, lab: rgbToLab(rgb[0], rgb[1], rgb[2]) });
  }
  // Farthest-point start keeps the result the same on every run.
  let centers: Lab[] = [points[points.length >> 1].lab];
  while (centers.length < k) {
    let [far, most] = [points[0], 0];
    for (const p of points) { const d = Math.min(...centers.map((c) => sq(c, p.lab))); if (d > most) [far, most] = [p, d]; }
    if (most < 36) break;
    centers.push(far.lab);
  }
  let tones: Tone[] = [];
  for (let round = 0; round < 10; round++) {
    tones = centers.map(() => ({ lab: [0, 0, 0], rgb: [0, 0, 0], n: 0 }));
    for (const p of points) {
      let best = 0;
      for (let c = 1; c < centers.length; c++) if (sq(p.lab, centers[c]) < sq(p.lab, centers[best])) best = c;
      const s = tones[best];
      for (let j = 0; j < 3; j++) { s.lab[j] += p.lab[j]; s.rgb[j] += p.rgb[j]; }
      s.n++;
    }
    tones = tones.filter((s) => s.n).map((s) => ({ n: s.n, lab: s.lab.map((v) => v / s.n) as Lab, rgb: s.rgb.map((v) => v / s.n) }));
    centers = tones.map((s) => s.lab);
  }
  // The largest tone of a cloth stands for it, and the smaller ones that fit join it.
  const cloths: { top: Tone; n: number }[] = [];
  for (const tone of tones.sort((a, b) => b.n - a.n)) {
    const home = cloths.filter((c) => sameCloth(c.top.lab, tone.lab)).sort((a, b) => sq(a.top.lab, tone.lab) - sq(b.top.lab, tone.lab))[0];
    if (home) home.n += tone.n; else cloths.push({ top: tone, n: tone.n });
  }
  const hex = (v: number[]) => '#' + v.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
  const out: ItemColor[] = [];
  for (const { top, n } of cloths.sort((a, b) => b.n - a.n)) {
    const name = nameColor(top.lab);
    const twin = out.find((c) => c.name === name);
    if (twin) twin.ratio = +(twin.ratio + n / points.length).toFixed(2); else out.push({ name, hex: hex(top.rgb), ratio: +(n / points.length).toFixed(2) });
  }
  return out.sort((a, b) => b.ratio - a.ratio);
}

/**
 * The other colours to go with a main one that is already known and stays as it is.
 * `count` asks for that many in all. Without it, only the ones that cover a real part of the garment.
 */
export function othersFor(main: ItemColor, cloths: ItemColor[], count?: number): ItemColor[] {
  // A main colour corrected by hand may not be found in the photo. Then it describes the largest cloth.
  const near = () => cloths.filter((c) => sameCloth(hexToLab(c.hex), hexToLab(main.hex))).sort((a, b) => sq(hexToLab(a.hex), hexToLab(main.hex)) - sq(hexToLab(b.hex), hexToLab(main.hex)))[0];
  const own = standIn(main.name, main.hex) ? cloths[0] : cloths.find((c) => c.name === main.name) ?? near() ?? cloths[0];
  const rest = cloths.filter((c) => c !== own && c.name !== main.name);
  return count ? rest.slice(0, count - 1) : rest.filter((c) => c.ratio >= SHARE).slice(0, MOST - 1);
}

/** The cloths in an item's photo, as it looks after corrections. */
export async function clothsIn(item: ClothingItem) {
  const row = item.thumbId ? await db.images.get(item.thumbId) : undefined;
  if (!row || item.processing !== 'done') return [];
  const photo = await createImageBitmap(unpackImage(row));
  const canvas = Object.assign(document.createElement('canvas'), { width: photo.width, height: photo.height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0);
  photo.close();
  return clothsOf(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}

/** Colours from a photo for an item that has some already: the main one stays. Jewellery is one metal, and its shine is not another colour. */
export function paletteFor(item: ClothingItem, cloths: ItemColor[], count?: number): ItemColor[] {
  const main = item.colors[0] ?? cloths[0];
  if (!main) return [];
  return [main, ...(item.subcategory === 'jewelry' && !count ? [] : othersFor(main, cloths, count))];
}

let filling = false;
/** Fills in the colours beside the main one for items nobody has done it for. What the person chose is never touched. */
export async function fillPalettes() {
  if (filling) return;
  filling = true;
  try {
    const waiting = (await db.items.toArray()).filter((i) => (!i.palette || i.palette === 'auto') && !i.deletedAt && i.processing === 'done' && i.thumbId);
    for (const item of waiting) {
      // One at a time with a pause, so the screen keeps answering.
      await new Promise((r) => setTimeout(r, 30));
      const cloths = await clothsIn(item).catch(() => []);
      if (!cloths.length) continue;
      await db.items.where('id').equals(item.id).modify((now) => {
        if ((now.palette && now.palette !== 'auto') || now.thumbId !== item.thumbId) return;
        now.colors = paletteFor(now, cloths);
        now.palette = 'auto2';
      });
    }
  } finally {
    filling = false;
  }
}
