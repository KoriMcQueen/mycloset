import { db, packImage, uid } from '../db';
import { t } from '../i18n';
import type { Inspiration } from '../types';
import { toast } from '../ui/parts';
import { shrinkPhoto } from './image';

const FULL = 1400;
const THUMB = 540;

/** Saves a picture with its small copy, under new photo ids. */
export async function storePicture(row: Inspiration, photo: Blob) {
  const [full, small] = [await shrinkPhoto(photo, FULL), await shrinkPhoto(photo, THUMB)];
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
      await storePicture({ id: uid(), createdAt: now + (files.length - n) / 100, updatedAt: now, ratio: 1 }, file);
    } catch (e) {
      if (e instanceof Error && /quota/i.test(e.name + e.message)) return toast(t('full'));
      console.warn('Unreadable picture', e);
      unreadable++;
    }
  }
  if (unreadable) toast(t('unreadable', { n: unreadable }));
}
