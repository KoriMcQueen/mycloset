import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Trash2, TriangleAlert, UserRoundX } from 'lucide-react';
import { db } from '../db';
import { t, term, useLang } from '../i18n';
import { useModelProgress } from '../lib/bg';
import { go, goBack } from '../nav';
import { CATEGORIES, type ClothingItem } from '../types';
import { dropDraft, useCutSheet } from '../ui/CutPerson';
import { isDemo } from '../ui/env';
import { Button, IconButton, PageHeader, Photo } from '../ui/parts';
import { BrandInput, setCategory, TypeSelect } from '../ui/ItemFields';

const settled = (i: ClothingItem) => i.processing === 'done' || i.processing === 'failed';

export function NewItems() {
  useLang();
  const all = useLiveQuery(() => db.items.toArray());
  const ratio = useModelProgress((s) => s.ratio);
  if (!all) return null;
  const drafts = all.filter((i) => i.draft && !i.deletedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const ready = drafts.filter((i) => i.category && settled(i));
  const addAll = async () => {
    await db.items.bulkUpdate(ready.map((i) => ({ key: i.id, changes: { draft: undefined, updatedAt: Date.now() } })));
    if (ready.length === drafts.length) goBack();
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <PageHeader title={t('new_items')} />
      <p className="px-5 pt-1 text-muted">{drafts.length ? t('new_hint') : t('new_none')}</p>
      {ratio !== undefined && (
        <div className="mx-5 mt-4" role="status">
          <p className="text-sm">{t('model_loading', { n: Math.round(ratio * 100) })}</p>
          <div className="mt-2 h-1 bg-line"><div className="h-full bg-wine" style={{ width: `${ratio * 100}%` }} /></div>
        </div>
      )}
      <ul className="mt-5 space-y-8 px-5 pb-8">{drafts.map((i) => <Draft key={i.id} item={i} />)}</ul>
      {drafts.length > 0 && (
        <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-card px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <Button className="mx-auto flex w-full max-w-xl" disabled={!ready.length} onClick={() => void addAll()}>{ready.length ? t('add_n', { n: ready.length }) : t('pick_category')}</Button>
        </div>
      )}
    </main>
  );
}

function Draft({ item }: { item: ClothingItem }) {
  const lang = useLang();
  const More = lang === 'he' ? ChevronLeft : ChevronRight;
  return (
    <li>
      <div className="flex gap-4">
        <button type="button" aria-label={t('details')} onClick={() => go(`item-${item.id}`)} className="relative h-40 w-32 shrink-0 rounded bg-tile p-3">
          <Photo id={item.thumbId ?? item.originalImageId} alt="" className={`block size-full ${settled(item) ? '' : 'breathe'}`} />
          {!settled(item) && <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-1 text-center text-sm text-on-ink">{t(item.processing as 'queued' | 'working')}</span>}
        </button>
        <div className="min-w-0 flex-1 space-y-2">
          {item.category ? <TypeSelect item={item} /> : <p className="font-semibold">{t('pick_category')}</p>}
          {item.category && <BrandInput item={item} />}
          {!item.category && (
            <select aria-label={t('category')} value="" onChange={(e) => void setCategory(item, e.target.value as (typeof CATEGORIES)[number])} className="field">
              <option value="" disabled>{t('category')}</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{term(c)}</option>)}
            </select>
          )}
          <div className="flex items-center justify-between">
          <button type="button" onClick={() => go(`item-${item.id}`)} className="flex min-h-11 items-center gap-2">
            {item.colors.map((c) => <span key={c.name} className="size-5 rounded-full border border-line" style={{ background: c.hex }} />)}
            <span className="text-muted">{t('details')}</span><More size={18} className="text-muted" />
          </button>
          <IconButton label={t('delete')} onClick={() => dropDraft(item.id)}><Trash2 size={20} /></IconButton>
          </div>
        </div>
      </div>
      {!isDemo && settled(item) && item.originalImageId && <Button kind="quiet" className="mt-3 w-full" onClick={() => useCutSheet.setState({ id: item.id })}><UserRoundX size={20} />{t('cut_person')}</Button>}
      {item.processing === 'failed' && <p className="mt-2 flex items-center gap-2 text-sm text-alert"><TriangleAlert size={16} />{t('bg_failed')}</p>}
    </li>
  );
}

