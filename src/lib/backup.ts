import { db, newItem, packImage, saveSettings, uid, unpackImage } from '../db';
import {
  CATEGORIES, COLORS, CURRENCIES, SEASONS, STYLES, SUBCATEGORIES,
  type Base, type CalendarLog, type ClothingItem, type Inspiration, type ItemColor, type Outfit, type Piece, type Placed, type StoredImage,
} from '../types';
import { TINY } from './photos';
import { LOOK } from '../look/figure';
import { extractColors } from './color';
import { finishImage, normalizePhoto } from './image';
import { storePicture } from './inspo';
import { processQueue } from './upload';
import { VIBES } from './vibe';
import { openZip, writeZip } from './zip';

const FORMAT = 'wardrobe';
const VERSION = 1;

interface Manifest {
  format: typeof FORMAT;
  version: number;
  items: ClothingItem[];
  outfits: Base[];
  logs: Base[];
  trips: Base[];
  /** Missing from files made before there were any. */
  inspirations?: Inspiration[];
  /** Image id to path inside the zip. */
  images: Record<string, string>;
}

const live = <T extends Base>(rows: T[]) => rows.filter((r) => !r.deletedAt);
const EXT: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };

export async function createBackup(onProgress: (ratio: number) => void): Promise<Blob> {
  const manifest: Manifest = {
    format: FORMAT, version: VERSION,
    items: live(await db.items.toArray()), outfits: live(await db.outfits.toArray()),
    logs: live(await db.logs.toArray()), trips: live(await db.trips.toArray()), inspirations: live(await db.inspirations.toArray()), images: {},
  };
  const ids = ((await db.images.toCollection().primaryKeys()) as string[]).filter((id) => !id.startsWith(LOOK) && !id.startsWith(TINY));
  async function* files() {
    for (const [n, id] of ids.entries()) {
      const row = await db.images.get(id);
      if (!row) continue;
      const blob = unpackImage(row);
      const path = `images/${id}.${EXT[blob.type] ?? 'bin'}`;
      manifest.images[id] = path;
      yield { path, blob };
      onProgress((n + 1) / ids.length);
    }
    yield { path: 'manifest.json', blob: new Blob([JSON.stringify(manifest)]) };
  }
  return writeZip(files());
}

export const markBackedUp = () => saveSettings({ lastBackupAt: Date.now() });

const pick = <T extends string>(list: readonly T[], v: unknown) => (list.includes(v as T) ? (v as T) : undefined);
const pickAll = <T extends string>(list: readonly T[], v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is T => list.includes(x)))] : [];
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : undefined);
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined;
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : undefined);

/** Import files are untrusted: keep known fields with valid values only. */
export function cleanItem(raw: Record<string, unknown>, index: number): ClothingItem {
  const category = pick(CATEGORIES, raw.category);
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).flatMap((c): ItemColor[] => {
    const name = pick(COLORS, c?.name);
    return name && /^#[0-9a-f]{6}$/i.test(c?.hex) ? [{ name, hex: c.hex, ratio: num(c.ratio, 0, 1) ?? 1 }] : [];
  });
  const ref = raw.importRef as { source?: string; key?: string } | undefined;
  const key = text(ref?.key);
  const base = newItem();
  return {
    ...base,
    id: text(raw.id) ?? base.id,
    createdAt: num(raw.createdAt, 0, 1e14) ?? base.createdAt,
    updatedAt: num(raw.updatedAt, 0, 1e14) ?? base.updatedAt,
    importRef: ref?.source === 'acloset' && key ? { source: 'acloset', key } : undefined,
    ownership: pick(['owned', 'wishlist', 'archived'] as const, raw.ownership) ?? 'owned',
    draft: raw.draft === true || !category ? true : undefined,
    imageId: text(raw.imageId), originalImageId: text(raw.originalImageId), thumbId: text(raw.thumbId),
    baseImageId: text(raw.baseImageId), edit: cleanEdit(raw.edit),
    category,
    subcategory: category && pick(SUBCATEGORIES[category] as readonly NonNullable<ClothingItem['subcategory']>[], raw.subcategory),
    name: text(raw.name), brand: text(raw.brand), colors,
    seasons: pickAll(SEASONS, raw.seasons), styles: pickAll(STYLES, raw.styles),
    warmth: num(raw.warmth, 1, 5) ?? 3, waterproof: raw.waterproof === true,
    price: num(raw.price, 0, 1e7), currency: pick(CURRENCIES, raw.currency) ?? 'ILS',
    purchaseDate: date(raw.purchaseDate), rating: num(raw.rating, 1, 5),
    sortOrder: num(raw.sortOrder, -1e14, 1e14) ?? index,
    fit: cleanFit(raw.fit), tagSource: raw.tagSource === 'ai' ? 'ai' : 'manual',
  };
}

