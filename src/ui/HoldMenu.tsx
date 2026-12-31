import { Download, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../db';
import { t } from '../i18n';
import { saveFile } from '../lib/save';
import { outfitPicture } from '../look/picture';
import { go } from '../nav';
import type { ClothingItem, Outfit } from '../types';
import { LookPhoto } from './Figure';
import { FlatLook } from './FlatLook';
import { SPRING } from './motion';
import { toast } from './parts';

const HOLD = 380;
const REACH = 98;
const STEP = 50;

export interface Held { id: string; x: number; y: number; box: DOMRect; /** The finger is still down. */ down: boolean }

/** Press and hold on a tile. Afterwards it says that the tap which follows is not a tap. */
export function useHold(onHold: (held: Held) => void) {
  const held = useRef(false);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const fire = (el: HTMLElement, id: string, x: number, y: number, down: boolean) => {
    held.current = true;
    navigator.vibrate?.(12);
    onHold({ id, x, y, down, box: (el.querySelector('span') ?? el).getBoundingClientRect() });
  };
  return {
    wasHeld: () => held.current,
    bind: (id: string) => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        stop.current?.();
        held.current = false;
        if (e.button !== 0) return;
        const el = e.currentTarget;
        const from = { x: e.clientX, y: e.clientY };
        const timer = setTimeout(() => fire(el, id, from.x, from.y, true), HOLD);
        const move = (ev: PointerEvent) => { if (!held.current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 8) end(); };
        // Once held, the finger chooses and the page stays put.
        const keepPage = (ev: TouchEvent) => { if (held.current && ev.cancelable) ev.preventDefault(); };
        const end = () => {
          clearTimeout(timer);
          removeEventListener('pointermove', move);
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          removeEventListener('touchmove', keepPage);
          stop.current = undefined;
        };
        addEventListener('pointermove', move);
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        addEventListener('touchmove', keepPage, { passive: false });
        stop.current = end;
      },
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        if (held.current) return;
        stop.current?.();
        const box = e.currentTarget.getBoundingClientRect();
        // From the keyboard there is no point, so the middle of the tile stands in.
        fire(e.currentTarget, id, e.clientX || box.left + box.width / 2, e.clientY || box.top + box.height / 2, false);
      },
    }),
  };
}

/** Where the buttons stand: on an arc around the finger, open towards the middle of the screen. */
export function arc(x: number, y: number, count: number, screen: { w: number; h: number }) {
  const side = (0.5 - x / screen.w) * 130;
  const below = y < 210;
  const middle = below ? 90 - side : -90 + side;
  return Array.from({ length: count }, (_, n) => {
    const a = ((middle + (n - (count - 1) / 2) * STEP) * Math.PI) / 180;
    const keep = (v: number, max: number) => Math.max(38, Math.min(max - 38, v));
    return { x: keep(x + Math.cos(a) * REACH, screen.w), y: keep(y + Math.sin(a) * REACH, screen.h) };
  });
}

