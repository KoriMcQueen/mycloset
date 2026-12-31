import { db, unpackImage } from '../db';
import type { ClothingItem, Placed } from '../types';
import { BOARD, spotsOf } from '../ui/FlatLook';
import { loadPieces } from './figure';
import { Stage } from './stage';

const WIDTH = 1200;
const PAD = 60;

/** The dressed figure in full size, on a canvas of its own. */
async function figureShot(items: ClothingItem[], w: number, h: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const stage = new Stage(canvas);
  try {
    stage.wear(await loadPieces(items, 1.5));
    stage.draw(-0.16);
    return await createImageBitmap(canvas);
  } finally {
    stage.dispose();
  }
}

/** An outfit as one picture, the way its tile shows it, on the tile colour of the theme in use. */
export async function outfitPicture(items: ClothingItem[], layout: Placed[] | undefined, figure: boolean): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const inner = WIDTH - PAD * 2;
  const tall = figure ? inner * 1.6 : inner * (BOARD.h / BOARD.w);
  canvas.width = WIDTH;
  canvas.height = Math.round(tall + PAD * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-tile').trim() || '#e9eaee';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (figure) {
    const shot = await figureShot(items, inner, Math.round(tall));
    ctx.drawImage(shot, PAD, PAD);
    shot.close();
  } else {
    const k = inner / BOARD.w;
    for (const { item, x, y, w, h, turn } of spotsOf(items, layout)) {
      const row = await db.images.get(item.imageId ?? item.thumbId ?? '');
      if (!row) continue;
      const photo = await createImageBitmap(unpackImage(row));
      const fit = Math.min((w * k) / photo.width, (h * k) / photo.height);
      ctx.save();
      ctx.translate(PAD + (x + w / 2) * k, PAD + (y + h / 2) * k);
      ctx.rotate(((turn ?? 0) * Math.PI) / 180);
      ctx.drawImage(photo, (-photo.width * fit) / 2, (-photo.height * fit) / 2, photo.width * fit, photo.height * fit);
      ctx.restore();
      photo.close();
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode-failed'))), 'image/jpeg', 0.93));
}
