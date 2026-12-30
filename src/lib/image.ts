const FULL = 1200;
const CUTOUT = 1024;
const THUMB = 540;

function canvasOf(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! };
}

const encode = (canvas: HTMLCanvasElement, type: string, quality = 0.88) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode-failed'))), type, quality));

/** WebP where the browser can write it. Safari falls back to PNG, which also keeps transparency. */
const encodeCutout = (canvas: HTMLCanvasElement) => encode(canvas, 'image/webp');

function draw(source: ImageBitmap | HTMLCanvasElement, box: { x: number; y: number; w: number; h: number }, max: number) {
  const scale = Math.min(1, max / Math.max(box.w, box.h));
  const out = canvasOf(box.w * scale, box.h * scale);
  out.ctx.imageSmoothingQuality = 'high';
  out.ctx.drawImage(source, box.x, box.y, box.w, box.h, 0, 0, out.canvas.width, out.canvas.height);
  return out;
}

const whole = (s: { width: number; height: number }) => ({ x: 0, y: 0, w: s.width, h: s.height });

function transparentShare(data: Uint8ClampedArray) {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 40) clear++;
  return clear / (data.length / 4);
}

/** Shrinks a photo, applies its rotation, and notes whether the background is already gone. */
export async function normalizePhoto(file: Blob): Promise<{ blob: Blob; clean: boolean }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { canvas, ctx } = draw(bitmap, whole(bitmap), FULL);
  bitmap.close();
  const clean = transparentShare(ctx.getImageData(0, 0, canvas.width, canvas.height).data) > 0.05;
  return { blob: await (clean ? encodeCutout(canvas) : encode(canvas, 'image/jpeg')), clean };
}

/** A part of a picture, or all of it, no larger than `max`. The box is given as shares of the picture. */
export async function cropPhoto(blob: Blob, max: number, box = { x: 0, y: 0, w: 1, h: 1 }): Promise<{ blob: Blob; ratio: number }> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const { canvas } = draw(bitmap, { x: box.x * bitmap.width, y: box.y * bitmap.height, w: box.w * bitmap.width, h: box.h * bitmap.height }, max);
  bitmap.close();
  return { blob: await encode(canvas, 'image/jpeg'), ratio: canvas.width / canvas.height };
}

export interface FinishedImage {
  image: Blob;
  thumb: Blob;
  pixels: Uint8ClampedArray;
}

/** Trims empty margins and makes the closet image and its thumbnail. */
export async function finishImage(blob: Blob): Promise<FinishedImage> {
  const bitmap = await createImageBitmap(blob);
  const full = draw(bitmap, whole(bitmap), CUTOUT);
  bitmap.close();
  const { width, height } = full.canvas;
  const { data } = full.ctx.getImageData(0, 0, width, height);
  let [x0, y0, x1, y1, solid] = [width, height, -1, -1, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      solid++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (solid < width * height * 0.01) throw new Error('nothing-found');
  const cut = draw(full.canvas, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, CUTOUT);
  const small = draw(cut.canvas, whole(cut.canvas), THUMB);
  return {
    image: await encodeCutout(cut.canvas),
    thumb: await encodeCutout(small.canvas),
    pixels: small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height).data,
  };
}
