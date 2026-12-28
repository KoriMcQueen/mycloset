import { useLiveQuery } from 'dexie-react-hooks';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { db } from '../db';
import { itemTitle, t, term } from '../i18n';
import { CATEGORIES, type Category, type ClothingItem } from '../types';
import { Photo, Sheet } from './parts';

/** Everything that can go into an outfit, in closet order. */
export const useWearable = () => useLiveQuery(async () =>
  (await db.items.toArray()).filter((i) => !i.deletedAt && !i.draft && i.category && i.ownership !== 'archived').sort((a, b) => a.sortOrder - b.sortOrder));

export const labelOf = (i: ClothingItem) => [i.brand, itemTitle(i)].filter(Boolean).join(' ');

export function CategoryTabs({ items, value, onPick }: { items: ClothingItem[]; value?: Category; onPick: (c?: Category) => void }) {
  return (
    <div className="scroller gap-5" role="group" aria-label={t('category')}>
      {[undefined, ...CATEGORIES.filter((c) => items.some((i) => i.category === c))].map((c) => (
        <button key={c ?? 'all'} type="button" aria-pressed={value === c} onClick={() => onPick(c)}
          className={`min-h-11 min-w-11 shrink-0 border-b-2 ${value === c ? 'border-ink font-semibold' : 'border-transparent text-muted'}`}>{c ? term(c) : t('all')}</button>
      ))}
    </div>
  );
}

/** A grid of clothes to choose one from. */
export function PickerSheet({ title, items, chosen, onPick, onClose, footer }: {
  title: string; items: ClothingItem[]; chosen?: string; onPick: (item: ClothingItem) => void; onClose: () => void; footer?: React.ReactNode;
}) {
  const [category, setCategory] = useState<Category>();
  const several = new Set(items.map((i) => i.category)).size > 1;
  return (
    <Sheet title={title} onClose={onClose} footer={footer}>
      {several && <CategoryTabs items={items} value={category} onPick={setCategory} />}
      {items.length ? (
        <ul className="grid grid-cols-3 gap-2 pt-3">
          {items.filter((i) => !category || i.category === category).map((i) => (
            <li key={i.id}>
              <button type="button" aria-label={labelOf(i)} aria-pressed={chosen === i.id} onClick={() => onPick(i)} className="relative block aspect-[4/5] w-full rounded bg-tile p-2 [content-visibility:auto]">
                <Photo id={i.thumbId} alt="" className="block size-full" />
                {chosen === i.id && <Check size={20} className="absolute end-1.5 top-1.5 rounded-full bg-ink p-0.5 text-on-ink" />}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="py-8 text-muted">{t('nothing_here')}</p>}
    </Sheet>
  );
}
