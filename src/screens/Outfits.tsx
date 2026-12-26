import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, ChevronLeft, ChevronRight, GalleryHorizontal, LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { create } from 'zustand';
import { db } from '../db';
import { countOutfits, itemTitle, t, useLang, vibeName } from '../i18n';
import { vibeFor } from '../lib/vibe';
import { go, goBack } from '../nav';
import type { ClothingItem, Outfit as OutfitRow } from '../types';
import { Figure, LookPhoto } from '../ui/Figure';
import { FlatLook } from '../ui/FlatLook';
import { LookMode, useFigureMode } from '../ui/LookMode';
import { Runway } from '../ui/Runway';
import { Title } from '../ui/Title';
import { WearSheet } from './Calendar';
import { followLight, RollingText } from '../ui/motion';
import { IconButton, PageHeader, Photo, toast } from '../ui/parts';

/** Outfits in the order they came in, with the items that are still in the closet. */
function useOutfits() {
  return useLiveQuery(async () => {
    const items = new Map((await db.items.toArray()).filter((i) => !i.deletedAt).map((i) => [i.id, i]));
    const rows = (await db.outfits.toArray()).filter((o) => !o.deletedAt).sort((a, b) => b.createdAt - a.createdAt);
    return rows.map((outfit) => ({ outfit, items: outfit.itemIds.flatMap((id) => items.get(id) ?? []) })).filter((o) => o.items.length);
  });
}

/** Outfits with their titles, for the views that show one at a time. */
export const useLooks = () => useOutfits()?.map((o) => ({ ...o, title: outfitTitle(o.outfit, o.items) }));

/** What the outfit is known by: the occasion it suits. */
const outfitTitle = (outfit: OutfitRow, items: ClothingItem[]) => outfit.name ?? vibeName(vibeFor(outfit, items));

const find = (items: ClothingItem[], category: ClothingItem['category']) => items.find((i) => i.category === category);
const useView = create<{ view: 'runway' | 'grid' }>(() => ({ view: 'grid' }));

