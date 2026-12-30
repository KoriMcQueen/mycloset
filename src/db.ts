import Dexie, { type EntityTable } from 'dexie';
import type { CalendarLog, ClothingItem, Inspiration, Outfit, Settings, StoredImage, Trip } from './types';

export const db = new Dexie(import.meta.env.MODE === 'demo' ? 'wardrobe-demo-5' : 'wardrobe') as Dexie & {
  items: EntityTable<ClothingItem, 'id'>;
  images: EntityTable<StoredImage, 'id'>;
  outfits: EntityTable<Outfit, 'id'>;
  logs: EntityTable<CalendarLog, 'id'>;
  trips: EntityTable<Trip, 'id'>;
  settings: EntityTable<Settings, 'id'>;
  inspirations: EntityTable<Inspiration, 'id'>;
};

db.version(1).stores({
  items: 'id, processing',
  images: 'id',
  outfits: 'id',
  logs: 'id, wornOn',
  trips: 'id',
  settings: 'id',
});

// Only adds a table. Everything saved by version 1 stays as it is.
db.version(2).stores({ inspirations: 'id' });

export const packImage = async (id: string, blob: Blob): Promise<StoredImage> => ({ id, type: blob.type, bytes: await blob.arrayBuffer() });

/** Rows saved by the first version hold a Blob in place of bytes. */
export const unpackImage = (row: StoredImage & { blob?: Blob }) => row.blob ?? new Blob([row.bytes], { type: row.type });

export const uid = () => crypto.randomUUID();

/** Local calendar date, never UTC. */
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const DEFAULT_SETTINGS: Settings = { id: 'app', lang: 'en', currency: 'ILS' };

export async function saveSettings(patch: Partial<Settings>) {
  await db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
    await db.settings.put({ ...current, ...patch });
  });
}

export const newItem = (over: Partial<ClothingItem> = {}): ClothingItem => {
  const now = Date.now();
  return {
    id: uid(), createdAt: now, updatedAt: now, ownership: 'owned', processing: 'done',
    colors: [], seasons: [], styles: [], warmth: 3, waterproof: false, currency: 'ILS',
    sortOrder: -now, tagSource: 'manual', ...over,
  };
};

export const newOutfit = (over: Partial<Outfit> & Pick<Outfit, 'itemIds' | 'source'>): Outfit => {
  const now = Date.now();
  return { id: uid(), createdAt: now, updatedAt: now, styles: [], seasons: [], ...over };
};

export const updateItem = (id: string, patch: Partial<ClothingItem>) =>
  db.items.update(id, { ...patch, updatedAt: Date.now() });

/** Hides the item. Its photos stay until purgeDeleted, so the delete can be undone. */
export const deleteItem = (id: string) => updateItem(id, { deletedAt: Date.now() });
export const restoreItem = (id: string) => updateItem(id, { deletedAt: undefined });

export const UNDO_TIME = 6000;

/** Frees the photos of deleted items. The row stays as a marker for future sync. */
export async function purgeDeleted() {
  await db.transaction('rw', db.inspirations, db.images, async () => {
    const gone = (await db.inspirations.toArray()).filter((i) => i.deletedAt && i.deletedAt < Date.now() - UNDO_TIME && i.imageId);
    await db.images.bulkDelete(gone.flatMap((i) => [i.imageId, i.thumbId]).filter((x) => x !== undefined));
    await db.inspirations.bulkUpdate(gone.map((i) => ({ key: i.id, changes: { imageId: undefined, thumbId: undefined } })));
  });
  await db.transaction('rw', db.items, db.images, async () => {
    const gone = (await db.items.toArray()).filter((i) => i.deletedAt && i.deletedAt < Date.now() - UNDO_TIME && (i.imageId || i.originalImageId || i.baseImageId));
    await db.images.bulkDelete(gone.flatMap((i) => [i.imageId, i.originalImageId, i.thumbId, i.baseImageId]).filter((x) => x !== undefined));
    await db.items.bulkUpdate(gone.map((i) => ({ key: i.id, changes: { processing: 'done' as const, imageId: undefined, originalImageId: undefined, thumbId: undefined, baseImageId: undefined } })));
  });
}
