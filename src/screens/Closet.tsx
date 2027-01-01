import { useLiveQuery } from 'dexie-react-hooks';
import { Globe as GlobeIcon, LayoutGrid, Search, Settings2, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { db } from '../db';
import { countItems, itemTitle, searchText, shadeName, t, term, useLang } from '../i18n';
import { SHADES } from '../lib/shade';
import { colorRail, filterItems, shadesIn, NO_FILTERS, type Filters } from '../lib/closet';
import { go } from '../nav';
import { CATEGORIES, SEASONS, STYLES, type ClothingItem, type ColorName } from '../types';
import { DayLook } from '../ui/DayLook';
import { Globe } from '../ui/Globe';
import { Rail } from '../ui/Rail';
import { ShoeShelf } from '../ui/ShoeShelf';
import { Title } from '../ui/Title';
import { useAddMenu } from '../ui/AddMenu';
import { readImportFile } from '../ui/Import';
import { arriveAt, followLight, hasSpot, leaveFrom, revealFrom, RollingText, SPRING, SwapIcon } from '../ui/motion';
import { useDragOrder } from '../ui/useDragOrder';
import { Button, Chip, ChipGroup, IconButton, Photo, Sheet, toast, toggle } from '../ui/parts';
import { isDemo } from '../ui/env';
import { useDemo } from '../demo';

export const useFilters = create<{ f: Filters; set: (p: Partial<Filters>) => void }>((set) => ({
  f: NO_FILTERS,
  set: (p) => set((s) => ({ f: { ...s.f, ...p } })),
}));

export function Closet({ visible }: { visible: boolean }) {
  useLang();
  const all = useLiveQuery(() => db.items.toArray());
  const { f, set } = useFilters();
  const coming = useDemo((s) => s.missing);
  const [sheet, setSheet] = useState(false);
  const [view, setView] = useState<'grid' | 'rail' | 'globe'>('grid');
  const shelves = useRef<HTMLDivElement>(null);
  const [shelf, setShelf] = useState<'owned' | 'wishlist'>('owned');
  const items = useMemo(() => all?.filter((i) => !i.deletedAt && !i.draft && i.ownership === shelf) ?? [], [all, shelf]);
  const wishes = all?.some((i) => !i.deletedAt && !i.draft && i.ownership === 'wishlist') ?? false;
  // The last wish was bought or deleted: back to the closet.
  useEffect(() => { if (all && shelf === 'wishlist' && !wishes) setShelf('owned'); }, [all, shelf, wishes]);
  const drafts = all?.filter((i) => !i.deletedAt && i.draft).length ?? 0;
  const shown = useMemo(() => filterItems(items, f, searchText), [items, f]);
  const rail = useMemo(() => colorRail(items), [items]);
  const used = CATEGORIES.filter((c) => items.some((i) => i.category === c));
  const active = f.seasons.length + f.styles.length + f.brands.length;
  const saveOrder = async (ids: string[]) => {
    // Only the visible tiles trade places, so a filtered closet keeps the rest in order.
    const before = shown.map((i) => ({ key: i.id, changes: { sortOrder: i.sortOrder } }));
    const slots = before.map((b) => b.changes.sortOrder);
    setPending(ids);
    await db.items.bulkUpdate(ids.map((key, n) => ({ key, changes: { sortOrder: slots[n], updatedAt: Date.now() } })));
    toast(t('moved'), () => void db.items.bulkUpdate(before));
  };
  const { drag, onPointerDown, wasDrag } = useDragOrder(shown.map((i) => i.id), f.sort === 'mine', (ids) => void saveOrder(ids));
  const [pending, setPending] = useState<string[]>();
  useEffect(() => setPending(undefined), [shown]);
  const order = drag?.order ?? pending;
  const inOrder = order ? order.flatMap((id) => shown.find((i) => i.id === id) ?? []) : shown;
  const moveKey = inOrder.map((i) => i.id).join();
  const held = drag && shown.find((i) => i.id === drag.id);

  // Coming back from an item: its photo flies home to the tile.
  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      const home = [...document.querySelectorAll<HTMLElement>('[data-tile]')].find((el) => hasSpot(el.dataset.tile!));
      const img = home?.querySelector('img');
      if (home && img) arriveAt(img, home.dataset.tile!);
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);
  if (!all) return null;

  return (
    <main className="mx-auto min-h-dvh max-w-5xl bg-ground pb-32">
      {items.length > 0 && <DayLook visible={visible} />}
      <header id="shelf" className={`flex items-end justify-between ps-5 pe-3 ${items.length ? 'pt-6' : 'pt-[max(20px,env(safe-area-inset-top))]'}`}>
        <div className="flex items-baseline gap-3">
          <Title text={t('closet')} />
          {items.length > 0 && <RollingText className="text-muted" text={countItems(shown.length)} />}
        </div>
        <IconButton label={t('settings')} onClick={() => go('options')}><Settings2 size={22} /></IconButton>
      </header>

      {wishes && (
        <div role="group" aria-label={t('closet')} className="flex gap-2 px-5 pt-4">
          {(['owned', 'wishlist'] as const).map((s) => <Chip key={s} on={shelf === s} onClick={() => setShelf(s)}>{t(s === 'owned' ? 'closet' : 'wishlist')}</Chip>)}
        </div>
      )}
      {isDemo && coming > 0 && items.length > 0 && <p role="status" className="mx-5 mt-4 rounded border border-line bg-card px-4 py-3">{t('demo_coming', { x: countItems(coming) })}</p>}
      {drafts > 0 && (
        <button type="button" onClick={() => go('new')} className="mx-5 mt-5 flex min-h-12 w-[calc(100%-2.5rem)] items-center justify-between rounded bg-wine px-4 font-semibold text-on-wine">
          {t('new_waiting', { x: countItems(drafts) })}
        </button>
      )}

      {items.length === 0 ? (
        <section className="px-5 pt-16">
          <h2 className="font-display text-3xl">{t(isDemo ? 'loading' : 'empty_title')}</h2>
          {!isDemo && (
            <>
          <p className="mb-6 mt-2 max-w-sm text-muted">{t('empty_body')}</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => useAddMenu.setState({ open: true })}>{t('add_title')}</Button>
            <label className="press relative inline-flex min-h-12 items-center rounded border border-line bg-card px-5 font-semibold has-[:focus-visible]:outline-2">
              {t('import_file')}<input id="first-import" type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => void readImportFile(e.target.files?.[0])} />
            </label>
          </div>
            </>
          )}
        </section>
      ) : (
        <>
          <ColorRail rail={rail} chosen={f.colors} onPick={(c) => set({ colors: toggle(f.colors, c), shades: f.shades.filter((s) => !SHADES[c].some((x) => x.id === s)) })} />
          <ShadeRow items={items} colors={f.colors} chosen={f.shades} onPick={(s) => set({ shades: toggle(f.shades, s) })} />
          <div className="mt-5 flex gap-2 px-5">
            <div className="relative flex-1">
              <Search size={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
              <input id="search" type="search" value={f.query} onChange={(e) => set({ query: e.target.value })} aria-label={t('search')} placeholder={t('search')}
                className="field ps-10 [&::-webkit-search-cancel-button]:hidden" />
              {f.query && <button type="button" aria-label={t('clear')} onClick={() => set({ query: '' })} className="absolute end-0 top-0 grid size-12 place-items-center"><X size={18} /></button>}
            </div>
            <button type="button" aria-label={t('filters')} onClick={() => setSheet(true)} className="relative grid size-12 shrink-0 place-items-center rounded border border-line bg-card">
              <SlidersHorizontal size={20} />
              {active > 0 && <span className="absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-wine text-xs font-bold text-on-wine">{active}</span>}
            </button>
          </div>
          <div className="flex items-center">
          <div className="scroller mt-3 min-w-0 flex-1 scroll-px-5 gap-6 px-5" role="group" aria-label={t('category')}>
            {[undefined, ...used].map((c) => (
              <button key={c ?? 'all'} type="button" aria-pressed={f.category === c} onClick={() => set({ category: c })}
                className={`relative min-h-12 min-w-11 shrink-0 ${f.category === c ? '' : 'text-muted'}`}>
                {c ? term(c) : t('all')}
                {f.category === c && <motion.span layoutId="tab-line" transition={SPRING} className="absolute inset-x-0 bottom-0 h-0.5 bg-ink" />}
              </button>
            ))}
          </div>
          <div className="ms-2 me-2 mt-3 flex">
            {([['rail', HangerIcon], ['globe', GlobeIcon]] as const).map(([v, Icon]) => (
              <IconButton key={v} label={t(view === v ? 'view_grid' : `view_${v}`)} aria-pressed={view === v} onClick={(e) => { const at = { x: e.clientX, y: e.clientY }; setView(view === v ? 'grid' : v); requestAnimationFrame(() => revealFrom(shelves.current, at)); }} className={`transition-colors ${view === v ? 'bg-ink text-on-ink' : ''}`}>
                <SwapIcon id={String(view === v)}>{view === v ? <LayoutGrid size={20} /> : <Icon size={21} />}</SwapIcon>
              </IconButton>
            ))}
          </div>
          </div>
          <div ref={shelves}>
          {shown.length && view === 'rail' ? <Wardrobe items={shown} titles={!f.category} /> : shown.length && view === 'globe' ? <Globe items={shown} onOpen={(id) => go(`item-${id}`)} /> : shown.length ? (
            <ul className="mt-3 grid grid-cols-2 gap-x-2 gap-y-6 px-2 sm:grid-cols-3 md:grid-cols-4">
              <AnimatePresence initial={false} mode="popLayout">
                {inOrder.map((i) => <Tile key={i.id} item={i} moveKey={moveKey} lifted={drag?.id === i.id} onPointerDown={onPointerDown(i.id)} onOpen={(img) => { if (wasDrag()) return; leaveFrom(img, i.id); go(`item-${i.id}`); }} />)}
              </AnimatePresence>
            </ul>
          ) : (
            <section className="px-5 pt-14">
              <h2 className="mb-5 font-display text-2xl">{t('no_match')}</h2>
              <Button kind="quiet" onClick={() => set({ ...NO_FILTERS, sort: f.sort })}>{t('clear_filters')}</Button>
            </section>
          )}
          </div>
        </>
      )}
      {held && drag && (
        <motion.div className="pointer-events-none fixed left-0 top-0 z-40 rounded bg-tile p-4 shadow-2xl" style={{ width: drag.w, height: drag.h }}
          initial={{ x: drag.x, y: drag.y, scale: 1 }} animate={{ x: drag.x, y: drag.y, scale: 1.06, rotate: 2 }} transition={{ type: 'spring', stiffness: 700, damping: 40 }}>
          <Photo id={held.thumbId} alt="" className="block size-full" />
        </motion.div>
      )}
      {sheet && <FilterSheet items={items} count={shown.length} onClose={() => setSheet(false)} />}
    </main>
  );
}

