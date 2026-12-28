import { BringToFront, X, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db, unpackImage } from '../db';
import { t } from '../i18n';
import { align, clothIn, linesOf, straighten, WHOLE, type Cloth, type Guides } from '../look/align';
import { goBack } from '../nav';
import { rubber } from '../ui/motion';
import type { Category, ClothingItem, Outfit, Placed } from '../types';
import { BOARD, boxOf, placeAll } from '../ui/FlatLook';
import { CategoryTabs, labelOf } from '../ui/Picker';
import { IconButton, PageHeader, Photo } from '../ui/parts';
import { SaveOutfit } from '../ui/SaveOutfit';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** How close a finger has to bring a piece to a line for it to stop there, in pixels of the screen. */
const REACH = 6;

/** Free placement: drag to move, pinch or pull the corner to size and turn. */
export function Board({ items: all, existing }: { items: ClothingItem[]; existing?: Outfit }) {
  const start = () => {
    const mine = existing?.itemIds.flatMap((id) => all.find((i) => i.id === id) ?? []) ?? [];
    const kept = existing?.layout?.filter((p) => mine.some((i) => i.id === p.itemId)) ?? [];
    return kept.length === mine.length ? kept : placeAll(mine);
  };
  const [placed, setPlaced] = useState<Placed[]>(start);
  const [held, setHeld] = useState<string>();
  const [category, setCategory] = useState<Category>();
  const [saving, setSaving] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [guides, setGuides] = useState<Guides>({});
  const cloths = useRef(new Map<string, Cloth>());
  const wearing = placed.map((p) => p.itemId).join();
  // Clothes line up by their own edges, so the empty margins of their photos are measured first.
  useEffect(() => {
    let gone = false;
    void (async () => {
      for (const id of wearing.split(',')) {
        const item = all.find((i) => i.id === id);
        const photo = item?.imageId ?? item?.thumbId;
        if (!item || !photo || cloths.current.has(id)) continue;
        const row = await db.images.get(photo);
        if (gone || !row) continue;
        const bitmap = await createImageBitmap(unpackImage(row));
        cloths.current.set(id, clothIn(bitmap, boxOf(item)));
        bitmap.close();
      }
    })().catch(console.warn);
    return () => { gone = true; };
  }, [wearing, all]);
  const find = (id: string) => all.find((i) => i.id === id)!;
  const change = (id: string, patch: (p: Placed) => Partial<Placed>) =>
    setPlaced((list) => list.map((p) => {
      if (p.itemId !== id) return p;
      const next = { ...p, ...patch(p) };
      return { ...next, x: clamp(next.x, 0, BOARD.w), y: clamp(next.y, 0, BOARD.h), scale: clamp(next.scale, 0.3, 2.4) };
    }));
  const remove = (id: string) => { setPlaced((list) => list.filter((p) => p.itemId !== id)); setHeld(undefined); };
  const toFront = (id: string) => setPlaced((list) => { const top = Math.max(0, ...list.map((p) => p.z)); return list.map((p) => (p.itemId === id && p.z < top ? { ...p, z: top + 1 } : p)); });
  const toggle = (item: ClothingItem) => {
    if (placed.some((p) => p.itemId === item.id)) return remove(item.id);
    // A new piece goes where the automatic arrangement would put it, and nothing already placed moves.
    const spot = placeAll([...placed.map((p) => find(p.itemId)), item]).find((p) => p.itemId === item.id)!;
    setPlaced([...placed, { ...spot, z: Math.max(0, ...placed.map((p) => p.z)) + 1 }]);
    setHeld(item.id);
  };

  const limit = (p: Placed): Placed => ({ ...p, x: clamp(p.x, 0, BOARD.w), y: clamp(p.y, 0, BOARD.h), scale: clamp(p.scale, 0.3, 2.4) });
  // Past the edge of the board a piece follows less and less, and comes back when it is let go.
  const soft = (v: number, max: number) => (v < 0 ? rubber(v, 45) : v > max ? max + rubber(v - max, 45) : v);
  const loose = (p: Placed): Placed => ({ ...limit(p), x: soft(p.x, BOARD.w), y: soft(p.y, BOARD.h) });
  const [moving, setMoving] = useState(false);
  const lines = (p: Placed) => {
    const all = linesOf(p, boxOf(find(p.itemId)), cloths.current.get(p.itemId) ?? WHOLE);
    // Small things offer only their middle. With every edge of each one there would be a stop everywhere.
    return (all.right ?? 0) - (all.left ?? 0) < 90 ? { middle: all.middle } : all;
  };
  const shown = useRef('');
  const show = (g: Guides) => {
    const now = `${g.x ?? ''}/${g.y ?? ''}/${g.turn ?? ''}`;
    if (now === shown.current) return;
    shown.current = now;
    if (now !== '//') navigator.vibrate?.(8);
    setGuides(g);
  };
  /** Puts a piece where the fingers have it, or on the line it is close to. */
  const put = (free: Placed, how: { turning: boolean; moving: boolean }) => {
    const { deg, straight } = how.turning ? straighten(free.rotation) : { deg: free.rotation, straight: false };
    const next = loose({ ...free, rotation: deg });
    const { dx, dy, guides: g } = how.moving
      ? align(lines(next), placedNow.current.filter((p) => p.itemId !== free.itemId).map(lines), BOARD, REACH * unit())
      : { dx: 0, dy: 0, guides: {} };
    show({ ...g, turn: straight || undefined });
    change(free.itemId, () => ({ x: next.x + dx, y: next.y + dy, scale: next.scale, rotation: next.rotation }));
  };
  const placedNow = useRef(placed);
  placedNow.current = placed;

  const unit = () => BOARD.w / board.current!.clientWidth;
  /** Follows one or two fingers. What moves is decided when the first one lands. */
  const press = (id: string) => (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    setHeld(id);
    follow(e, id);
  };
  const follow = (e: React.PointerEvent<HTMLElement>, id: string) => {
    const el = board.current!;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
    if (fingers.current.size > 1) return;
    // Where the fingers alone would have it. What is seen may be held on a line nearby.
    let free = placedNow.current.find((o) => o.itemId === id);
    if (!free) return;
    let turning = false;
    const move = (ev: PointerEvent) => {
      const before = [...fingers.current.values()].slice(0, 2);
      if (!fingers.current.has(ev.pointerId)) return;
      fingers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const now = [...fingers.current.values()].slice(0, 2);
      const mid = (l: typeof now) => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });
      const [a, b] = [mid(before), mid(now)];
      const line = (l: typeof now) => (l.length < 2 ? undefined : { d: Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y), r: (Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) * 180) / Math.PI });
      const [p, q] = [line(before), line(now)];
      const k = unit();
      if (!free) return;
      free = { ...free, x: free.x + (b.x - a.x) * k, y: free.y + (b.y - a.y) * k, ...(p && q && p.d ? { scale: clamp((free.scale * q.d) / p.d, 0.3, 2.4), rotation: free.rotation + q.r - p.r } : {}) };
      turning ||= !!(p && q);
      setMoving(true);
      put(free, { turning, moving: true });
    };
    const end = (ev: PointerEvent) => {
      fingers.current.delete(ev.pointerId);
      if (fingers.current.size) return;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      show({});
      setMoving(false);
      change(id, limit);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  const pull = (o: Placed) => (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const box = board.current!.getBoundingClientRect();
    const middle = { x: box.left + o.x / unit(), y: box.top + o.y / unit() };
    const polar = (x: number, y: number) => ({ d: Math.hypot(x - middle.x, y - middle.y), r: (Math.atan2(y - middle.y, x - middle.x) * 180) / Math.PI });
    const from = polar(e.clientX, e.clientY);
    const move = (ev: PointerEvent) => { const to = polar(ev.clientX, ev.clientY); put({ ...o, scale: (o.scale * to.d) / from.d, rotation: o.rotation + to.r - from.r }, { turning: true, moving: false }); };
    const end = () => { show({}); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  };
  const key = (id: string) => (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (step) { e.preventDefault(); change(id, (o) => ({ x: o.x + step[0], y: o.y + step[1] })); }
    if (e.key === 'Delete' || e.key === 'Backspace') remove(id);
  };

  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--banner,0px))] max-w-xl flex-col">
      <PageHeader title={t(existing ? 'edit_outfit' : 'create_free')}>
        {held && <IconButton label={t('to_front')} onClick={() => toFront(held)}><BringToFront size={21} /></IconButton>}
        <NextButton disabled={!placed.length} onClick={() => { setHeld(undefined); setSaving(true); }} />
      </PageHeader>
      <div className="grid min-h-0 flex-1 touch-none place-items-center overflow-hidden bg-tile text-on-tile [container-type:size]" onPointerDown={(e) => (held && fingers.current.size ? follow(e, held) : setHeld(undefined))}>
        <div ref={board} dir="ltr" className="relative aspect-[4/5] w-[min(96cqw,77cqh)]">
          {!placed.length && <p className="absolute inset-0 grid place-items-center px-10 text-center" dir="auto">{t('board_empty')}</p>}
          {[...placed].sort((a, b) => a.z - b.z).map((p) => {
            const item = find(p.itemId);
            const [w, h] = boxOf(item).map((n) => n * p.scale);
            const on = held === p.itemId;
            return (
              <div key={p.itemId} className={`absolute ${moving ? (on ? 'z-10' : 'opacity-45') : ''} ${moving && on ? '' : 'transition-[left,top,opacity] duration-200 ease-out'}`} style={{ left: `${((p.x - w / 2) / BOARD.w) * 100}%`, top: `${((p.y - h / 2) / BOARD.h) * 100}%`, width: `${(w / BOARD.w) * 100}%`, height: `${(h / BOARD.h) * 100}%`, rotate: `${p.rotation}deg` }}>
                <button type="button" aria-label={labelOf(item)} aria-pressed={on} onPointerDown={press(p.itemId)} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHeld(p.itemId)} onKeyDown={key(p.itemId)}
                  className={`block size-full cursor-grab touch-none active:scale-100! active:cursor-grabbing ${on ? 'outline-1 outline-dashed outline-on-tile' : ''}`}>
                  <Photo id={item.imageId ?? item.thumbId} alt="" className="block size-full" />
                </button>
                {on && (
                  <>
                    <button type="button" aria-label={t('remove')} onPointerDown={(e) => e.stopPropagation()} onClick={() => remove(p.itemId)} className="absolute -left-5.5 -top-5.5 grid size-11 place-items-center"><X size={24} className="rounded-full bg-ink p-1 text-on-ink" /></button>
                    <span onPointerDown={pull(p)} className="absolute -bottom-5.5 -right-5.5 grid size-11 cursor-nwse-resize touch-none place-items-center"><RotateCw size={24} className="rounded-full bg-ink p-1 text-on-ink" /></span>
                  </>
                )}
              </div>
            );
          })}
          <Lines guides={guides} held={guides.turn ? placed.find((p) => p.itemId === held) : undefined} />
        </div>
      </div>
      <section className="border-t border-line bg-ground pb-[max(8px,env(safe-area-inset-bottom))]">
        <div className="px-5"><CategoryTabs items={all} value={category} onPick={setCategory} /></div>
        <ul className="scroller gap-2 px-5 py-2">
          {all.filter((i) => !category || i.category === category).map((i) => {
            const on = placed.some((p) => p.itemId === i.id);
            return (
              <li key={i.id} className="shrink-0">
                <button type="button" aria-label={labelOf(i)} aria-pressed={on} onClick={() => toggle(i)} className={`block h-22 w-18 rounded bg-tile p-1.5 ${on ? 'outline-2 -outline-offset-2 outline-ink' : ''}`}><LazyPhoto id={i.thumbId} /></button>
              </li>
            );
          })}
        </ul>
      </section>
      {saving && <SaveOutfit items={placed.map((p) => find(p.itemId))} layout={placed} source="canvas" existing={existing} onClose={() => setSaving(false)}
        onSaved={(id) => (existing ? goBack() : location.replace(`#outfit-${id}`))} />}
    </main>
  );
}

