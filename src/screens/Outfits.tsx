import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Copy, GalleryHorizontal, LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { db, uid } from '../db';
import { countOutfits, itemTitle, t, useLang, vibeName } from '../i18n';
import { vibeFor } from '../lib/vibe';
import { outfitPicture } from '../look/picture';
import { go, goBack } from '../nav';
import type { ClothingItem, Outfit as OutfitRow } from '../types';
import { Figure, LookPhoto } from '../ui/Figure';
import { FlatLook } from '../ui/FlatLook';
import { LookMode, useFigureMode } from '../ui/LookMode';
import { Runway } from '../ui/Runway';
import { HoldMenu, useHold, type Held } from '../ui/HoldMenu';
import { SettingsButton } from '../ui/SettingsButton';
import { Title } from '../ui/Title';
import { WearSheet } from './Calendar';
import { arriveBox, followLight, hasSpot, leaveBox, revealFrom, RollingText, SwapIcon } from '../ui/motion';
import { AddPictures, usePictures, Wall } from './Inspo';
import { IconButton, done, PageHeader, Photo, toast } from '../ui/parts';
import { useFeed } from '../ui/useFeed';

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
const useView = create<{ view: 'runway' | 'grid'; side: 'mine' | 'inspo' }>(() => ({ view: 'grid', side: 'mine' }));

const removeOutfit = (id: string, onUndo?: () => void) => {
  void db.outfits.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
  toast(t('outfit_deleted'), () => { onUndo?.(); void db.outfits.update(id, { deletedAt: undefined, updatedAt: Date.now() }); });
};

let scrolled = 0;
const boardIn = (el: Element | null | undefined) => el?.querySelector<HTMLElement>('[data-board]');

export function Outfits() {
  useLang();
  const all = useLooks();
  const { view, side } = useView();
  const mine = side === 'mine';
  const { on: figure } = useFigureMode();
  const list = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<Held>();
  const hold = useHold(setHeld);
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
  const lifted = held && all.find((o) => o.outfit.id === held.id);
  return (
    <main className="mx-auto max-w-5xl pb-32 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between ps-5 pe-3">
        <div className="flex items-baseline gap-3">
          <Title text={t('studio')} />
          {mine ? all.length > 0 && <RollingText className="text-muted" text={countOutfits(all.length)} /> : !!pictures?.length && <RollingText className="text-muted" text={t('pictures', { n: pictures.length })} />}
        </div>
        <div className="flex">
        {!mine ? <AddPictures /> : all.length > 0 && (
          <IconButton label={t(view === 'runway' ? 'view_grid' : 'view_runway')} onClick={(e) => { const at = { x: e.clientX, y: e.clientY }; useView.setState({ view: view === 'runway' ? 'grid' : 'runway' }); requestAnimationFrame(() => revealFrom(list.current, at)); }}>
            <SwapIcon id={view}>{view === 'runway' ? <LayoutGrid size={22} /> : <GalleryHorizontal size={22} />}</SwapIcon>
          </IconButton>
        )}
        <SettingsButton />
        </div>
      </header>
      <div className="flex items-center justify-between ps-5 pe-3 pt-4">
        <div role="group" aria-label={t('show_as')} className="flex shrink-0 rounded-full border border-line bg-card p-0.5 text-sm">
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
            <li key={outfit.id} className={held?.id === outfit.id ? 'opacity-0' : ''}>
              <button type="button" data-look-tile={outfit.id} {...hold.bind(outfit.id)} onClick={(e) => { if (hold.wasHeld() && e.detail) return; if (!figure) leaveBox(boardIn(e.currentTarget), outfit.id); go(`outfit-${outfit.id}`); }} className="tile block w-full text-start">
                <span data-lift onPointerDownCapture={followLight} onPointerMove={followLight} className="spotlight relative block rounded bg-tile p-2 shadow-[0_1px_2px_rgb(22_24_29/0.08)]">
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
      {lifted && (
        <HoldMenu key={lifted.outfit.id} held={held!} label={t('outfit_options')} className="p-2" picture={() => outfitPicture(lifted.items, lifted.outfit.layout, figure)}
          onEdit={() => go(`edit-${lifted.outfit.id}`)} onDelete={() => removeOutfit(lifted.outfit.id)} onClose={() => setHeld(undefined)}>
          {figure ? <LookPhoto outfitId={lifted.outfit.id} items={lifted.items} className="size-full" /> : <FlatLook small items={lifted.items} layout={lifted.outfit.layout} className="size-full" />}
        </HoldMenu>
      )}
    </main>
  );
}