export function Outfits() {
  useLang();
  const all = useLooks();
  const { view } = useView();
  const { on: figure } = useFigureMode();
  if (!all) return null;
  return (
    <main className="mx-auto max-w-5xl pb-32 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between ps-5 pe-3">
        <div className="flex items-baseline gap-3">
          <Title text={t('studio')} />
          {all.length > 0 && <RollingText className="text-muted" text={countOutfits(all.length)} />}
        </div>
        {all.length > 0 && (
          <IconButton label={t(view === 'runway' ? 'view_grid' : 'view_runway')} onClick={() => useView.setState({ view: view === 'runway' ? 'grid' : 'runway' })}>
            {view === 'runway' ? <LayoutGrid size={22} /> : <GalleryHorizontal size={22} />}
          </IconButton>
        )}
      </header>
      {all.length > 0 && <div className="flex px-5 pt-4"><LookMode /></div>}
      {all.length && view === 'runway' ? <Runway looks={all} onOpen={(id) => go(`outfit-${id}`)} /> : all.length ? (
        <ul className="mt-6 grid grid-cols-2 gap-x-2 gap-y-6 px-2 sm:grid-cols-3 md:grid-cols-4">
          {all.map(({ outfit, items, title }) => (
            <li key={outfit.id}>
              <button type="button" onClick={() => go(`outfit-${outfit.id}`)} className="tile block w-full text-start [contain-intrinsic-size:auto_320px] [content-visibility:auto]">
                <span onPointerDownCapture={followLight} onPointerMove={followLight} className="spotlight relative block rounded bg-tile p-2 shadow-[0_1px_2px_rgb(22_24_29/0.08)]">
                  {figure ? <LookPhoto outfitId={outfit.id} items={items} className="aspect-[5/8]" /> : <FlatLook items={items} layout={outfit.layout} className="aspect-[4/5]" />}
                </span>
                <span className="mt-2 block truncate px-2 leading-tight">{title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <section className="px-5 pt-16">
          <h2 className="font-display text-3xl">{t('no_outfits')}</h2>
          <p className="mt-2 max-w-sm text-muted">{t('no_outfits_body')}</p>
        </section>
      )}
    </main>
  );
}

export function Outfit({ id }: { id: string }) {
  const lang = useLang();
  const { on: figure } = useFigureMode();
  const [wearing, setWearing] = useState(false);
  const all = useOutfits();
  if (!all) return null;
  const at = all.findIndex((o) => o.outfit.id === id);
  if (at < 0) return <main><PageHeader title={t('outfit')} /></main>;
  const { outfit, items } = all[at];
  const [Prev, Next] = lang === 'he' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  // Replaces the address, so Back returns to the grid and not through every look.
  const show = (to: number) => location.replace(`#outfit-${all[to].outfit.id}`);
  const remove = () => {
    void db.outfits.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
    goBack('studio');
    toast(t('outfit_deleted'), () => void db.outfits.update(id, { deletedAt: undefined, updatedAt: Date.now() }));
  };
  return (
    <main className="mx-auto max-w-xl">
      <PageHeader title={outfitTitle(outfit, items)}><LookMode /></PageHeader>
      {!figure ? <FlatLook items={items} layout={outfit.layout} onOpen={(i) => go(`item-${i.id}`)} className="h-[74dvh] bg-tile text-on-tile" /> : <div className="grid h-[76dvh] grid-cols-[24%_1fr] bg-tile text-on-tile">
        {/* The pieces on their own, beside the look they make. */}
        <ul className="flex flex-col justify-evenly gap-1 py-4 ps-3">
          {items.map((i) => (
            <li key={i.id} className="min-h-0">
              <button type="button" aria-label={[i.brand, itemTitle(i)].filter(Boolean).join(' ')} onClick={() => go(`item-${i.id}`)} className="block w-full">
                <Photo id={i.thumbId} alt="" className={`mx-auto block w-full ${items.length > 7 ? 'h-[7.2dvh]' : 'h-[9.5dvh]'}`} />
              </button>
            </li>
          ))}
        </ul>
        <Figure key={id} outfitId={id} items={items} word={(find(items, 'outerwear') ?? find(items, 'top'))?.brand} className="h-[74dvh]" />
      </div>}
      <footer className="flex items-center justify-between px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
        <IconButton label={t('previous')} disabled={at === 0} className="disabled:opacity-30" onClick={() => show(at - 1)}><Prev size={24} /></IconButton>
        <div className="flex items-center gap-3">
          <IconButton label={t('edit_outfit')} onClick={() => go(`edit-${id}`)}><Pencil size={20} /></IconButton>
          <IconButton label={t('add_to_calendar')} onClick={() => setWearing(true)}><CalendarPlus size={21} /></IconButton>
          <IconButton label={t('delete_outfit')} onClick={remove}><Trash2 size={20} /></IconButton>
        </div>
        <IconButton label={t('next')} disabled={at === all.length - 1} className="disabled:opacity-30" onClick={() => show(at + 1)}><Next size={24} /></IconButton>
      </footer>
      {wearing && <WearSheet outfit={outfit} items={items} onClose={() => setWearing(false)} />}
    </main>
  );
}

/** The outfits an item is part of, on the item's page. */
export function WornIn({ itemId }: { itemId: string }) {
  const { on: figure } = useFigureMode();
  const looks = useOutfits()?.filter((o) => o.outfit.itemIds.includes(itemId));
  if (!looks?.length) return null;
  return (
    <section className="pt-6">
      <h2 className="mb-2 px-5 text-sm text-muted">{t('worn_in')}</h2>
      <div className="scroller gap-2 px-5">
        {looks.map(({ outfit, items }) => (
          <button key={outfit.id} type="button" aria-label={outfitTitle(outfit, items)} onClick={() => go(`outfit-${outfit.id}`)} className="w-24 shrink-0 rounded bg-tile p-1.5">
            {figure ? <LookPhoto outfitId={outfit.id} items={items} className="aspect-[5/8]" /> : <FlatLook items={items} layout={outfit.layout} className="aspect-[4/5]" />}
          </button>
        ))}
      </div>
    </section>
  );
}
