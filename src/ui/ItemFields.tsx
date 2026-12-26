import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, updateItem } from '../db';
import { t, term } from '../i18n';
import { CATEGORIES, SUBCATEGORIES, type Category, type ClothingItem, type Subcategory } from '../types';
import { Chip, ChipGroup } from './parts';

/** Starting point for the weather stylist. Each item can be changed. */
const WARMTH: Partial<Record<Subcategory, number>> = {
  tank: 1, shorts: 1, sandals: 1, tshirt: 2, polo: 2, skirt: 2, onePiece: 2, jumpsuit: 3, shirt: 2, knit: 4, cardigan: 4,
  sweatshirt: 4, leather: 4, coat: 5, boots: 4, scarf: 4,
};

export const setCategory = (item: ClothingItem, category: Category) =>
  category === item.category ? Promise.resolve(0) : setType(item, SUBCATEGORIES[category][0], category);

const setType = (item: ClothingItem, subcategory: Subcategory, category = item.category) =>
  updateItem(item.id, { category, subcategory, warmth: WARMTH[subcategory] ?? 3 });

export function CategoryChips({ item }: { item: ClothingItem }) {
  return <ChipGroup label={t('category')}>{CATEGORIES.map((c) => <Chip key={c} on={item.category === c} onClick={() => void setCategory(item, c)}>{term(c)}</Chip>)}</ChipGroup>;
}

export function TypeSelect({ item }: { item: ClothingItem }) {
  if (!item.category) return null;
  // A new item can still land in the wrong category, so the list offers all of them.
  const groups = item.draft ? CATEGORIES : [item.category];
  return (
    <select aria-label={t('type')} className="field" value={item.subcategory ?? ''}
      onChange={(e) => {
        const sub = e.target.value as Subcategory;
        void setType(item, sub, CATEGORIES.find((c) => (SUBCATEGORIES[c] as readonly string[]).includes(sub)));
      }}>
      {!item.subcategory && <option value="" disabled>{t('type')}</option>}
      {groups.map((c) => <optgroup key={c} label={term(c)}>{SUBCATEGORIES[c].map((s) => <option key={s} value={s}>{term(s)}</option>)}</optgroup>)}
    </select>
  );
}

/** Typing stays local and is saved shortly after, so each key press does not redraw the closet. */
export function TextInput({ value, onSave, ...props }: Omit<React.ComponentProps<'input'>, 'value'> & { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string>();
  useEffect(() => {
    if (draft === undefined) return;
    const timer = setTimeout(() => onSave(draft.trim()), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  return <input {...props} className={`field ${props.className ?? ''}`} value={draft ?? value} onChange={(e) => setDraft(e.target.value)}
    onBlur={() => { if (draft !== undefined) { onSave(draft.trim()); setDraft(undefined); } }} />;
}

export function BrandInput({ item }: { item: ClothingItem }) {
  const brands = useLiveQuery(async () => [...new Set((await db.items.toArray()).flatMap((i) => (i.brand && !i.deletedAt ? [i.brand] : [])))].sort());
  return (
    <>
      <TextInput id={`brand-${item.id}`} value={item.brand ?? ''} list={`brands-${item.id}`} aria-label={t('brand')} placeholder={t('brand')} autoCapitalize="words" autoComplete="off"
        onSave={(v) => void updateItem(item.id, { brand: v || undefined })} />
      <datalist id={`brands-${item.id}`}>{brands?.map((b) => <option key={b} value={b} />)}</datalist>
    </>
  );
}