const isHex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);

function cleanEdit(raw: unknown): ClothingItem['edit'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const e = raw as Record<string, unknown>;
  const amount = (v: unknown) => num(v, -100, 100) ?? 0;
  const turn = num(e.turn, 0, 270) ?? 0;
  return {
    brightness: amount(e.brightness), contrast: amount(e.contrast), saturation: amount(e.saturation), warmth: amount(e.warmth), tint: amount(e.tint),
    turn: turn % 90 ? 0 : turn, from: isHex(e.from), to: isHex(e.to),
  };
}

const share = (v: unknown) => num(v, 0, 1);

function cleanFit(raw: unknown): ClothingItem['fit'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Record<string, unknown>;
  const n = f.neck as { rx?: unknown; ry?: unknown; v?: unknown } | undefined;
  const [rx, ry] = [share(n?.rx), share(n?.ry)];
  const shoe = Array.isArray(f.shoe) && f.shoe.length < 60 ? f.shoe.map((p) => [share(p?.[0]), share(p?.[1])]) : [];
  return {
    neck: rx !== undefined && ry !== undefined ? { rx, ry, v: n?.v === true } : undefined,
    half: share(f.half), shoulder: share(f.shoulder), sleeveless: f.sleeveless === true || undefined,
    toe: pick(['left', 'right'] as const, f.toe),
    shoe: shoe.length > 2 && shoe.every((p) => p[0] !== undefined && p[1] !== undefined) ? (shoe as [number, number][]) : undefined,
  };
}

export function cleanOutfit(raw: Record<string, unknown>): Outfit | undefined {
  const id = text(raw.id);
  const itemIds = Array.isArray(raw.itemIds) ? raw.itemIds.filter((x): x is string => typeof x === 'string') : [];
  if (!id || !itemIds.length) return undefined;
  return {
    id, itemIds, name: text(raw.name), createdAt: num(raw.createdAt, 0, 1e14) ?? Date.now(), updatedAt: num(raw.updatedAt, 0, 1e14) ?? Date.now(),
    styles: pickAll(STYLES, raw.styles), seasons: pickAll(SEASONS, raw.seasons), source: pick(['canvas', 'shuffle', 'suggested'] as const, raw.source) ?? 'canvas',
    vibe: pick(VIBES, raw.vibe), layout: cleanLayout(raw.layout),
  };
}

function cleanLayout(raw: unknown): Outfit['layout'] {
  if (!Array.isArray(raw)) return undefined;
  const placed = raw.flatMap((p): Placed[] => {
    const [itemId, x, y, scale, rotation] = [text(p?.itemId), num(p?.x, 0, 400), num(p?.y, 0, 500), num(p?.scale, 0.2, 4), num(p?.rotation, -360, 360)];
    return itemId && x !== undefined && y !== undefined && scale !== undefined && rotation !== undefined ? [{ itemId, x, y, scale, rotation, z: num(p.z, 0, 1e6) ?? 0 }] : [];
  });
  return placed.length ? placed : undefined;
}

