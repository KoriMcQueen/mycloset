import { db, newItem, packImage, uid, unpackImage, updateItem } from '../db';
import type { ClothingItem, ColorEdit, Currency } from '../types';
import { cutClothes, removeBg } from './bg';
import type { Cut } from './cloth.worker';
import { extractColors } from './color';
import { finishImage, normalizePhoto } from './image';
import { clothsOf, fillPalettes, paletteFor } from './palette';
import { isPlain, NO_EDIT, renderEdit } from './recolor';

/** Adds photos as drafts and starts processing. Returns how many files could not be read. */
export async function addPhotos(files: File[], currency: Currency, ownership: ClothingItem['ownership'] = 'owned', onAdded?: (id: string) => void) {
  void navigator.storage?.persist?.().catch(() => false);
  let unreadable = 0;
  const first = -Date.now(); // One stamp per batch keeps the order the photos were picked in.
  for (const [i, file] of files.entries()) {
    try {
      const { blob } = await normalizePhoto(file);
      const originalImageId = uid();
      const photo = await packImage(originalImageId, blob);
      await db.transaction('rw', db.items, db.images, async () => {
        await db.images.add(photo);
        // Someone who asks for the clothes off a person chooses what happens next, so the background stays for now.
        const item = newItem({ draft: true, processing: onAdded ? 'done' : 'queued', originalImageId, currency, ownership, sortOrder: first + i });
        await db.items.add(item);
        if (onAdded) setTimeout(() => onAdded(item.id));
      });
      void processQueue();
    } catch (e) {
      if (e instanceof Error && /quota/i.test(e.name + e.message)) throw e;
      console.warn('Unreadable photo', file.name, e);
      unreadable++;
    }
  }
  return unreadable;
}

let running = false;
let cutting = false;

export async function processQueue() {
  if (running || cutting) return;
  running = true;
  try {
    for (;;) {
      const queued = (await db.items.where('processing').equals('queued').toArray()).filter((i) => !i.deletedAt);
      if (!queued.length) break;
      queued.sort((a, b) => a.sortOrder - b.sortOrder);
      await processItem(queued[0]);
    }
  } finally {
    running = false;
    void fillPalettes().catch(console.warn);
  }
}

async function processItem(item: ClothingItem) {
  await updateItem(item.id, { processing: 'working' });
  try {
    const source = await readImage(item.originalImageId ?? item.imageId);
    const { blob, clean } = await normalizePhoto(source);
    await storeFinished(item, clean ? blob : await removeBg(blob), 'done');
  } catch (e) {
    console.warn('Background removal failed', e);
    // Show the untouched photo so the item stays usable.
    await useOriginal(item.id, 'failed').catch(() => updateItem(item.id, { processing: 'failed' }));
  }
}

async function readImage(id?: string) {
  const row = id ? await db.images.get(id) : undefined;
  if (!row) throw new Error('image-missing');
  return unpackImage(row);
}

async function storeFinished(item: ClothingItem, blob: Blob, processing: 'done' | 'failed', other = false) {
  const { image, thumb, pixels } = await finishImage(blob);
  const colors = extractColors(pixels);
  const [imageId, thumbId] = [uid(), uid()];
  const rows = await Promise.all([packImage(imageId, image), packImage(thumbId, thumb)]);
  await db.transaction('rw', db.items, db.images, async () => {
    const current = await db.items.get(item.id);
    if (!current || current.deletedAt) return;
    await db.images.bulkAdd(rows);
    const old = [current.imageId, current.thumbId, current.baseImageId].filter((x) => x !== undefined && x !== current.originalImageId);
    await db.images.bulkDelete(old as string[]);
    await db.items.update(item.id, {
      imageId, thumbId, baseImageId: undefined, edit: undefined, processing, palette: current.palette === 'hand' && !other ? 'hand' : undefined, updatedAt: Date.now(),
      // A photo with its background still in place would give the wall's colour.
      ...(processing === 'done' && (other || !current.colors.length) ? { colors, shade: undefined } : {}),
    });
  });
}

