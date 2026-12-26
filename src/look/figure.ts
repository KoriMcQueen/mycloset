import { db, packImage, unpackImage } from '../db';
import type { ClothingItem } from '../types';
import { dress, type Dressing } from './dress';
import { Stage } from './stage';

export async function loadPieces(items: ClothingItem[], scale: number) {
  const worn: (Dressing & { image: ImageBitmap })[] = [];
  try {
    for (const item of items) {
      const row = item.imageId ? await db.images.get(item.imageId) : undefined;
      if (row) worn.push({ item, image: await createImageBitmap(unpackImage(row)) });
    }
    return dress(worn, scale);
  } finally {
    worn.forEach((d) => d.image.close());
  }
}

/** Stills are stored beside the photos under this prefix. They can always be made again. */
export const LOOK = 'look-';
const VERSION = 3;

/** The stored still of an outfit, made on first use and again when a photo in it changes. */
export async function lookPhoto(outfitId: string, items: ClothingItem[]): Promise<Blob> {
  const wears = items.map((i) => `${i.imageId}${i.subcategory}`).join();
  let hash = VERSION;
  for (const c of wears) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const id = `${LOOK}${outfitId}-${hash}`;
  const saved = await db.images.get(id);
  if (saved) return unpackImage(saved);
  const blob = await photograph(items);
  const row = await packImage(id, blob);
  const old = (await db.images.where('id').startsWith(`${LOOK}${outfitId}-`).primaryKeys()) as string[];
  await db.images.bulkDelete(old);
  await db.images.put(row);
  return blob;
}

const SHOT = { w: 460, h: 736 };
let camera: Stage | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** A still of the dressed figure for the outfit grid. One at a time, all with the same 3D canvas. */
export function photograph(items: ClothingItem[]): Promise<Blob> {
  const shot = queue.then(async () => {
    // A breath between pictures keeps the screen answering while a grid fills up.
    await new Promise((r) => setTimeout(r, 80));
    if (!camera) {
      const canvas = document.createElement('canvas');
      canvas.width = SHOT.w;
      canvas.height = SHOT.h;
      camera = new Stage(canvas);
    }
    camera.wear(await loadPieces(items, 0.8));
    camera.draw(-0.16);
    const { canvas } = camera;
    return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode-failed'))), 'image/webp', 0.9));
  });
  queue = shot.catch(() => undefined);
  return shot;
}
