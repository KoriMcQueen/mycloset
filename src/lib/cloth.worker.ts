import * as ort from 'onnxruntime-web';
import { boxOf, classesOf, followEdges, GARMENTS, inputSize, mainParts, type Box, type Garment } from './cloth';

type Resources = Record<string, { size: number; chunks: { name: string }[] }>;
const MODEL = '/models/cloth';
const RUNTIME = '/onnxruntime-web/ort-wasm-simd-threaded';

let session: Promise<ort.InferenceSession> | undefined;

async function open(base: string, onProgress: (share: number) => void) {
  const get = async (path: string) => { const res = await fetch(base + path); if (!res.ok) throw new Error(`model-${res.status}`); return res; };
  const resources = await (await get('resources.json')).json() as Resources;
  const load = async (key: string, step?: (share: number) => void) => {
    const { size, chunks } = resources[key] ?? {};
    if (!chunks) throw new Error('model-missing');
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      const part = new Uint8Array(await (await get(c.name)).arrayBuffer());
      all.set(part, at);
      at += part.length;
      step?.(at / size);
    }
    return all;
  };
  ort.env.wasm.numThreads = 1;
  // The runtime comes from the same pieces as the model, so it is kept for use without a connection too.
  const local = async (end: string, type: string) => URL.createObjectURL(new Blob([await load(`${RUNTIME}.${end}`)], { type }));
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { mjs: await local('mjs', 'text/javascript'), wasm: await local('wasm', 'application/wasm') };
  return ort.InferenceSession.create(await load(MODEL, onProgress), { executionProviders: ['wasm'], logSeverityLevel: 3 });
}

const canvasOf = (w: number, h: number) => {
  const canvas = new OffscreenCanvas(w, h);
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! };
};

/** Chances for every class over a part of the photo. */
async function look(model: ort.InferenceSession, photo: ImageBitmap, box: Box, w: number, h: number) {
  const { ctx } = canvasOf(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, box.x * photo.width, box.y * photo.height, box.w * photo.width, box.h * photo.height, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const n = w * h;
  const input = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = data[i * 4 + c] / 127.5 - 1;
  const out = await model.run({ [model.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, h, w]) });
  return out[model.outputNames[0]].data as Float32Array;
}

export interface Cut { garment: Garment; blob: Blob }

async function cut(model: ort.InferenceSession, blob: Blob): Promise<Cut[]> {
  const photo = await createImageBitmap(blob);
  // First the whole photo, only to find where the clothes are. Then closer, for the outlines.
  const SIDE = 512;
  const far = classesOf(await look(model, photo, { x: 0, y: 0, w: 1, h: 1 }, SIDE, SIDE), SIDE * SIDE);
  const any = mainParts(far.map((c) => (c ? 1 : 0)), SIDE);
  const box = any.reduce((n, v) => n + v, 0) > SIDE * SIDE * 0.004 ? boxOf(any, SIDE, SIDE) : undefined;
  if (!box) return [];
  const [W, H] = [Math.round(box.w * photo.width), Math.round(box.h * photo.height)];
  const { w, h } = inputSize(W / H);
  const scores = await look(model, photo, box, w, h);
  const n = w * h;
  const classes = classesOf(scores, n);

  // Shorts or a skirt may come out partly as a dress. Under a top, a dress is the lower half.
  const count = [0, 0, 0, 0];
  const middle = [0, 0, 0, 0];
  classes.forEach((c, i) => { count[c]++; middle[c] += (i / w) | 0; });
  const least = n * 0.012;
  const lower = count[1] > least && count[3] > 0 && middle[3] / count[3] > middle[1] / count[1];
  if (lower) classes.forEach((c, i) => { if (c === 3) classes[i] = 2; });

  const { ctx } = canvasOf(W, H);
  ctx.drawImage(photo, box.x * photo.width, box.y * photo.height, W, H, 0, 0, W, H);
  photo.close();
  const pixels = ctx.getImageData(0, 0, W, H);
  const light = new Float32Array(W * H);
  for (let i = 0; i < light.length; i++) light[i] = (0.3 * pixels.data[i * 4] + 0.59 * pixels.data[i * 4 + 1] + 0.11 * pixels.data[i * 4 + 2]) / 255;

  const cuts: Cut[] = [];
  for (const [g, garment] of GARMENTS.entries()) {
    const on = mainParts(classes.map((c) => (c === g + 1 ? 1 : 0)), w);
    if (on.reduce((a, v) => a + v, 0) < least) continue;
    // The mask goes up to the size of the photo softly, and then finds its edges there.
    const small = canvasOf(w, h);
    const grey = small.ctx.createImageData(w, h);
    for (let i = 0; i < n; i++) grey.data.set([255, 255, 255, on[i] * 255], i * 4);
    small.ctx.putImageData(grey, 0, 0);
    const big = canvasOf(W, H);
    big.ctx.imageSmoothingQuality = 'high';
    big.ctx.filter = 'none';
    big.ctx.drawImage(small.canvas, 0, 0, W, H);
    const soft = big.ctx.getImageData(0, 0, W, H);
    const mask = new Float32Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = soft.data[i * 4 + 3] / 255;
    const edge = followEdges(light, mask, W, H, Math.max(3, Math.round(Math.max(W / w, H / h) * 2.5)));
    for (let i = 0; i < mask.length; i++) {
      // A little inside the line, so no rim of wall or skin comes along.
      const v = Math.max(0, Math.min(1, (edge[i] - 0.5) / 0.3));
      soft.data.set([pixels.data[i * 4], pixels.data[i * 4 + 1], pixels.data[i * 4 + 2], Math.round(v * v * (3 - 2 * v) * 255)], i * 4);
    }
    big.ctx.putImageData(soft, 0, 0);
    // Cropped to the garment, so it fills its frame.
    const own = boxOf(on, w, h, 0.03)!;
    const [x, y, cw, ch] = [Math.floor(own.x * W), Math.floor(own.y * H), Math.ceil(own.w * W), Math.ceil(own.h * H)];
    const { canvas, ctx: last } = canvasOf(cw, ch);
    last.drawImage(big.canvas, x, y, cw, ch, 0, 0, cw, ch);
    cuts.push({ garment, blob: await canvas.convertToBlob({ type: 'image/png' }) });
  }
  return cuts;
}

self.onmessage = async ({ data: { id, blob, base } }: MessageEvent<{ id: number; blob: Blob; base: string }>) => {
  try {
    session ??= open(base, (progress) => self.postMessage({ id, progress }));
    self.postMessage({ id, result: await cut(await session, blob) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