export function cleanLog(raw: Record<string, unknown>): CalendarLog | undefined {
  const [id, wornOn] = [text(raw.id), date(raw.wornOn)];
  const itemIds = Array.isArray(raw.itemIds) ? raw.itemIds.filter((x): x is string => typeof x === 'string') : [];
  if (!id || !wornOn || !itemIds.length) return undefined;
  return { id, wornOn, itemIds, outfitId: text(raw.outfitId), note: text(raw.note), createdAt: num(raw.createdAt, 0, 1e14) ?? Date.now(), updatedAt: num(raw.updatedAt, 0, 1e14) ?? Date.now() };
}

export function cleanInspiration(raw: Record<string, unknown>): Inspiration | undefined {
  const [id, imageId] = [text(raw.id), text(raw.imageId)];
  if (!id || !imageId) return undefined;
  const pieces = (Array.isArray(raw.pieces) ? raw.pieces : []).slice(0, 40).flatMap((p): Piece[] => {
    const category = pick(CATEGORIES, p?.category);
    const subcategory = category && pick(SUBCATEGORIES[category] as readonly Piece['subcategory'][], p.subcategory);
    const [x, y, color, hex] = [share(p?.x), share(p?.y), pick(COLORS, p?.color), isHex(p?.hex)];
    if (!category || !subcategory || x === undefined || y === undefined || !color || !hex) return [];
    return [{ id: text(p.id) ?? uid(), x, y, category, subcategory, color, hex, itemId: p.itemId === '' ? '' : text(p.itemId), wishId: text(p.wishId) }];
  });
  return {
    id, imageId, thumbId: text(raw.thumbId), pieces, outfitId: text(raw.outfitId), ratio: num(raw.ratio, 0.2, 5) ?? 0.7,
    createdAt: num(raw.createdAt, 0, 1e14) ?? Date.now(), updatedAt: num(raw.updatedAt, 0, 1e14) ?? Date.now(),
  };
}

export interface PendingImport {
  fresh: ClothingItem[];
  existing: number;
  other: number;
  photo(id: string | undefined): Promise<Blob | undefined>;
  save(chosen: Set<string>, onProgress: (ratio: number) => void): Promise<number>;
}

type Read = (path: string) => Promise<Uint8Array<ArrayBuffer> | undefined>;

export async function openImport(file: Blob): Promise<PendingImport> {
  const zip = await openZip(file);
  return prepareImport(zip.read);
}

