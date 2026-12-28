import { useLiveQuery } from 'dexie-react-hooks';
import { Pin, Plus, RefreshCw, Shuffle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db, uid } from '../db';
import { t, term, useLang, vibeName } from '../i18n';
import { scoreLook, seasonNow, shuffleSlots, suggestLooks } from '../lib/suggest';
import { vibeOf } from '../lib/vibe';
import { CATEGORIES, SEASONS, STYLES, type Category, type ClothingItem, type Season, type Style } from '../types';
import { SPRING } from '../ui/motion';
import { FlatLook } from '../ui/FlatLook';
import { labelOf, PickerSheet, useWearable } from '../ui/Picker';
import { Button, Chip, IconButton, PageHeader, Sheet } from '../ui/parts';
import { ForDay, SaveOutfit } from '../ui/SaveOutfit';
import { Board, LazyPhoto, NextButton } from './Board';

const opened = (id: string) => location.replace(`#outfit-${id}`);

/** Opened from a day in the calendar, the address also holds that day: `on-2026-12-22-free`. */
export function Create({ way }: { way: string }) {
  const [, day, rest] = /^on-(\d{4}-\d\d-\d\d)-(.+)$/.exec(way) ?? [];
  return <ForDay value={day}><Way way={rest ?? way} /></ForDay>;
}

function Way({ way }: { way: string }) {
  useLang();
  const items = useWearable();
  if (!items) return null;
  const mine = items.filter((i) => i.ownership === 'owned');
  if (!items.length) return <main><PageHeader title={t('create_title')} /><p className="px-5 pt-4 text-muted">{t('empty_title')}</p></main>;
  if (way === 'rows') return <Rows items={items} />;
  if (way === 'layout') return <Layout items={items} />;
  if (way === 'ideas') return <Ideas items={mine} />;
  // Started from one piece, as on the insights page.
  return <Board items={items} first={way.startsWith('with-') ? items.find((i) => i.id === way.slice(5)) : undefined} />;
}

export function EditOutfit({ id }: { id: string }) {
  useLang();
  const items = useWearable();
  const found = useLiveQuery(async () => ({ outfit: await db.outfits.get(id) }), [id]);
  // Read once. Saving changes the row, and the board must not start over while it closes.
  const first = useRef(found);
  first.current ??= found;
  if (!items || !first.current) return null;
  const { outfit } = first.current;
  if (!outfit || outfit.deletedAt) return <main><PageHeader title={t('outfit')} /></main>;
  return <Board items={items} existing={outfit} />;
}

interface Row { key: string; category: Category; chosen?: string; pinned?: boolean }