export async function useOriginal(id: string, processing: 'done' | 'failed' = 'done') {
  const item = await db.items.get(id);
  if (!item || item.deletedAt) return;
  const blob = await readImage(item.originalImageId ?? item.imageId);
  await storeFinished({ ...item, colors: item.colors }, blob, processing);
}

/** Saves colour corrections as a new picture. The one before them stays, so the next edit starts from it. */
export async function saveEdit(id: string, edit: ColorEdit) {
  const item = await db.items.get(id);
  if (!item || item.deletedAt) return;
  const baseId = item.baseImageId ?? item.imageId;
  const base = await readImage(baseId);
  const plain = isPlain(edit);
  const bitmap = await createImageBitmap(base);
  const canvas = renderEdit(bitmap, plain ? NO_EDIT : edit);
  bitmap.close();
  const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode-failed'))), 'image/png'));
  const { image, thumb, pixels } = await finishImage(png);
  // The photo now shows the real colours, so they are read again. Someone who chose how many there are gets that many.
  const fresh = { ...item, colors: extractColors(pixels).slice(0, 1) };
  const colors = paletteFor(fresh, clothsOf(pixels), item.palette === 'hand' ? item.colors.length : undefined);
  const thumbId = uid();
  const imageId = plain ? baseId! : uid();
  const rows = [await packImage(thumbId, thumb), ...(plain ? [] : [await packImage(imageId, image)])];
  await db.transaction('rw', db.items, db.images, async () => {
    await db.images.bulkAdd(rows);
    const old = [item.thumbId, item.imageId === baseId ? undefined : item.imageId].filter((x) => x !== undefined && x !== item.originalImageId);
    await db.images.bulkDelete(old as string[]);
    await db.items.update(id, { imageId, thumbId, baseImageId: plain ? undefined : baseId, edit: plain ? undefined : edit, colors, palette: item.palette === 'hand' ? 'hand' : 'auto2', shade: undefined, updatedAt: Date.now() });
  });
}

/** Finds the clothes on the person in an item's photo. Waits for the background work, since a phone has no room for both. */
export async function findClothes(item: ClothingItem): Promise<Cut[]> {
  while (running || cutting) await new Promise((r) => setTimeout(r, 250));
  cutting = true;
  try {
    return await cutClothes((await normalizePhoto(await readImage(item.originalImageId ?? item.imageId))).blob);
  } finally {
    cutting = false;
    void processQueue();
  }
}

/** Makes a found garment the picture of the item. The colours are read from it, as it is not what was in the photo before. */
export async function useCut(id: string, cut: Cut) {
  const item = await db.items.get(id);
  if (!item || item.deletedAt) return;
  await storeFinished(item, cut.blob, 'done', true);
}

/** Adds another garment from the same photo as an item of its own. */
export async function addCut(from: string, cut: Cut) {
  const item = await db.items.get(from);
  if (!item) return;
  // Its own copy of the photo, so deleting one item leaves the other whole.
  const originalImageId = uid();
  const photo = await packImage(originalImageId, await readImage(item.originalImageId ?? item.imageId));
  const next = newItem({ draft: true, originalImageId, currency: item.currency, ownership: item.ownership, sortOrder: item.sortOrder + 0.5 });
  await db.transaction('rw', db.items, db.images, async () => { await db.images.add(photo); await db.items.add(next); });
  await useCut(next.id, cut);
  return next.id;
}

export async function retryItem(id: string) {
  await updateItem(id, { processing: 'queued' });
  void processQueue();
}

/** After a restart: an item caught mid-work may be what crashed the page, so it waits for a manual retry. */
export async function resumeQueue() {
  const stuck = await db.items.where('processing').equals('working').toArray();
  for (const item of stuck) await useOriginal(item.id, 'failed').catch(() => updateItem(item.id, { processing: 'failed' }));
  void processQueue();
}
