import { create } from 'zustand';
import { db, saveSettings } from './db';
import { prepareImport } from './lib/backup';

const PARTS = 3;

async function get(path: string) {
  for (let tries = 0; ; tries++) {
    try {
      const answer = await fetch(path);
      if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
      return answer;
    } catch (e) {
      if (tries === 3) throw e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** tries));
    }
  }
}

/** Fills the preview with the sample closet. Every opening checks that all of it is there, and brings what is missing. */
export async function loadDemo() {
  const ready = (await db.settings.get('app'))?.demoReady;
  const manifest = new Uint8Array(await (await get('./demo/manifest.json')).arrayBuffer());
  const sample = JSON.parse(new TextDecoder().decode(manifest)) as { items: { id: string }[]; outfits: { id: string }[]; inspirations?: { id: string }[] };
  const wanted = sample.items.map((i) => i.id);
  const photos = new Set(await db.images.toCollection().primaryKeys());
  const rows = await db.items.bulkGet(wanted);
  const missing = new Set(wanted.filter((_, n) => {
    const row = rows[n];
    return !row || (!row.deletedAt && !(row.imageId && photos.has(row.imageId) && row.thumbId && photos.has(row.thumbId)));
  }));
  // Deleted outfits keep their row, so only ones that never arrived count as missing.
  const looks = await db.outfits.bulkGet(sample.outfits.map((o) => o.id));
  const deleted = looks.filter((o) => !!o?.deletedAt);
  const pictures = await db.inspirations.bulkGet((sample.inspirations ?? []).map((i) => i.id));
  if (ready && !missing.size && !looks.includes(undefined) && !pictures.includes(undefined)) return;
  useDemo.setState({ missing: missing.size });
  try {
    await db.items.bulkDelete([...missing]);
    const parts = !missing.size ? [] : Array.from({ length: PARTS }, async (_, n) => (await (await get(`./demo/photos-${n}.json`)).json()) as Record<string, string>);
    const pending = await prepareImport(async (path) => {
      if (path === 'manifest.json') return manifest;
      if (path.startsWith('inspiration/')) return new Uint8Array(await (await get(`./demo/${path.slice(12)}`)).arrayBuffer());
      for (const part of parts) {
        const text = (await part)[path];
        if (text) return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      }
      return undefined;
    });
    const failed = await pending.save(missing, () => undefined);
    await db.outfits.bulkPut(deleted.flatMap((o) => o ?? []));
    await db.inspirations.bulkPut(pictures.flatMap((p) => (p?.deletedAt ? [p] : [])));
    if (!failed) await saveSettings({ demoReady: true });
  } finally {
    useDemo.setState({ missing: 0 });
  }
}

/** How many items of the sample closet are still on their way. */
export const useDemo = create<{ missing: number }>(() => ({ missing: 0 }));
