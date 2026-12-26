import { Zip, ZipPassThrough, inflateSync } from 'fflate';

/** Writes a zip without holding every photo in memory at once. */
export async function writeZip(files: AsyncIterable<{ path: string; blob: Blob }>): Promise<Blob> {
  const done: Blob[] = [];
  let part: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else part.push(chunk.slice());
  });
  const flush = () => {
    done.push(new Blob(part as BlobPart[]));
    part = [];
  };
  for await (const { path, blob } of files) {
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    entry.push(new Uint8Array(await blob.arrayBuffer()), true);
    flush();
    if (failure) throw failure;
  }
  zip.end();
  flush();
  return new Blob(done, { type: 'application/zip' });
}

/** Reads the zip's index, then each file only when asked, so large backups open on a phone. */
export async function openZip(file: Blob) {
  const view = async (from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await view(tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not-a-zip');
  const count = tail.getUint16(end + 10, true);
  const start = tail.getUint32(end + 16, true);
  const dir = await view(start, start + tail.getUint32(end + 12, true));
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  for (let n = 0, p = 0; n < count; n++) {
    if (dir.getUint32(p, true) !== 0x02014b50) throw new Error('not-a-zip');
    const [nameLen, extra, comment] = [dir.getUint16(p + 28, true), dir.getUint16(p + 30, true), dir.getUint16(p + 32, true)];
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen));
    entries.set(name, { method: dir.getUint16(p + 10, true), size: dir.getUint32(p + 20, true), offset: dir.getUint32(p + 42, true) });
    p += 46 + nameLen + extra + comment;
  }
  return {
    paths: [...entries.keys()],
    async read(path: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
      const e = entries.get(path);
      if (!e) return undefined;
      const head = await view(e.offset, e.offset + 30);
      const from = e.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const raw = new Uint8Array(await file.slice(from, from + e.size).arrayBuffer());
      if (e.method === 0) return raw;
      if (e.method === 8) return inflateSync(raw) as Uint8Array<ArrayBuffer>;
      throw new Error('not-a-zip');
    },
  };
}