/** The held outfit lifts off the page, and what can be done with it opens around the finger. Slide to a button and let go, or let go and tap one. */
export function HoldMenu({ held, outfit, items, figure, onClose }: { held: Held; outfit: Outfit; items: ClothingItem[]; figure: boolean; onClose: () => void }) {
  const [over, setOver] = useState<number>();
  const [saving, setSaving] = useState<'wait' | 'again'>();
  const picture = useRef<Promise<File>>(undefined);
  const first = useRef<HTMLButtonElement>(null);
  const armed = useRef(false);
  const make = () => (picture.current ??= outfitPicture(items, outfit.layout, figure).then((b) => new File([b], 'kolav-outfit.jpg', { type: 'image/jpeg' })));

  const save = async () => {
    setSaving('wait');
    try {
      // When the phone does not take the slide for a tap, the menu stays, and a tap does it.
      if ((await saveFile(await make())) === 'blocked') return setSaving('again');
    } catch (e) {
      console.warn(e);
      toast(t('image_failed'));
    }
    onClose();
  };
  const remove = () => {
    onClose();
    void db.outfits.update(outfit.id, { deletedAt: Date.now(), updatedAt: Date.now() });
    toast(t('outfit_deleted'), () => void db.outfits.update(outfit.id, { deletedAt: undefined, updatedAt: Date.now() }));
  };
  const actions = [
    { label: saving === 'again' ? t('tap_to_save') : t('save_image'), icon: <Download size={24} />, run: () => void save(), on: 'bg-ink text-on-ink' },
    { label: t('edit'), icon: <Pencil size={22} />, run: () => { onClose(); go(`edit-${outfit.id}`); }, on: 'bg-ink text-on-ink' },
    { label: t('delete_it'), icon: <Trash2 size={22} />, run: remove, on: 'bg-alert text-on-ink' },
  ];
  const spots = arc(held.x, held.y, actions.length, { w: innerWidth, h: innerHeight });
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    // The picture is ready by the time it is asked for, but does not hold up the opening.
    const soon = setTimeout(() => void make().catch(() => undefined), 350);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    if (!held.down) first.current?.focus({ preventScroll: true });
    const at = (e: PointerEvent) => { const n = spots.findIndex((s) => Math.hypot(e.clientX - s.x, e.clientY - s.y) < 42); return n < 0 ? undefined : n; };
    const move = (e: PointerEvent) => setOver(at(e));
    const up = (e: PointerEvent) => {
      drop();
      const n = at(e);
      setOver(undefined);
      if (n !== undefined) latest.current[n].run();
      else if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 40) onClose();
    };
    const drop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', drop); };
    if (held.down) { addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', drop); }
    return () => { clearTimeout(soon); removeEventListener('keydown', key); drop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { box } = held;
  const tilt = box.left + box.width / 2 < innerWidth / 2 ? -3 : 3;
  const shown = saving ? 0 : over;
  return createPortal(
    <div role="dialog" aria-modal aria-label={t('outfit_options')} dir="ltr" className="fixed inset-0 z-50 touch-none select-none"
      onPointerDown={() => { armed.current = true; }} onClick={() => { if (armed.current) onClose(); }} onContextMenu={(e) => e.preventDefault()}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="absolute inset-0 bg-black/80" />
      <motion.div initial={{ scale: 0.95, rotate: 0 }} animate={{ scale: 1.06, rotate: tilt }} transition={SPRING}
        style={{ left: box.left, top: box.top, width: box.width, height: box.height }} className="absolute overflow-hidden rounded-xl bg-tile p-2 shadow-2xl">
        {figure ? <LookPhoto outfitId={outfit.id} items={items} className="size-full" /> : <FlatLook small items={items} layout={outfit.layout} className="size-full" />}
      </motion.div>
      <motion.span aria-hidden initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 0.35 }} transition={SPRING} style={{ left: held.x - 26, top: held.y - 26 }} className="absolute size-13 rounded-full border-4 border-white mix-blend-difference" />
      {actions.map((a, n) => (
        <motion.button key={n} ref={n ? undefined : first} type="button" aria-label={a.label} onClick={(e) => { e.stopPropagation(); if (saving !== 'wait') a.run(); }}
          initial={{ x: held.x - spots[n].x, y: held.y - spots[n].y, scale: 0 }} animate={{ x: 0, y: 0, scale: shown === n ? 1.18 : 1 }} transition={{ ...SPRING, delay: shown === undefined && !saving ? n * 0.03 : 0 }}
          style={{ left: spots[n].x - 29, top: spots[n].y - 29 }} className={`absolute grid size-14.5 place-items-center rounded-full shadow-lg transition-colors ${shown === n ? a.on : 'bg-card text-ink'}`}>
          <span className={saving === 'wait' && n === 0 ? 'animate-pulse' : ''}>{a.icon}</span>
        </motion.button>
      ))}
      {shown !== undefined && (
        <span aria-hidden style={{ left: Math.max(70, Math.min(innerWidth - 70, spots[shown].x)), top: spots[shown].y - 72 }} className="absolute -translate-x-1/2 rounded-full bg-white px-3 py-1 text-sm font-semibold whitespace-nowrap text-black">{actions[shown].label}</span>
      )}
    </div>, document.body);
}
