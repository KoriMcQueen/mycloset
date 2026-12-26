import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Palette, ShoppingBag, Star, Trash2, WashingMachine } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLayoutEffect, useRef } from 'react';
import { db, deleteItem, purgeDeleted, restoreItem, today, UNDO_TIME, updateItem } from '../db';
import { itemTitle, showDate, t, term, useLang } from '../i18n';
import { retryItem, useOriginal } from '../lib/upload';
import { go, goBack } from '../nav';
import { WornIn } from './Outfits';
import { COLORS, CURRENCIES, SEASONS, STYLES, type ClothingItem, type ColorName, type Currency } from '../types';
import { arriveAt, leaveFrom, SPRING } from '../ui/motion';
import { BrandInput, CategoryChips, TextInput, TypeSelect } from '../ui/ItemFields';
import { Button, Chip, ChipGroup, Field, IconButton, PageHeader, Photo, toast, toggle } from '../ui/parts';

export const SWATCH: Record<ColorName, string> = {
  black: '#17181a', gray: '#8d8f94', white: '#fafafa', beige: '#d8c7a9', brown: '#5f4636', burgundy: '#5c1524', red: '#b7262b', pink: '#e8a7b5',
  orange: '#d9682a', yellow: '#efd26b', olive: '#6b6a3b', green: '#2f6b46', lightblue: '#a9c8ee', blue: '#2f5fa8', navy: '#1f2747', purple: '#6a4c93',
};