/** One row per category. Swipe to change a piece, pin the ones to keep, and shuffle the rest. */
function Rows({ items }: { items: ClothingItem[] }) {
  const [rows, setRows] = useState<Row[]>(() => (['outerwear', 'top', 'bottom', 'shoes'] as const).filter((c) => items.some((i) => i.category === c)).map((category) => ({ key: uid(), category })));
  const [which, setWhich] = useState<'owned' | 'all'>('owned');
  const [season, setSeason] = useState<Season | ''>('');
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [spins, setSpins] = useState(0);
  const listOf = (c: Category) => items.filter((i) => i.category === c && (which === 'all' || i.ownership === 'owned') && (!season || !i.seasons.length || i.seasons.includes(season)));
  const lists = rows.map((r) => listOf(r.category));
  const chosen = rows.map((r, n) => lists[n].find((i) => i.id === r.chosen) ?? lists[n][0]);
  const change = (key: string, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const shuffle = () => {
    const look = shuffleSlots(lists, rows.map((r, n) => (r.pinned ? chosen[n] : undefined)), season || seasonNow());
    setRows(rows.map((r, n) => ({ ...r, chosen: look[n]?.id ?? r.chosen })));
    setSpins(spins + 1);
  };
  const worn = [...new Map(chosen.filter((i) => i !== undefined).map((i) => [i.id, i])).values()];
  return (
    <main className="mx-auto max-w-xl pb-28">
      <PageHeader title={t('create_rows')}><NextButton disabled={!worn.length} onClick={() => setSaving(true)} /></PageHeader>
      <div className="flex items-center gap-2 px-5 py-2">
        <button type="button" aria-label={t('shuffle')} onClick={shuffle} className="grid size-12 shrink-0 place-items-center rounded-full bg-wine text-on-wine">
          <motion.span animate={{ rotate: spins * 180 }} transition={SPRING}><Shuffle size={22} /></motion.span>
        </button>
        <select aria-label={t('closet')} value={which} onChange={(e) => setWhich(e.target.value as typeof which)} className="field min-w-0 flex-1">
          <option value="owned">{t('all_clothes')}</option><option value="all">{t('with_wishlist')}</option>
        </select>
        <select aria-label={t('season')} value={season} onChange={(e) => setSeason(e.target.value as Season | '')} className="field min-w-0 flex-1">
          <option value="">{t('any_season')}</option>{SEASONS.map((s) => <option key={s} value={s}>{term(s)}</option>)}
        </select>
      </div>
      <AnimatePresence initial={false}>
        {rows.map((r, n) => (
          <motion.section key={r.key} aria-label={term(r.category)} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="relative overflow-hidden border-b border-line">
            <Carousel locked={!!r.pinned} items={lists[n]} value={chosen[n]?.id} onChange={(id) => change(r.key, { chosen: id })} label={term(r.category)} />
            <IconButton label={t('pin')} aria-pressed={!!r.pinned} onClick={() => change(r.key, { pinned: !r.pinned, chosen: chosen[n]?.id })} className={`absolute! left-1/2 top-1 ms-0 translate-x-14 ${r.pinned ? '' : 'text-muted'}`}><Pin size={21} className={`transition-[rotate,fill] duration-200 ${r.pinned ? 'fill-current' : 'rotate-30 fill-transparent'}`} /></IconButton>
            <IconButton label={t('remove_row', { x: term(r.category) })} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="absolute! end-2 top-1"><X size={19} /></IconButton>
          </motion.section>
        ))}
      </AnimatePresence>
      <div className="fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-10 flex justify-center"><Button className="rounded-full! shadow-lg" onClick={() => setAdding(true)}><Plus size={20} />{t('add_category')}</Button></div>
      {adding && (
        <Sheet title={t('add_category')} onClose={() => setAdding(false)}>
          <div className="flex flex-wrap gap-2 pt-3">
            {CATEGORIES.filter((c) => items.some((i) => i.category === c)).map((c) => (
              <Chip key={c} on={false} onClick={() => {
                // A second row of the same kind starts on another piece, for layering.
                const taken = new Set(chosen.map((i) => i?.id));
                setRows([...rows, { key: uid(), category: c, chosen: listOf(c).find((i) => !taken.has(i.id))?.id }]);
                setAdding(false);
              }}>{term(c)}</Chip>
            ))}
          </div>
        </Sheet>
      )}
      {saving && <SaveOutfit items={worn} source={spins ? 'shuffle' : 'canvas'} onClose={() => setSaving(false)} onSaved={opened} />}
    </main>
  );
}

/** Snaps to one piece at a time, with its neighbours smaller beside it. */
function Carousel({ items, value, onChange, label, locked }: { items: ClothingItem[]; value?: string; /** Pinned: it stays on this piece until released. */ locked: boolean; onChange: (id: string) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(value);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  const offset = (el: Element) => { const [a, b] = [el.getBoundingClientRect(), ref.current!.getBoundingClientRect()]; return a.left + a.width / 2 - b.left - b.width / 2; };
  const show = (id: string | undefined, behavior: ScrollBehavior) => {
    const el = id && ref.current?.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (el) ref.current!.scrollBy({ left: offset(el), behavior });
  };
  const ids = items.map((i) => i.id).join();
  useEffect(() => { show(value, 'instant'); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ids]);
  useEffect(() => {
    if (value === seen.current) return;
    seen.current = value;
    show(value, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  // Pinning in the middle of a swipe settles on the chosen piece.
  useEffect(() => {
    if (!locked) return;
    clearTimeout(quiet.current);
    seen.current = value;
    // Once more when any leftover momentum is gone.
    show(value, 'instant');
    const timer = setTimeout(() => show(value, 'instant'), 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, value]);
  const scrolled = () => {
    clearTimeout(quiet.current);
    if (locked) return;
    quiet.current = setTimeout(() => {
      const tiles = [...(ref.current?.querySelectorAll<HTMLElement>('[data-id]') ?? [])];
      if (!tiles.length) return;
      const near = tiles.reduce((a, b) => (Math.abs(offset(b)) < Math.abs(offset(a)) ? b : a)).dataset.id!;
      if (near !== seen.current) { seen.current = near; onChange(near); }
    }, 90);
  };
  useEffect(() => () => clearTimeout(quiet.current), []);
  if (!items.length) return <p className="grid h-40 place-items-center text-muted">{t('nothing_here')}</p>;
  return (
    <div ref={ref} onScroll={scrolled} role="listbox" aria-label={label} aria-disabled={locked} className={`scroller h-[max(136px,19dvh)] snap-x snap-mandatory items-center px-[32%] ${locked ? 'touch-pan-y overflow-x-hidden!' : ''}`}>
      {items.map((i) => (
        <button key={i.id} type="button" data-id={i.id} role="option" aria-selected={i.id === value} aria-label={labelOf(i)} disabled={locked && i.id !== value} onClick={() => { if (!locked) show(i.id, 'smooth'); }} className="h-full w-[36vw] max-w-52 shrink-0 snap-center">
          <span className={`block size-full py-3 transition-[scale,opacity] duration-300 ${i.id === value ? '' : `scale-55 ${locked ? 'opacity-15' : 'opacity-70'}`}`}><LazyPhoto id={i.thumbId} /></span>
        </button>
      ))}
    </div>
  );
}

const SLOTS: { key: string; of: Category[]; x: number; y: number; w: number; h: number }[] = [
  { key: 'top', of: ['top', 'dress'], x: 10, y: 10, w: 186, h: 226 },
  { key: 'bottom', of: ['bottom'], x: 10, y: 246, w: 186, h: 244 },
  { key: 'outerwear', of: ['outerwear', 'top'], x: 206, y: 10, w: 184, h: 178 },
  { key: 'accessory', of: ['accessory'], x: 206, y: 198, w: 87, h: 90 },
  { key: 'accessory2', of: ['accessory'], x: 303, y: 198, w: 87, h: 90 },
  { key: 'accessory3', of: ['accessory'], x: 206, y: 298, w: 87, h: 90 },
  { key: 'bag', of: ['bag', 'accessory'], x: 303, y: 298, w: 87, h: 90 },
  { key: 'shoes', of: ['shoes'], x: 206, y: 398, w: 184, h: 92 },
];

/** A ready arrangement with a place for each kind of piece. */
function Layout({ items }: { items: ClothingItem[] }) {
  const [filled, setFilled] = useState<Record<string, ClothingItem | undefined>>({});
  const [open, setOpen] = useState<string>();
  const [saving, setSaving] = useState(false);
  const worn = SLOTS.flatMap((s) => filled[s.key] ?? []);
  const slot = SLOTS.find((s) => s.key === open);
  const others = new Set(SLOTS.flatMap((s) => (s.key === open ? [] : filled[s.key]?.id ?? [])));
  const put = (key: string, item?: ClothingItem) => { setFilled({ ...filled, [key]: item }); setOpen(undefined); };
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--banner,0px))] max-w-xl flex-col">
      <PageHeader title={t('create_layout')}><NextButton disabled={!worn.length} onClick={() => setSaving(true)} /></PageHeader>
      <div className="grid min-h-0 flex-1 place-items-center bg-tile text-on-tile [container-type:size]">
        <div dir="ltr" className="relative aspect-[4/5] w-[min(96cqw,78cqh)]">
          {SLOTS.map((s) => {
            const item = filled[s.key];
            const name = term(s.of[0]);
            return (
              <button key={s.key} type="button" aria-label={item ? labelOf(item) : t('add_x', { x: name })} onClick={() => setOpen(s.key)}
                style={{ left: `${s.x / 4}%`, top: `${s.y / 5}%`, width: `${s.w / 4}%`, height: `${s.h / 5}%` }}
                className={`absolute rounded ${item ? '' : 'border border-dashed border-on-tile/40'}`}>
                {item ? <LazyPhoto key={item.id} id={item.thumbId} /> : <span className="flex size-full flex-col items-center justify-center gap-1 px-1 text-center text-sm leading-tight"><Plus size={20} />{s.w > 100 && name}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <p className="px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 text-center text-muted">{t('layout_hint')}</p>
      {slot && <PickerSheet title={term(slot.of[0])} items={items.filter((i) => slot.of.includes(i.category!) && !others.has(i.id))} chosen={filled[slot.key]?.id} onPick={(i) => put(slot.key, i)} onClose={() => setOpen(undefined)}
        footer={filled[slot.key] && <Button kind="danger" className="w-full" onClick={() => put(slot.key)}>{t('remove')}</Button>} />}
      {saving && <SaveOutfit items={worn} source="canvas" onClose={() => setSaving(false)} onSaved={opened} />}
    </main>
  );
}

/** Outfits put together by the app from clothes that suit each other and the season. */
function Ideas({ items }: { items: ClothingItem[] }) {
  const [season, setSeason] = useState<Season>(seasonNow);
  const [style, setStyle] = useState<Style>();
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<ClothingItem[]>();
  const known = useLiveQuery(async () => (await db.outfits.toArray()).filter((o) => !o.deletedAt).map((o) => o.itemIds));
  const ready = !!known;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const looks = useMemo(() => (known ? suggestLooks(items, { season, style, known }).sort((a, b) => scoreLook(b, season) - scoreLook(a, season)) : []), [ready, season, style, round]);
  return (
    <main className="mx-auto max-w-xl pb-28">
      <PageHeader title={t('create_ideas')} />
      <div className="scroller gap-2 px-5 py-2" role="group" aria-label={t('style')}>{[undefined, ...STYLES].map((s) => <Chip key={s ?? 'any'} on={style === s} onClick={() => setStyle(s)}>{s ? term(s) : t('all')}</Chip>)}</div>
      <div className="scroller gap-2 px-5 pb-4" role="group" aria-label={t('season')}>{SEASONS.map((s) => <Chip key={s} on={season === s} onClick={() => setSeason(s)}>{term(s)}</Chip>)}</div>
      {ready && !looks.length && <p className="px-5 pt-8 text-muted">{t('no_ideas')}</p>}
      <ul className="grid grid-cols-2 gap-x-2 gap-y-5 px-2">
        {looks.map((look, n) => (
          <motion.li key={look.map((i) => i.id).join()} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: n * 0.04 }}>
            <button type="button" onClick={() => setOpen(look)} className="block w-full text-start">
              <FlatLook items={look} className="aspect-[4/5] rounded bg-tile" />
              <span className="mt-2 block px-2">{vibeName(vibeOf(look))}</span>
            </button>
          </motion.li>
        ))}
      </ul>
      <div className="fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-10 flex justify-center"><Button className="rounded-full! shadow-lg" onClick={() => setRound(round + 1)}><RefreshCw size={19} />{t('more_ideas')}</Button></div>
      {open && <SaveOutfit items={open} source="suggested" onClose={() => setOpen(undefined)} onSaved={() => { setOpen(undefined); setRound(round + 1); }} />}
    </main>
  );
}