/** Compares a file with the closet. Nothing is written until save(). */
export async function prepareImport(read: Read): Promise<PendingImport> {
  const bytes = await read('manifest.json');
  if (!bytes) throw new Error('not-a-wardrobe-file');
  const raw = JSON.parse(new TextDecoder().decode(bytes)) as Manifest;
  if (raw?.format !== FORMAT || !Array.isArray(raw.items)) throw new Error('not-a-wardrobe-file');
  if (raw.version > VERSION) throw new Error('newer-version');

  const mine = live(await db.items.toArray());
  const known = new Set(mine.flatMap((i) => [i.id, ...(i.importRef ? [`ref:${i.importRef.key}`] : [])]));
  const items = raw.items.map((r, n) => cleanItem(r as unknown as Record<string, unknown>, n));
  const fresh = items.filter((i) => !known.has(i.id) && !(i.importRef && known.has(`ref:${i.importRef.key}`)));
  const tables = [['outfits', db.outfits], ['logs', db.logs], ['trips', db.trips]] as const;
  const rows = await Promise.all(tables.map(async ([key, table]) => {
    const have = new Set(live((await table.toArray()) as Base[]).map((r) => r.id));
    const list = Array.isArray(raw[key]) ? raw[key] : [];
    const fresh = list.filter((r) => typeof r?.id === 'string' && !have.has(r.id));
    const clean = { outfits: cleanOutfit, logs: cleanLog, trips: undefined }[key];
    return clean ? fresh.flatMap((r): Base[] => { const row = clean(r as unknown as Record<string, unknown>); return row ? [row] : []; }) : fresh;
  }));

  const seen = new Set(live(await db.inspirations.toArray()).map((i) => i.id));
  const pictures = (Array.isArray(raw.inspirations) ? raw.inspirations : []).flatMap((r) => cleanInspiration((r ?? {}) as unknown as Record<string, unknown>) ?? []).filter((i) => !seen.has(i.id));

  const photo = async (id: string | undefined) => {
    const path = id ? raw.images?.[id] : undefined;
    const data = path ? await read(path) : undefined;
    return data && new Blob([data], { type: sniff(data) });
  };

  return {
    fresh,
    existing: items.length - fresh.length,
    other: rows.reduce((n, r) => n + r.length, pictures.length),
    photo,
    async save(chosen, onProgress) {
      void navigator.storage?.persist?.().catch(() => false);
      const list = fresh.filter((i) => chosen.has(i.id));
      // Items added before the figure existed pick up their fitting hints.
      for (const i of items) if (i.fit && known.has(i.id)) await db.items.where('id').equals(i.id).and((old) => !old.fit).modify({ fit: i.fit });
      // Outfits and days first: they are small, and show as soon as their clothes arrive.
      for (const [t, [, table]] of tables.entries()) await (table as { bulkPut(r: unknown[]): Promise<unknown> }).bulkPut(rows[t]);
      let failed = 0;
      for (const p of pictures) {
        try {
          const image = await photo(p.imageId);
          if (image) await storePicture(p, image);
        } catch (e) {
          if (e instanceof Error && /quota/i.test(e.name + e.message)) throw e;
          console.warn('Picture not imported', e);
        }
      }
      // Many at a time: a write for each item is slow on a phone, and leaves half a closet when it is cut off.
      for (let from = 0; from < list.length; from += BATCH) {
        const some = list.slice(from, from + BATCH);
        try {
          await store(await Promise.all(some.map((item) => readItem(item, photo))));
        } catch {
          // One bad item must not take its neighbours along.
          for (const item of some) {
            try {
              await store([await readItem(item, photo)]);
            } catch (e) {
              if (e instanceof Error && /quota/i.test(e.name + e.message)) throw e;
              console.warn('Item not imported', e);
              failed++;
            }
          }
        }
        onProgress(Math.min(1, (from + BATCH) / list.length));
      }
      void processQueue();
      return failed;
    },
  };
}

const BATCH = 24;
interface Ready { put: ClothingItem; rows: StoredImage[] }

async function readItem(item: ClothingItem, photo: PendingImport['photo']): Promise<Ready> {
  const [image, thumb, original, base] = await Promise.all([photo(item.imageId), photo(item.thumbId), photo(item.originalImageId), photo(item.baseImageId)]);
  const put = { ...item, imageId: undefined, thumbId: undefined, originalImageId: undefined, baseImageId: undefined } as ClothingItem;
  const images: { id: string; blob: Blob }[] = [];
  const keep = (field: 'imageId' | 'thumbId' | 'originalImageId' | 'baseImageId', blob: Blob) => {
    put[field] = uid();
    images.push({ id: put[field], blob });
  };
  if (original) keep('originalImageId', original);
  if (base) keep('baseImageId', base); else put.edit = undefined;
  if (image && thumb) {
    keep('imageId', image);
    keep('thumbId', thumb);
  } else if (image) {
    const { blob, clean } = await normalizePhoto(image);
    if (clean) {
      const done = await finishImage(blob);
      keep('imageId', done.image);
      keep('thumbId', done.thumb);
      if (!put.colors.length) put.colors = extractColors(done.pixels);
    } else {
      if (!original) keep('originalImageId', blob);
      put.processing = 'queued';
    }
  } else if (original) {
    put.processing = 'queued';
  }
  return { put, rows: await Promise.all(images.map((i) => packImage(i.id, i.blob))) };
}

const store = (ready: Ready[]) => db.transaction('rw', db.items, db.images, async () => {
  await db.images.bulkAdd(ready.flatMap((r) => r.rows));
  await db.items.bulkPut(ready.map((r) => r.put));
});

function sniff(b: Uint8Array) {
  if (b[0] === 0x89) return 'image/png';
  if (b[0] === 0xff) return 'image/jpeg';
  return 'image/webp';
}
