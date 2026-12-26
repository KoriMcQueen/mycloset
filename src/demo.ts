import { db } from './db';
import { prepareImport } from './lib/backup';

const PARTS = 3;

/** Fills the preview with the sample closet the first time it opens. */
export async function loadDemo() {
  if (await db.items.count()) return;
  const photos = Array.from({ length: PARTS }, async (_, n) => (await (await fetch(`./demo/photos-${n}.json`)).json()) as Record<string, string>);
  const pending = await prepareImport(async (path) => {
    if (path === 'manifest.json') return new Uint8Array(await (await fetch('./demo/manifest.json')).arrayBuffer());
    for (const part of photos) {
      const text = (await part)[path];
      if (text) return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    }
    return undefined;
  });
  await pending.save(new Set(pending.fresh.map((i) => i.id)), () => undefined);
}
