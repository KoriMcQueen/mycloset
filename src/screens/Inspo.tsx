import { useLiveQuery } from 'dexie-react-hooks';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { db } from '../db';
import { t, useLang } from '../i18n';
import { addPictures } from '../lib/inspo';
import { go, goBack } from '../nav';
import type { Inspiration } from '../types';
import { IconButton, PageHeader, Photo, toast } from '../ui/parts';

export const usePictures = () => useLiveQuery(async () => (await db.inspirations.toArray()).filter((i) => !i.deletedAt).sort((a, b) => b.createdAt - a.createdAt));

const Files = () => <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void addPictures(files); }} />;

export const AddPictures = () => <label aria-label={t('add_pictures')} className="press grid size-11 shrink-0 place-items-center rounded-full has-[:focus-visible]:outline-2"><ImagePlus size={22} /><Files /></label>;

/** Two columns, every picture in its own shape. The next one goes where there is more room. */
export function Wall({ pictures }: { pictures?: Inspiration[] }) {
  if (!pictures) return null;
  if (!pictures.length) return (
    <section className="px-5 pt-16">
      <h2 className="font-display text-3xl">{t('inspo_empty')}</h2>
      <p className="mt-2 max-w-sm text-muted">{t('inspo_empty_body')}</p>
      <label className="press mt-6 inline-flex min-h-12 items-center gap-2 rounded bg-ink px-5 font-semibold text-on-ink"><ImagePlus size={20} />{t('add_pictures')}<Files /></label>
    </section>
  );
  const columns: { height: number; list: Inspiration[] }[] = [{ height: 0, list: [] }, { height: 0, list: [] }];
  for (const p of pictures) {
    const c = columns[columns[1].height < columns[0].height ? 1 : 0];
    c.list.push(p);
    c.height += 1 / p.ratio + 0.03;
  }
  return (
    <div className="mt-6 flex gap-2 px-2">
      {columns.map((c, n) => (
        <ul key={n} className="flex min-w-0 flex-1 flex-col gap-2">
          {c.list.map((p) => (
            <li key={p.id}>
              <button type="button" aria-label={t('inspo')} onClick={() => go(`inspo-${p.id}`)} style={{ aspectRatio: p.ratio }} className="tile relative block w-full overflow-hidden rounded bg-tile">
                <Photo id={p.thumbId} alt="" className="block size-full object-cover!" />
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** The pictures one after another, from the one that was tapped. Each stops in the middle, with the next one peeking in. */
export function Inspo({ id }: { id: string }) {
  useLang();
  const pictures = usePictures();
  const list = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState<number>();
  const ready = !!pictures;
  useLayoutEffect(() => {
    if (!ready) return;
    const first = Math.max(0, pictures.findIndex((p) => p.id === id));
    const row = list.current?.children[first] as HTMLElement | undefined;
    if (row) list.current!.scrollTop = first * row.offsetHeight;
    setAt(first);
    // Only where it opens. From there on the finger decides.
  }, [ready]);
  if (!pictures) return null;
  const now = Math.min(at ?? 0, pictures.length - 1);
  const shown = pictures[now];
  if (!shown) return <main><PageHeader title={t('inspo')} /></main>;
  const remove = () => {
    void db.inspirations.update(shown.id, { deletedAt: Date.now() });
    if (pictures.length === 1) goBack('studio');
    toast(t('inspo_deleted'), () => void db.inspirations.update(shown.id, { deletedAt: undefined }));
  };
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--banner,0px))] max-w-xl flex-col">
      <PageHeader title={t('inspo')}>
        <span dir="ltr" className="px-2 text-muted tabular-nums">{now + 1} / {pictures.length}</span>
        <IconButton label={t('delete_picture')} onClick={remove}><Trash2 size={20} /></IconButton>
      </PageHeader>
      <ul ref={list} onScroll={(e) => { const row = e.currentTarget.firstElementChild as HTMLElement | null; if (row) setAt(Math.round(e.currentTarget.scrollTop / row.offsetHeight)); }}
        className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {pictures.map((p, n) => (
          <li key={p.id} className="flex h-[calc(100%-40px)] snap-start items-center justify-center px-2 py-1 last:h-full">
            <div className="grid size-full place-items-center [container-type:size]">
              <div style={{ aspectRatio: p.ratio, width: `min(100cqw, ${p.ratio} * 100cqh)` }} className="overflow-hidden rounded bg-tile">
                {/* Far pictures wait, so a long list stays light. */}
                {at !== undefined && Math.abs(n - now) < 3 && <Photo id={p.imageId} alt={t('inspo')} className="block size-full" />}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
