import { useLiveQuery } from 'dexie-react-hooks';
import { ImagePlus, Trash2 } from 'lucide-react';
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

/** One picture, as large as the screen allows. */
export function Inspo({ id }: { id: string }) {
  useLang();
  const found = useLiveQuery(async () => ({ row: await db.inspirations.get(id) }), [id]);
  if (!found) return null;
  const { row } = found;
  if (!row || row.deletedAt) return <main><PageHeader title={t('inspo')} /></main>;
  const remove = () => {
    void db.inspirations.update(id, { deletedAt: Date.now() });
    goBack('studio');
    toast(t('inspo_deleted'), () => void db.inspirations.update(id, { deletedAt: undefined }));
  };
  return (
    <main className="mx-auto max-w-xl pb-[max(24px,env(safe-area-inset-bottom))]">
      <PageHeader title={t('inspo')}><IconButton label={t('delete_picture')} onClick={remove}><Trash2 size={20} /></IconButton></PageHeader>
      <div style={{ aspectRatio: row.ratio }} className="mx-2 overflow-hidden rounded bg-tile"><Photo id={row.imageId} alt={t('inspo')} className="block size-full" /></div>
    </main>
  );
}
