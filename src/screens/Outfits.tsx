import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, ChevronLeft, ChevronRight, Copy, GalleryHorizontal, LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { db, uid } from '../db';
import { countOutfits, itemTitle, t, useLang, vibeName } from '../i18n';
import { vibeFor } from '../lib/vibe';
import { coming, go, goBack } from '../nav';
import type { ClothingItem, Outfit as OutfitRow } from '../types';
import { Figure, LookPhoto } from '../ui/Figure';
import { FlatLook } from '../ui/FlatLook';
import { LookMode, useFigureMode } from '../ui/LookMode';
import { Runway } from '../ui/Runway';
import { Title } from '../ui/Title';
import { WearSheet } from './Calendar';
import { arriveBox, followLight, hasSpot, leaveBox, revealFrom, RollingText, SwapIcon } from '../ui/motion';
import { AddPictures, usePictures, Wall } from './Inspo';
import { IconButton, done, PageHeader, Photo, toast } from '../ui/parts';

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
export const useView = create<{ view: 'runway' | 'grid'; side: 'mine' | 'inspo' }>(() => ({ view: 'grid', side: 'mine' }));

let scrolled = 0;
const boardIn = (el: Element | null | undefined) => el?.querySelector<HTMLElement>('[data-board]');

export function Outfits() {
  useLang();
  const all = useLooks();
  const { view, side } = useView();
  const mine = side === 'mine';
  const { on: figure } = useFigureMode();
  const list = useRef<HTMLDivElement>(null);
  const ready = !!all;
  // The grid opens where it was left, and the outfit that was open goes back to its tile.
  useLayoutEffect(() => {
    if (!ready) return;
    scrollTo(0, scrolled);
    const home = [...document.querySelectorAll<HTMLElement>('[data-look-tile]')].find((el) => hasSpot(el.dataset.lookTile!));
    if (home) arriveBox(boardIn(home), home.dataset.lookTile!);
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const track = () => { scrolled = scrollY; };
    addEventListener('scroll', track, { passive: true });
    return () => removeEventListener('scroll', track);
  }, [ready]);
  const pictures = usePictures();
  if (!all) return null;
  return (
    <main className="mx-auto max-w-5xl pb-32 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between ps-5 pe-3">
        <div className="flex items-baseline gap-3">
          <Title text={t('studio')} />
          {mine ? all.length > 0 && <RollingText className="text-muted" text={countOutfits(all.length)} /> : !!pictures?.length && <RollingText className="text-muted" text={t('pictures', { n: pictures.length })} />}
        </div>
        {!mine ? <AddPictures /> : all.length > 0 && (
          <IconButton label={t(view === 'runway' ? 'view_grid' : 'view_runway')} onClick={(e) => { const at = { x: e.clientX, y: e.clientY }; useView.setState({ view: view === 'runway' ? 'grid' : 'runway' }); requestAnimationFrame(() => revealFrom(list.current, at)); }}>
            <SwapIcon id={view}>{view === 'runway' ? <LayoutGrid size={22} /> : <GalleryHorizontal size={22} />}</SwapIcon>
          </IconButton>
        )}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div role="group" aria-label={t('studio')} className="flex shrink-0 rounded-full border border-line bg-card p-0.5 text-sm">
          {(['mine', 'inspo'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => useView.setState({ side: s })}
              className={`min-h-10 rounded-full px-3.5 transition-colors ${side === s ? 'bg-ink font-semibold text-on-ink' : 'text-muted'}`}>{t(s)}</button>
          ))}
        </div>
        {mine && all.length > 0 && <LookMode />}
      </div>
      <div ref={list}>
      {!mine ? <Wall pictures={pictures} /> : all.length && view === 'runway' ? <Runway looks={all} onOpen={(id) => go(`outfit-${id}`)} /> : all.length ? (
        <ul className="mt-6 grid grid-cols-2 gap-x-2 gap-y-6 px-2 sm:grid-cols-3 md:grid-cols-4">
          {all.map(({ outfit, items, title }) => (
            <li key={outfit.id}>
              <button type="button" data-look-tile={outfit.id} onClick={(e) => { if (!figure) leaveBox(boardIn(e.currentTarget), outfit.id); go(`outfit-${outfit.id}`); }} className="tile block w-full text-start">
                <span onPointerDownCapture={followLight} onPointerMove={followLight} className="spotlight relative block rounded bg-tile p-2 shadow-[0_1px_2px_rgb(22_24_29/0.08)]">
                  {figure ? <LookPhoto outfitId={outfit.id} items={items} className="aspect-[5/8]" /> : <FlatLook small items={items} layout={outfit.layout} className="aspect-[4/5]" />}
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
      </div>
    </main>
  );
}

export function Outfit({ id }: { id: string }) {
  const lang = useLang();
  const { on: figure } = useFigureMode();
  const [wearing, setWearing] = useState(false);
  const all = useOutfits();
  const stage = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);
  const ready = !!all;
  useLayoutEffect(() => {
    if (!ready) return;
    const box = stage;
    arriveBox(boardIn(box.current), id);
    return () => leaveBox(boardIn(box.current), id);
  }, [ready, id]);
  const tools = useRef<HTMLElement>(null);
  // Messages stand above the row of tools, which is what comes next after a copy.
  useEffect(() => {
    if (!tools.current) return;
    const root = document.documentElement.style;
    root.setProperty('--toast', `calc(${Math.round(innerHeight - tools.current.getBoundingClientRect().top - scrollY + 10)}px - env(safe-area-inset-bottom))`);
    return () => { root.removeProperty('--toast'); };
  }, [ready, id, figure]);
  if (!all) return null;
  const at = all.findIndex((o) => o.outfit.id === id);
  if (at < 0) return <main><PageHeader title={t('outfit')} /></main>;
  const { outfit, items } = all[at];
  const [Prev, Next] = lang === 'he' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  // Replaces the address, so Back returns to the grid and not through every look.
  const show = (to: number) => { coming.side = Math.sign(to - at); location.replace(`#outfit-${all[to].outfit.id}`); };
  const rtl = lang === 'he' ? -1 : 1;
  // Past the first and the last outfit the swipe barely gives.
  const give = (to: number) => (all[to] ? 0.7 : 0.12);
  const duplicate = async () => {
    // The copy stands right before the one it came from, and opens, ready to be changed.
    const copy: OutfitRow = { ...structuredClone(outfit), id: uid(), importRef: undefined, createdAt: outfit.createdAt + 0.5, updatedAt: Date.now() };
    await db.outfits.add(copy);
    coming.side = 1;
    location.replace(`#outfit-${copy.id}`);
    done(t('duplicated'), () => {
      if (location.hash.endsWith(copy.id)) location.replace(`#outfit-${id}`);
      void db.outfits.delete(copy.id);
    });
  };
  const remove = () => {
    void db.outfits.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
    goBack('studio');
    toast(t('outfit_deleted'), () => void db.outfits.update(id, { deletedAt: undefined, updatedAt: Date.now() }));
  };
  return (
    <main className="mx-auto max-w-xl">
      <PageHeader title={outfitTitle(outfit, items)}><MadeAfter outfitId={id} /><LookMode /></PageHeader>
      {!figure ? (
        <div className="overflow-hidden bg-tile text-on-tile">
          <motion.div ref={stage} drag="x" dragDirectionLock dragSnapToOrigin dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: give(at + rtl), right: give(at - rtl) }}
            onDragStart={() => { swiped.current = true; }}
            onDragEnd={(_, { offset, velocity }) => {
              setTimeout(() => { swiped.current = false; }, 50);
              const to = at + (offset.x < 0 ? 1 : -1) * rtl;
              if (all[to] && (Math.abs(offset.x) > 70 || Math.abs(velocity.x) > 450)) show(to);
            }}
            onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); } }}>
            <FlatLook items={items} layout={outfit.layout} onOpen={(i) => go(`item-${i.id}`)} className="h-[74dvh]" />
          </motion.div>
        </div>
      ) : <div className="grid h-[76dvh] grid-cols-[24%_1fr] bg-tile text-on-tile">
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
      <footer ref={tools} className="flex items-center justify-between px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
        <IconButton label={t('previous')} disabled={at === 0} className="disabled:opacity-30" onClick={() => show(at - 1)}><Prev size={24} /></IconButton>
        <div className="flex items-center gap-2">
          <IconButton label={t('edit_outfit')} onClick={() => go(`edit-${id}`)}><Pencil size={20} /></IconButton>
          <IconButton label={t('duplicate_outfit')} onClick={() => void duplicate()}><Copy size={20} /></IconButton>
          <IconButton label={t('add_to_calendar')} onClick={() => setWearing(true)}><CalendarPlus size={21} /></IconButton>
          <IconButton label={t('delete_outfit')} onClick={remove}><Trash2 size={20} /></IconButton>
        </div>
        <IconButton label={t('next')} disabled={at === all.length - 1} className="disabled:opacity-30" onClick={() => show(at + 1)}><Next size={24} /></IconButton>
      </footer>
      {wearing && <WearSheet outfit={outfit} items={items} onClose={() => setWearing(false)} />}
    </main>
  );
}

/** The picture the outfit was made after. */
function MadeAfter({ outfitId }: { outfitId: string }) {
  const from = usePictures()?.find((p) => p.outfitId === outfitId);
  return from && (
    <button type="button" aria-label={t('inspo')} onClick={() => go(`inspo-${from.id}`)} className="me-2 grid size-11 shrink-0 place-items-center">
      <Photo id={from.thumbId} alt="" className="size-10 rounded-full object-cover! object-[center_20%]" />
    </button>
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
            {figure ? <LookPhoto outfitId={outfit.id} items={items} className="aspect-[5/8]" /> : <FlatLook small items={items} layout={outfit.layout} className="aspect-[4/5]" />}
          </button>
        ))}
      </div>
    </section>
  );
}