/** Clothes hang, shoes stand under them, and everything else lies in the usual tiles. */
function Wardrobe({ items, titles }: { items: ClothingItem[]; titles: boolean }) {
  const of = (...c: ClothingItem['category'][]) => items.filter((i) => c.includes(i.category));
  const [hanging, shoes] = [of('top', 'bottom', 'dress', 'outerwear'), of('shoes')];
  const open = (id: string) => go(`item-${id}`);
  return (
    <div className="mt-4">
      {hanging.length > 0 && <Rail items={hanging} onOpen={open} />}
      {shoes.length > 0 && <ShoeShelf items={shoes} title={titles} onOpen={open} />}
      {(['bag', 'accessory'] as const).map((c) => {
        const list = of(c);
        return list.length > 0 && (
          <section key={c} aria-label={term(c)} className="pt-7">
            {titles && <h2 className="px-5 pb-4 font-display text-2xl">{term(c)}</h2>}
            <ul className="grid grid-cols-2 gap-x-2 gap-y-6 px-2 sm:grid-cols-3 md:grid-cols-4">
              {list.map((i) => <Tile key={i.id} item={i} moveKey="" lifted={false} onPointerDown={() => undefined} onOpen={(img) => { leaveFrom(img, i.id); open(i.id); }} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Tile({ item, moveKey, lifted, onPointerDown, onOpen, ref }: {
  item: ClothingItem; moveKey: string; lifted: boolean; ref?: React.Ref<HTMLLIElement>;
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void; onOpen: (img: HTMLImageElement | null) => void;
}) {
  return (
    <motion.li ref={ref} layout="position" layoutDependency={moveKey} transition={SPRING} exit={{ opacity: 0, scale: 0.8 }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
      <button type="button" onClick={(e) => onOpen(e.currentTarget.querySelector('img'))} className="tile block w-full text-start [contain-intrinsic-size:auto_280px] [content-visibility:auto]">
        <span data-tile={item.id} onPointerDown={onPointerDown} onPointerDownCapture={followLight} onPointerMove={followLight}
          className={`spotlight relative block aspect-[4/5] rounded bg-tile p-4 shadow-[0_1px_2px_rgb(22_24_29/0.08)] ${lifted ? 'opacity-30' : ''}`}>
          <Photo id={item.thumbId} alt="" className="block size-full" />
        </span>
        <span className="mt-2 block truncate px-2 font-semibold leading-tight">{item.brand ?? itemTitle(item)}</span>
        <span className="block truncate px-2 text-sm text-muted">{item.brand ? itemTitle(item) : item.colors[0] && term(item.colors[0].name)}</span>
      </button>
    </motion.li>
  );
}

const HangerIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9.5 6.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.4v.8l8.4 5.4c1.300 .9 .700 2.600-.8 2.600H4.400c-1.500 0-2.100-1.700-.8-2.600L12 11" />
  </svg>
);

/** Every stripe is one garment in its real colour. Tapping a group filters the closet. */
function ColorRail({ rail, chosen, onPick }: { rail: ReturnType<typeof colorRail>; chosen: ColorName[]; onPick: (c: ColorName) => void }) {
  return (
    <div className="scroller mt-5 h-20 items-start" role="group" aria-label={t('color')}>
      {rail.map(({ name, hexes }) => {
        const on = chosen.includes(name);
        return (
          <button key={name} type="button" aria-pressed={on} aria-label={`${term(name)}, ${hexes.length}`} onClick={() => onPick(name)}
            style={{ flexGrow: hexes.length }} className={`flex min-w-11 transition-[height] -outline-offset-2 ${on ? 'h-20' : chosen.length ? 'h-8' : 'h-14'}`}>
            {hexes.map((h, i) => <span key={i} className="h-full flex-1" style={{ background: h }} />)}
          </button>
        );
      })}
    </div>
  );
}

/** The shades of the chosen colours, only the ones the closet has. One alone would not narrow anything. */
function ShadeRow({ items, colors, chosen, onPick }: { items: ClothingItem[]; colors: ColorName[]; chosen: string[]; onPick: (id: string) => void }) {
  const rows = colors.map((c) => shadesIn(items, c)).filter((r) => r.length > 1);
  if (!rows.length) return null;
  return (
    <div role="group" aria-label={t('shade')} className="scroller mt-3 gap-2 px-5">
      {rows.flat().map((s) => (
        <Chip key={s.id} on={chosen.includes(s.id)} onClick={() => onPick(s.id)}>
          <span className="size-4 shrink-0 rounded-full border border-line" style={{ background: s.hex }} /><span className="whitespace-nowrap">{shadeName(s)}</span><span className="tabular-nums opacity-60">{s.n}</span>
        </Chip>
      ))}
    </div>
  );
}

function FilterSheet({ items, count, onClose }: { items: ClothingItem[]; count: number; onClose: () => void }) {
  const { f, set } = useFilters();
  const [every, setEvery] = useState(false);
  const owned = new Map<string, number>();
  for (const { brand } of items) if (brand) owned.set(brand, (owned.get(brand) ?? 0) + 1);
  const byName = [...owned.keys()].sort((a, b) => a.localeCompare(b));
  // Dozens of brands at once are slow to choose from: first the ones with most clothes, and any that is on.
  const top = new Set([...byName].sort((a, b) => owned.get(b)! - owned.get(a)!).slice(0, 8));
  const brands = every || byName.length <= 11 ? byName : byName.filter((b) => top.has(b) || f.brands.includes(b));
  return (
    <Sheet title={t('filters')} onClose={onClose}
      footer={<div className="flex gap-3"><Button kind="quiet" onClick={() => set({ ...NO_FILTERS, query: f.query })}>{t('clear')}</Button><Button className="flex-1" onClick={onClose}>{t('show', { n: count })}</Button></div>}>
      <div className="space-y-6 pt-3">
        <ChipGroup label={t('season')}>{SEASONS.map((s) => <Chip key={s} on={f.seasons.includes(s)} onClick={() => set({ seasons: toggle(f.seasons, s) })}>{term(s)}</Chip>)}</ChipGroup>
        <ChipGroup label={t('style')}>{STYLES.map((s) => <Chip key={s} on={f.styles.includes(s)} onClick={() => set({ styles: toggle(f.styles, s) })}>{term(s)}</Chip>)}</ChipGroup>
        {brands.length > 0 && <ChipGroup label={t('brand')}>{brands.map((b) => <Chip key={b} on={f.brands.includes(b)} onClick={() => set({ brands: toggle(f.brands, b) })}>{b}</Chip>)}{brands.length < byName.length && <button type="button" onClick={() => setEvery(true)} className="min-h-11 px-2 underline underline-offset-4">{t('all_brands', { n: byName.length })}</button>}</ChipGroup>}
        <ChipGroup label={t('sort')}>{(['mine', 'newest', 'brand', 'price'] as const).map((s) => <Chip key={s} on={f.sort === s} onClick={() => set({ sort: s })}>{t(`sort_${s}`)}</Chip>)}</ChipGroup>
      </div>
    </Sheet>
  );
}
