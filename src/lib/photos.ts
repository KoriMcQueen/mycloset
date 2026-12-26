import { db, packImage, unpackImage } from '../db';

/** Small copies for grids live beside the photos under this prefix. They can always be made again. */
export const TINY = 'tiny-';
const SIZE = 260;
const KEEP = 20_000;

interface Entry { url?: string; blob?: Blob; users: number; wait?: Promise<string | undefined>; timer?: ReturnType<typeof setTimeout> }
const open = new Map<string, Entry>();

/** Reads asked for in the same moment go to the database as one. */
let batch: Map<string, ((row: Blob | undefined) => void)[]> | undefined;
function read(id: string) {
  return new Promise<Blob | undefined>((resolve) => {
    if (!batch) {
      const now = (batch = new Map());
      queueMicrotask(() => {
        batch = undefined;
        const ids = [...now.keys()];
        void db.images.bulkGet(ids).then((rows) => rows.forEach((row, i) => now.get(ids[i])!.forEach((done: (b: Blob | undefined) => void) => done(row && unpackImage(row)))),
          (e) => { console.warn(e); now.forEach((list: ((b: Blob | undefined) => void)[]) => list.forEach((done) => done(undefined))); });
      });
    }
    batch.set(id, [...(batch.get(id) ?? []), resolve]);
  });
}

const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
/** Some embedded browsers refuse object addresses. Once one is refused, all photos are written out in full. */
let inline = false;
export async function refused(id: string) {
  const entry = open.get(id);
  if (!entry?.blob || !entry.url?.startsWith('blob:')) return undefined;
  inline = true;
  URL.revokeObjectURL(entry.url);
  entry.url = await dataUrl(entry.blob);
  entry.wait = Promise.resolve(entry.url);
  return entry.url;
}

/** The address of a photo, shared by everything that shows it. Call `leave` when done with it. */
export function enter(id: string): { url?: string; wait: Promise<string | undefined> } {
  let entry = open.get(id);
  if (!entry) open.set(id, (entry = { users: 0 }));
  const mine = entry;
  clearTimeout(mine.timer);
  mine.users++;
  mine.wait ??= (id.startsWith(TINY) ? tiny(id) : read(id)).then(async (blob) => { mine.blob = blob; return (mine.url = blob && (inline ? await dataUrl(blob) : URL.createObjectURL(blob))); });
  return { url: mine.url, wait: mine.wait };
}

export function leave(id: string) {
  const entry = open.get(id);
  if (!entry || --entry.users > 0) return;
  // Kept a little while: going back to the same screen should be instant.
  entry.timer = setTimeout(() => { if (entry.url?.startsWith('blob:')) URL.revokeObjectURL(entry.url); open.delete(id); }, KEEP);
}

let line: Promise<unknown> = Promise.resolve();
/** The small copy, made from the thumbnail the first time it is needed. */
async function tiny(id: string): Promise<Blob | undefined> {
  const saved = await read(id);
  if (saved) return saved;
  const source = await read(id.slice(TINY.length));
  if (!source) return undefined;
  // One at a time, so a grid seen for the first time does not hold up the screen.
  const made = line.then(async () => {
    const photo = await createImageBitmap(source);
    const k = Math.min(1, SIZE / Math.max(photo.width, photo.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.width * k));
    canvas.height = Math.max(1, Math.round(photo.height * k));
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
    if (!blob) return source;
    await db.images.put(await packImage(id, blob));
    return blob;
  }).catch((e) => { console.warn(e); return source; });
  line = made;
  // The full thumbnail does the job if a small one cannot be made in time.
  return Promise.race([made, new Promise<Blob>((done) => setTimeout(() => done(source), 6000))]);
}

/** Drops small copies whose photo was changed or deleted. */
export async function sweepTiny() {
  const ids = new Set((await db.images.toCollection().primaryKeys()) as string[]);
  await db.images.bulkDelete([...ids].filter((id) => id.startsWith(TINY) && !ids.has(id.slice(TINY.length))));
}
