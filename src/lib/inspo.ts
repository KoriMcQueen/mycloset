import { db, newItem, packImage, uid, unpackImage } from '../db';
import { t } from '../i18n';
import { CATEGORIES, COLORS, SUBCATEGORIES, type Category, type ColorName, type Inspiration, type Piece, type Subcategory } from '../types';
import { done, toast } from '../ui/parts';
import { clothColor, SWATCH } from './color';
import { cropPhoto, finishImage } from './image';

const FULL = 1400;
const THUMB = 540;

export const categoryOf = (s: Subcategory) => CATEGORIES.find((c) => (SUBCATEGORIES[c] as readonly string[]).includes(s))!;

/** Saves a picture with its small copy, under new photo ids. */
export async function storePicture(row: Inspiration, photo: Blob) {
  const [full, small] = [await cropPhoto(photo, FULL), await cropPhoto(photo, THUMB)];
  const [imageId, thumbId] = [uid(), uid()];
  const rows = [await packImage(imageId, full.blob), await packImage(thumbId, small.blob)];
  await db.transaction('rw', db.inspirations, db.images, async () => {
    await db.images.bulkAdd(rows);
    await db.inspirations.put({ ...row, imageId, thumbId, ratio: full.ratio });
  });
}

export async function addPictures(files: File[]) {
  void navigator.storage?.persist?.().catch(() => false);
  let unreadable = 0;
  const now = Date.now();
  for (const [n, file] of files.entries()) {
    try {
      await storePicture({ id: uid(), createdAt: now + (files.length - n) / 100, updatedAt: now, ratio: 1, pieces: [] }, file);
    } catch (e) {
      if (e instanceof Error && /quota/i.test(e.name + e.message)) return toast(t('full'));
      console.warn('Unreadable picture', e);
      unreadable++;
    }
  }
  if (unreadable) toast(t('unreadable', { n: unreadable }));
}

/** Changes the marked pieces of a picture, from what is saved now. */
export const changePieces = (id: string, change: (pieces: Piece[]) => Piece[]) =>
  db.inspirations.where('id').equals(id).modify((row) => { row.pieces = change(row.pieces); row.updatedAt = Date.now(); });

/** The colour of the cloth around a point of the picture. */
export function colorAt(img: HTMLImageElement, x: number, y: number): { color: ColorName; hex: string } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 24;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const size = img.naturalWidth * 0.028;
  ctx.drawImage(img, x * img.naturalWidth - size / 2, y * img.naturalHeight - size / 2, size, size, 0, 0, 24, 24);
  return clothColor(ctx.getImageData(0, 0, 24, 24).data);
}

/** How much of the picture's width and height a piece usually takes. */
const REACH: Record<Category, [number, number]> = { top: [0.5, 0.3], outerwear: [0.55, 0.36], dress: [0.5, 0.6], bottom: [0.45, 0.46], shoes: [0.36, 0.18], bag: [0.36, 0.18], accessory: [0.26, 0.15] };

/** Puts a piece that is missing from the closet on the wishlist, with its part of the picture. */
export async function wishFor(row: Inspiration, piece: Piece) {
  const source = row.imageId && await db.images.get(row.imageId);
  if (!source) return;
  const [w, h] = REACH[piece.category];
  const from = (at: number, size: number) => Math.max(0, Math.min(1 - size, at - size / 2));
  const { image, thumb } = await finishImage((await cropPhoto(unpackImage(source), 1000, { x: from(piece.x, w), y: from(piece.y, h), w, h })).blob);
  const [imageId, thumbId] = [uid(), uid()];
  const rows = [await packImage(imageId, image), await packImage(thumbId, thumb)];
  const currency = (await db.settings.get('app'))?.currency ?? 'ILS';
  const item = newItem({ ownership: 'wishlist', category: piece.category, subcategory: piece.subcategory, colors: [{ name: piece.color, hex: piece.hex, ratio: 1 }], imageId, thumbId, currency });
  const mark = (wishId?: string) => changePieces(row.id, (list) => list.map((p) => (p.id === piece.id ? { ...p, wishId } : p)));
  await db.transaction('rw', db.items, db.images, db.inspirations, async () => {
    await db.images.bulkAdd(rows);
    await db.items.add(item);
    await mark(item.id);
  });
  done(t('wished'), () => void db.transaction('rw', db.items, db.images, db.inspirations, async () => {
    await db.items.delete(item.id);
    await db.images.bulkDelete([imageId, thumbId]);
    await mark();
  }));
}

/** Keeps only clothes the app knows, at places inside the picture. */
export function readPieces(raw: unknown): Omit<Piece, 'hex'>[] {
  const blocks = (raw as { content?: { type: string; input?: { clothes?: unknown } }[] })?.content;
  const list = Array.isArray(blocks) ? blocks.find((b) => b.type === 'tool_use')?.input?.clothes : undefined;
  const kinds = CATEGORIES.flatMap((c) => SUBCATEGORIES[c] as readonly Subcategory[]);
  return (Array.isArray(list) ? list : []).slice(0, 14).flatMap((p: Record<string, unknown>) => {
    const [subcategory, color] = [kinds.find((k) => k === p?.kind), COLORS.find((c) => c === p?.color)];
    const ok = [p?.x, p?.y].every((v) => typeof v === 'number' && v >= 0 && v <= 1);
    return subcategory && color && ok ? [{ id: uid(), x: p.x as number, y: p.y as number, category: categoryOf(subcategory), subcategory, color }] : [];
  });
}

/** Asks Claude what is worn in the picture, with the person's own key. The picture is sent to Anthropic. */
export async function findPieces(row: Inspiration, img: HTMLImageElement, key: string): Promise<Piece[]> {
  const source = await db.images.get(row.imageId!);
  if (!source) throw new Error('image-missing');
  const { blob } = await cropPhoto(unpackImage(source), 1000);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const { askPicture } = await import('./claude');
  return readPieces(await askPicture(key, btoa(text))).map((p) => {
    // The cloth in the picture gives the exact shade when it agrees with the colour Claude names.
    const seen = colorAt(img, p.x, p.y);
    return { ...p, hex: seen.color === p.color ? seen.hex : SWATCH[p.color] };
  });
}