export function Outfit({ id: start }: { id: string }) {
  useLang();
  const { on: figure } = useFigureMode();
  const [wearing, setWearing] = useState(false);
  const all = useOutfits();
  const { at, rest, list, show, feed } = useFeed('outfit', all?.map((o) => o.outfit.id), start);
  const ready = !!all;
  const now = useRef({ at, id: start });
  now.current = { at, id: all?.[at]?.outfit.id ?? start };
  useLayoutEffect(() => {
    if (!ready) return;
    const rows = list.current;
    const board = () => boardIn(rows?.children[now.current.at]);
    arriveBox(board(), start);
    return () => leaveBox(board(), now.current.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const tools = useRef<HTMLElement>(null);
  // Messages stand above the row of tools, which is what comes next after a copy.
  useEffect(() => {
    if (!tools.current) return;
    const root = document.documentElement.style;
    root.setProperty('--toast', `calc(${Math.round(innerHeight - tools.current.getBoundingClientRect().top - scrollY + 10)}px - env(safe-area-inset-bottom))`);
    return () => { root.removeProperty('--toast'); };
  }, [ready]);
  if (!all) return null;
  if (!all[at]) return <main><PageHeader title={t('outfit')} /></main>;
  const { outfit, items } = all[at];
  const { id } = outfit;
  const duplicate = async () => {
    // The copy stands right before the one it came from, and opens, ready to be changed.
    const copy: OutfitRow = { ...structuredClone(outfit), id: uid(), importRef: undefined, createdAt: outfit.createdAt + 0.5, updatedAt: Date.now() };
    show(copy.id);
    await db.outfits.add(copy);
    done(t('duplicated'), () => void db.outfits.delete(copy.id));
  };
  const remove = () => {
    removeOutfit(id, () => show(id));
    if (all.length === 1) goBack('studio');
  };
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--banner,0px))] max-w-xl flex-col">
      <PageHeader title={outfitTitle(outfit, items)}><LookMode /></PageHeader>
      <ul {...feed}>
        {all.map((o, n) => (
          <li key={o.outfit.id} className="h-[calc(100%-32px)] snap-start pb-2 last:h-full">
            {/* Far outfits wait, so a long list stays light. */}
            <div className="h-full overflow-hidden bg-tile text-on-tile">{Math.abs(n - at) < 3 && (figure
              ? <Dressed id={o.outfit.id} items={o.items} live={o.outfit.id === rest} />
              : <FlatLook small={Math.abs(n - at) > 1} items={o.items} layout={o.outfit.layout} onOpen={(i) => go(`item-${i.id}`)} className="h-full" />)}
            </div>
          </li>
        ))}
      </ul>
      <footer ref={tools} className="flex items-center justify-evenly px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1">
        <IconButton label={t('edit_outfit')} onClick={() => go(`edit-${id}`)}><Pencil size={20} /></IconButton>
        <IconButton label={t('duplicate_outfit')} onClick={() => void duplicate()}><Copy size={20} /></IconButton>
        <IconButton label={t('add_to_calendar')} onClick={() => setWearing(true)}><CalendarPlus size={21} /></IconButton>
        <IconButton label={t('delete_outfit')} onClick={remove}><Trash2 size={20} /></IconButton>
      </footer>
      {wearing && <WearSheet outfit={outfit} items={items} onClose={() => setWearing(false)} />}
    </main>
  );
}

/** The pieces on their own, beside the look they make. Only the outfit in view gets the figure that turns, the others a still of it. */
function Dressed({ id, items, live }: { id: string; items: ClothingItem[]; live: boolean }) {
  return (
    <div className="grid h-full grid-cols-[24%_1fr]">
      <ul className="flex min-h-0 flex-col justify-evenly gap-1 py-4 ps-3">
        {items.map((i) => (
          <li key={i.id} className="min-h-0">
            <button type="button" aria-label={[i.brand, itemTitle(i)].filter(Boolean).join(' ')} onClick={() => go(`item-${i.id}`)} className="block w-full">
              <Photo id={i.thumbId} alt="" className={`mx-auto block w-full ${items.length > 7 ? 'h-[7.2dvh]' : 'h-[9.5dvh]'}`} />
            </button>
          </li>
        ))}
      </ul>
      {live ? <Figure outfitId={id} items={items} word={(find(items, 'outerwear') ?? find(items, 'top'))?.brand} className="h-full min-h-0" /> : <LookPhoto outfitId={id} items={items} className="h-full min-h-0" />}
    </div>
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
