import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Palette, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { db, deleteItem, purgeDeleted, restoreItem, today, UNDO_TIME, updateItem } from '../db';
import { itemTitle, shadeName, t, term, useLang } from '../i18n';
import { SWATCH } from '../lib/color';
import { shadeOf, SHADES, withShade } from '../lib/shade';
import { retryItem, useOriginal } from '../lib/upload';
import { go, goBack } from '../nav';
import { WornIn } from './Outfits';
import { COLORS, CURRENCIES, SEASONS, STYLES, type ClothingItem, type ColorName, type Currency } from '../types';
import { arriveAt, leaveFrom, pulse } from '../ui/motion';
import { BrandInput, CategoryChips, TextInput, TypeSelect } from '../ui/ItemFields';
import { Button, Chip, ChipGroup, Field, IconButton, PageHeader, Photo, done, toast, toggle } from '../ui/parts';

export function Item({ id }: { id: string }) {
  useLang();
  const found = useLiveQuery(async () => ({ item: await db.items.get(id) }), [id]);
  const [more, setMore] = useState(false);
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
  const shade = shadeOf(item);
  const setMain = (name: ColorName) => {
    const rest = item.colors.filter((c) => c.name !== name);
    save({ shade: undefined, colors: [item.colors.find((c) => c.name === name) ?? { name, hex: SWATCH[name], ratio: 1 }, ...rest.slice(main && !item.colors.some((c) => c.name === name) ? 1 : 0)] });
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
        {!item.draft && item.ownership === 'wishlist' && <Button onClick={() => { save({ ownership: 'owned' }); done(t('moved_closet'), () => save({ ownership: 'wishlist' })); }}><ShoppingBag size={20} />{t('bought_it')}</Button>}
        <CategoryChips item={item} />
        {item.category && <Field label={t('type')}><TypeSelect item={{ ...item, draft: undefined }} /></Field>}
        <Field label={t('brand')}><BrandInput item={item} /></Field>
        {/* A fieldset is as wide as what is in it unless told otherwise, and the shades scroll. */}
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm text-muted">{t('main_color')}{main && `: ${term(main)}${shade ? `, ${shadeName(shade)}` : ''}`}</legend>
          <div className="grid grid-cols-8 justify-items-center gap-y-1">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={term(c)} aria-pressed={main === c} onClick={(e) => { pulse(e.currentTarget.firstElementChild); setMain(c); }} className="grid size-11 place-items-center rounded-full">
                <span className={`size-7 rounded-full border border-line ${main === c ? 'outline-2 outline-offset-2 outline-ink' : ''}`} style={{ background: item.colors.find((x) => x.name === c)?.hex ?? SWATCH[c] }} />
              </button>
            ))}
          </div>
          {main && (
            <div role="group" aria-label={t('shade')} className="scroller -mx-5 mt-2 gap-2 px-5">
              {SHADES[main].map((s) => (
                <Chip key={s.id} on={shade?.id === s.id} onClick={() => save(withShade(item, s))}>
                  <span className="size-4 shrink-0 rounded-full border border-line" style={{ background: s.hex }} /><span className="whitespace-nowrap">{shadeName(s)}</span>
                </Chip>
              ))}
            </div>
          )}
        </fieldset>
        <ChipGroup label={t('season')}>{SEASONS.map((s) => <Chip key={s} on={item.seasons.includes(s)} onClick={() => save({ seasons: toggle(item.seasons, s) })}>{term(s)}</Chip>)}</ChipGroup>
        <fieldset>
          <legend className="text-sm text-muted">{t('rating')}</legend>
          <div className="-ms-2 flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <IconButton key={n} label={t('stars', { n })} aria-pressed={item.rating === n} onClick={(e) => { if (item.rating !== n) pulse(e.currentTarget); save({ rating: item.rating === n ? undefined : n }); }}>
                <Star size={24} className={(item.rating ?? 0) >= n ? 'fill-ink' : 'text-muted'} />
              </IconButton>
            ))}
          </div>
        </fieldset>
        <Button kind="quiet" className="w-full" aria-expanded={more} onClick={() => setMore(!more)}>
          {t(more ? 'less_details' : 'more_details')}<ChevronDown size={18} className={`transition-transform duration-200 ${more ? 'rotate-180' : ''}`} />
        </Button>
        {more && <div className="space-y-7">
        <Field label={t('name')}><TextInput id="name" value={item.name ?? ''} onSave={(v) => save({ name: v || undefined })} /></Field>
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
        </div>}
      </div>
    </main>
  );
}