/** The lines a piece is held on. They run past the board to the edge of the table. */
function Lines({ guides, held }: { guides: Guides; held?: Placed }) {
  const [x, y] = [`${((guides.x ?? 0) / BOARD.w) * 100}%`, `${((guides.y ?? 0) / BOARD.h) * 100}%`];
  return (
    <div aria-hidden data-guides className="pointer-events-none absolute inset-0 z-10">
      {guides.x !== undefined && <span className="absolute -inset-y-full w-[1.5px] -translate-x-1/2 bg-[#d81b60]" style={{ left: x }} />}
      {guides.y !== undefined && <span className="absolute -inset-x-full h-[1.5px] -translate-y-1/2 bg-[#d81b60]" style={{ top: y }} />}
      {/* Set straight: a level and a plumb line through the piece itself. */}
      {held && (
        <>
          <span className="absolute -inset-x-full border-t border-dashed border-[#d81b60]" style={{ top: `${(held.y / BOARD.h) * 100}%` }} />
          <span className="absolute -inset-y-full border-l border-dashed border-[#d81b60]" style={{ left: `${(held.x / BOARD.w) * 100}%` }} />
        </>
      )}
    </div>
  );
}

export function NextButton(props: React.ComponentProps<'button'>) {
  return <button type="button" {...props} className="min-h-11 shrink-0 rounded-full bg-ink px-5 font-semibold text-on-ink disabled:bg-line disabled:text-muted">{t('next_step')}</button>;
}

/** Loads its photo only once it is near the screen. */
export function LazyPhoto({ id }: { id?: string }) {
  const [seen, setSeen] = useState(false);
  const watch = (el: HTMLSpanElement | null) => {
    if (!el || seen) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { rootMargin: '200px' });
    o.observe(el);
    return () => o.disconnect();
  };
  return <span ref={watch} className="block size-full">{seen && <Photo id={id} alt="" className="block size-full" />}</span>;
}
