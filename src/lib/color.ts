import type { ColorName, ItemColor } from '../types';

export const SWATCH: Record<ColorName, string> = {
  black: '#17181a', gray: '#8d8f94', white: '#fafafa', beige: '#d8c7a9', brown: '#5f4636', burgundy: '#5c1524', red: '#b7262b', pink: '#e8a7b5',
  orange: '#d9682a', yellow: '#efd26b', olive: '#6b6a3b', green: '#2f6b46', lightblue: '#a9c8ee', blue: '#2f5fa8', navy: '#1f2747', purple: '#6a4c93',
};

export type Lab = [number, number, number];

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116);

export function rgbToLab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [linear(r / 255), linear(g / 255), linear(b / 255)];
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const gamma = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const g = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : ((116 * t - 16) * 27) / 24389);

export function labToRgb([L, a, b]: Lab): Lab {
  const y = (L + 16) / 116;
  const [X, Y, Z] = [0.95047 * g(y + a / 500), g(y), 1.08883 * g(y - b / 200)];
  return [gamma(3.2406 * X - 1.5372 * Y - 0.4986 * Z), gamma(-0.9689 * X + 1.8758 * Y + 0.0415 * Z), gamma(0.0557 * X - 0.204 * Y + 1.057 * Z)];
}

export const hexToLab = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return rgbToLab(n >> 16, (n >> 8) & 255, n & 255);
};

/** Everyday colour name for a fabric colour, by lightness, chroma and hue. */
export function nameColor([L, a, b]: Lab): ColorName {
  const C = Math.hypot(a, b);
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (L < 9 || (L < 22 && C < 9)) return 'black';
  const warm = h >= 30 && h < 100;
  if (C < (warm ? 5 : 7)) return L > 82 ? 'white' : L < 22 ? 'black' : 'gray';
  if (warm && L > 88 && C < 9) return 'white';
  if (h < 30 || h >= 340) {
    if (L < 36) return h < 30 && C < 16 && h > 20 ? 'brown' : 'burgundy';
    return L > 58 || (h >= 340 && L > 45) ? 'pink' : 'red';
  }
  if (h < 50) {
    if (C >= 45) return L > 58 ? 'orange' : 'red';
    return L > 70 ? 'pink' : 'brown';
  }
  if (h < 78) {
    if (C >= 45 && L > 48) return 'orange';
    return L > 64 ? 'beige' : 'brown';
  }
  if (h < 105) {
    if (L > 60 && C >= (h > 85 ? 26 : 32)) return 'yellow';
    return L > 64 ? 'beige' : h > 92 && C > 10 ? 'olive' : 'brown';
  }
  if (h < 125 && L < 60 && C < 42) return 'olive';
  if (h < 200) return h < 112 && L > 75 ? 'yellow' : 'green';
  if (h < 302 || (L < 30 && h < 312)) return L < 30 ? 'navy' : L > 66 ? 'lightblue' : 'blue';
  return 'purple';
}

/** The colour of a small patch of cloth. Folds make cloth look darker than it is, so its lighter half decides. */
export function clothColor(data: Uint8ClampedArray): { color: ColorName; hex: string } {
  const pixels = Array.from({ length: data.length / 4 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  const light = (p: number[]) => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2];
  const some = pixels.sort((a, b) => light(a) - light(b)).slice(Math.floor(pixels.length * 0.5), Math.ceil(pixels.length * 0.92));
  const [r, g, b] = [0, 1, 2].map((c) => some.reduce((n, p) => n + p[c], 0) / some.length);
  const name = nameColor(rgbToLab(r, g, b));
  // Dark green, navy and burgundy pass for black in a photo. A little more light tells them apart.
  const lit = rgbToLab(...([r, g, b].map((v) => Math.min(255, v * 1.7)) as Lab));
  return { color: name === 'black' && Math.hypot(lit[1], lit[2]) > 7 ? nameColor(lit) : name, hex: hex([r, g, b]) };
}

const dist = (p: Lab, q: Lab) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
const hex = (v: number[]) => '#' + v.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');

/** Up to three colours of the garment, dominant first. Transparent pixels are ignored. */
export function extractColors(data: Uint8ClampedArray, k = 5): ItemColor[] {
  const opaque: number[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 220) opaque.push(i);
  if (!opaque.length) return [];
  const step = Math.max(1, Math.floor(opaque.length / 5000));
  const rgb: number[][] = [];
  const lab: Lab[] = [];
  for (let n = 0; n < opaque.length; n += step) {
    const i = opaque[n];
    rgb.push([data[i], data[i + 1], data[i + 2]]);
    lab.push(rgbToLab(data[i], data[i + 1], data[i + 2]));
  }
  // Farthest-point start keeps the result the same on every run.
  const centers: Lab[] = [lab[Math.floor(lab.length / 2)]];
  const near = lab.map((p) => dist(p, centers[0]));
  while (centers.length < k) {
    let far = 0;
    for (let i = 1; i < near.length; i++) if (near[i] > near[far]) far = i;
    if (near[far] < 16) break;
    centers.push(lab[far]);
    lab.forEach((p, i) => (near[i] = Math.min(near[i], dist(p, lab[far]))));
  }
  const owner = new Uint8Array(lab.length);
  for (let round = 0; round < 12; round++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    lab.forEach((p, i) => {
      let best = 0;
      for (let c = 1; c < centers.length; c++) if (dist(p, centers[c]) < dist(p, centers[best])) best = c;
      owner[i] = best;
      const s = sum[best];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    });
    sum.forEach((s, c) => { if (s[3]) centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  // Folds and highlights split one fabric into several clusters: merge by name.
  const groups = new Map<ColorName, { sum: number[]; n: number; top: number }>();
  centers.forEach((center, c) => {
    const members = rgb.filter((_, i) => owner[i] === c);
    if (!members.length) return;
    const name = nameColor(center);
    const g = groups.get(name) ?? { sum: [0, 0, 0], n: 0, top: 0 };
    for (const m of members) for (let j = 0; j < 3; j++) g.sum[j] += m[j];
    g.n += members.length;
    groups.set(name, g);
  });
  return [...groups]
    .map(([name, g]) => ({ name, hex: hex(g.sum.map((v) => v / g.n)), ratio: +(g.n / rgb.length).toFixed(2) }))
    .sort((p, q) => q.ratio - p.ratio)
    .filter((c, i) => i === 0 || c.ratio >= 0.15)
    .slice(0, 3);
}
