import { hexToLab, labToRgb, rgbToLab } from './color';
import type { ColorEdit } from '../types';

export const NO_EDIT: ColorEdit = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, turn: 0 };
export const isPlain = (e: ColorEdit) => !e.brightness && !e.contrast && !e.saturation && !e.warmth && !e.tint && !e.turn && !(e.from && e.to && e.from !== e.to);

/**
 * Changes the colours of a photo in place. Work happens in Lab, where lightness and colour are separate,
 * so folds and shadows stay. `from` and `to` move one fabric colour to its real one and leave prints of other colours alone.
 */
export function recolor(data: Uint8ClampedArray, e: ColorEdit) {
  const from = e.from && e.to ? hexToLab(e.from) : undefined;
  const to = e.from && e.to ? hexToLab(e.to) : undefined;
  let [sum, n] = [0, 0];
  if (e.contrast) for (let i = 0; i < data.length; i += 64) if (data[i + 3] > 128) { sum += rgbToLab(data[i], data[i + 1], data[i + 2])[0]; n++; }
  const middle = n ? sum / n : 50;
  const [lift, gain, chroma] = [e.brightness * 0.3, 1 + e.contrast / 140, 1 + e.saturation / 100];
  // Photos repeat colours a lot, so each one is worked out once.
  const seen = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 4) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let out = seen.get(key);
    if (out === undefined) {
      let [L, a, b] = rgbToLab(data[i], data[i + 1], data[i + 2]);
      if (from && to) {
        // Shadows of the same cloth differ in lightness more than in colour.
        const far = ((L - from[0]) * 0.45) ** 2 + (a - from[1]) ** 2 + (b - from[2]) ** 2;
        const share = Math.exp(-far / (2 * 24 ** 2));
        L += (to[0] - from[0]) * share;
        a += (to[1] - from[1]) * share;
        b += (to[2] - from[2]) * share;
      }
      L = middle + (L - middle) * gain + lift;
      a = a * chroma + e.tint * 0.16 + e.warmth * 0.03;
      b = b * chroma + e.warmth * 0.2;
      const [R, G, B] = labToRgb([Math.max(0, Math.min(100, L)), a, b]);
      out = (R << 16) | (G << 8) | B;
      seen.set(key, out);
    }
    data[i] = out >> 16;
    data[i + 1] = (out >> 8) & 255;
    data[i + 2] = out & 255;
  }
}

/** The photo with its edit applied, turned if asked, no larger than `max`. */
export function renderEdit(photo: ImageBitmap | HTMLCanvasElement, e: ColorEdit, max = Infinity, canvas = document.createElement('canvas')) {
  const scale = Math.min(1, max / Math.max(photo.width, photo.height));
  const [w, h] = [Math.round(photo.width * scale), Math.round(photo.height * scale)];
  const side = e.turn % 180 !== 0;
  [canvas.width, canvas.height] = side ? [h, w] : [w, h];
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((e.turn * Math.PI) / 180);
  ctx.drawImage(photo, -w / 2, -h / 2, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  recolor(pixels.data, e);
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