export function Item({ id }: { id: string }) {
  useLang();
  const found = useLiveQuery(async () => ({ item: await db.items.get(id) }), [id]);
  const hero = useRef<HTMLDivElement>(null);
  // Read on the way out, so the photo can shrink back into its tile.
  useLayoutEffect(() => {
    const box = hero;
    return () => leaveFrom(box.current?.querySelector('img'), id);
  }, [id]);
  if (!found) return null;
  const { item } = found;
  if (!item || item.deletedAt) return <main><PageHeader title={t('missing')} /></main>;

  const save = (patch: Partial<ClothingItem>) => void updateItem(item.id, patch);
  const remove = () => {
    void deleteItem(item.id);
    goBack();
    toast(t('deleted'), () => void restoreItem(item.id));
    setTimeout(() => void purgeDeleted(), UNDO_TIME + 1000);
  };
  const busy = item.processing === 'queued' || item.processing === 'working';
  const main = item.colors[0]?.name;
  const setMain = (name: ColorName) => {
    const rest = item.colors.filter((c) => c.name !== name);
    save({ colors: [item.colors.find((c) => c.name === name) ?? { name, hex: SWATCH[name], ratio: 1 }, ...rest.slice(main && !item.colors.some((c) => c.name === name) ? 1 : 0)] });
  };

  return (
    <main className="mx-auto max-w-xl pb-16">
      <PageHeader title={itemTitle(item)}><IconButton label={t('delete')} onClick={remove}><Trash2 size={20} /></IconButton></PageHeader>
      <div ref={hero} className="relative bg-tile p-8">
        <Photo id={item.imageId ?? item.originalImageId} alt={itemTitle(item)} onReady={(img) => arriveAt(img, item.id)} className={`mx-auto block h-[46dvh] w-full ${busy ? 'breathe' : ''}`} />
        {busy && <p className="absolute inset-x-0 bottom-3 text-center text-sm">{t(item.processing as 'queued' | 'working')}</p>}
      </div>
      {!busy && item.imageId && <div className="px-5 pt-3"><Button kind="quiet" onClick={() => go(`color-${item.id}`)}><Palette size={20} />{t('edit_color')}</Button></div>}
      {!busy && item.originalImageId && (
        <div className="flex flex-wrap items-center gap-x-5 px-5 pt-2">
          {item.processing === 'failed' && <p className="w-full pt-2 text-alert">{t('bg_failed')}</p>}
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => void retryItem(item.id)}>{t(item.processing === 'failed' ? 'try_again' : 'remove_bg')}</button>
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => void useOriginal(item.id)}>{t('use_original')}</button>
        </div>
      )}

      {!item.draft && <WornIn itemId={item.id} />}

      <div className="space-y-7 px-5 pt-6">
        {!item.draft && item.ownership === 'wishlist' && <Button onClick={() => { save({ ownership: 'owned' }); toast(t('moved_closet'), () => save({ ownership: 'wishlist' })); }}><ShoppingBag size={20} />{t('bought_it')}</Button>}
        {!item.draft && item.ownership === 'owned' && (
          <div className="flex items-center gap-4">
            <Button kind={item.manualLaundry ? 'main' : 'quiet'} onClick={() => save(item.manualLaundry ? { manualLaundry: false, lastWashedOn: today() } : { manualLaundry: true })}>
              <span className="relative size-5">
                <AnimatePresence initial={false}>
                  <motion.span key={String(item.manualLaundry)} className="absolute inset-0" initial={{ scale: 0, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0, rotate: 90, opacity: 0 }} transition={SPRING}>
                    {item.manualLaundry ? <Check size={20} /> : <WashingMachine size={20} />}
                  </motion.span>
                </AnimatePresence>
              </span>
              {t(item.manualLaundry ? 'washed' : 'to_laundry')}
            </Button>
            {item.lastWashedOn && <p className="text-sm text-muted">{t('last_washed', { d: showDate(new Date(`${item.lastWashedOn}T00:00`)) })}</p>}
          </div>
        )}
        <CategoryChips item={item} />
        {item.category && <Field label={t('type')}><TypeSelect item={{ ...item, draft: undefined }} /></Field>}
        <Field label={t('brand')}><BrandInput item={item} /></Field>
        <Field label={t('name')}><TextInput id="name" value={item.name ?? ''} onSave={(v) => save({ name: v || undefined })} /></Field>
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">{t('main_color')}{main && `: ${term(main)}`}</legend>
          <div className="grid grid-cols-8 justify-items-center gap-y-1">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={term(c)} aria-pressed={main === c} onClick={() => setMain(c)} className="grid size-11 place-items-center rounded-full">
                <span className={`size-7 rounded-full border border-line ${main === c ? 'outline-2 outline-offset-2 outline-ink' : ''}`} style={{ background: item.colors.find((x) => x.name === c)?.hex ?? SWATCH[c] }} />
              </button>
            ))}
          </div>
        </fieldset>
        <ChipGroup label={t('season')}>{SEASONS.map((s) => <Chip key={s} on={item.seasons.includes(s)} onClick={() => save({ seasons: toggle(item.seasons, s) })}>{term(s)}</Chip>)}</ChipGroup>
        <ChipGroup label={t('style')}>{STYLES.map((s) => <Chip key={s} on={item.styles.includes(s)} onClick={() => save({ styles: toggle(item.styles, s) })}>{term(s)}</Chip>)}</ChipGroup>
        <div className="grid grid-cols-[1fr_6rem] items-end gap-3">
          <Field label={t('price')}>
            <TextInput id="price" inputMode="decimal" dir="ltr" value={item.price?.toString() ?? ''}
              onSave={(v) => { const n = parseFloat(v.replace(',', '.')); save({ price: Number.isFinite(n) && n >= 0 ? n : undefined }); }} />
          </Field>
          <select aria-label={t('currency')} className="field" value={item.currency} onChange={(e) => save({ currency: e.target.value as Currency })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <Field label={t('bought')}><input id="bought" type="date" className="field appearance-none" max={today()} value={item.purchaseDate ?? ''} onChange={(e) => save({ purchaseDate: e.target.value || undefined })} /></Field>
        <Field label={`${t('warmth')}: ${t(`warmth_${item.warmth as 1 | 2 | 3 | 4 | 5}`)}`}>
          <input id="warmth" type="range" min={1} max={5} value={item.warmth} onChange={(e) => save({ warmth: +e.target.value })} className="h-11 w-full accent-ink" />
        </Field>
        <label className="flex min-h-11 items-center justify-between">{t('rain')}<input id="rain" type="checkbox" className="size-6 accent-ink" checked={item.waterproof} onChange={(e) => save({ waterproof: e.target.checked })} /></label>
        <fieldset>
          <legend className="text-sm text-muted">{t('rating')}</legend>
          <div className="-ms-2 flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <IconButton key={n} label={t('stars', { n })} aria-pressed={item.rating === n} onClick={() => save({ rating: item.rating === n ? undefined : n })}>
                <Star size={24} className={(item.rating ?? 0) >= n ? 'fill-ink' : 'text-muted'} />
              </IconButton>
            ))}
          </div>
        </fieldset>
      </div>
    </main>
  );
}
