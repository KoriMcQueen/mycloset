import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react';
import { useRef, useState } from 'react';
import { t } from '../i18n';
import type { ClothingItem, Outfit } from '../types';
import { LookPhoto } from './Figure';
import { FlatLook } from './FlatLook';
import { useFigureMode } from './LookMode';

export interface Look { outfit: Outfit; items: ClothingItem[]; title: string }

const SPACING = 0.6;
const LAND = { type: 'spring', stiffness: 170, damping: 24 } as const;
let lastSeen = 0;

/** Looks walk past one by one. Only the few in view are on the page. */
export function Runway({ looks, onOpen }: { looks: Look[]; onOpen: (id: string) => void }) {
  const start = Math.min(lastSeen, looks.length - 1);
  const pos = useMotionValue(start);
  const [at, setAt] = useState(start);
  const stage = useRef<HTMLDivElement>(null);
  const clamp = (n: number) => Math.max(0, Math.min(looks.length - 1, n));
  const settle = (n: number) => {
    lastSeen = clamp(n);
    void animate(pos, lastSeen, LAND);
  };
  useMotionValueEvent(pos, 'change', (v) => setAt(clamp(Math.round(v))));

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const card = el.clientHeight * 0.625 * SPACING;
    const from = { x: e.clientX, pos: pos.get() };
    let [last, speed, moved] = [{ x: e.clientX, at: e.timeStamp }, 0, false];
    pos.stop();
    const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - from.x) > 6 && !moved) { moved = true; el.setPointerCapture(ev.pointerId); }
      speed = 0.6 * speed + (0.4 * (ev.clientX - last.x)) / Math.max(1, ev.timeStamp - last.at);
      last = { x: ev.clientX, at: ev.timeStamp };
      const to = from.pos - ((ev.clientX - from.x) / card) * rtl;
      const edge = clamp(to);
      pos.set(edge + (to - edge) * 0.3);
    };
    const end = (ev: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      if (moved) return settle(Math.round(pos.get() - ((speed * 190) / card) * rtl));
      if (ev.type === 'pointercancel') return settle(Math.round(pos.get()));
      const tapped = (document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-look]'))?.dataset.look;
      if (tapped === undefined) return;
      if (+tapped === Math.round(pos.get())) { lastSeen = +tapped; onOpen(looks[+tapped].outfit.id); } else settle(+tapped);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); settle(at + step * (document.documentElement.dir === 'rtl' ? -1 : 1)); }
    if (e.key === 'Enter') onOpen(looks[at].outfit.id);
  };

  return (
    <section className="mt-6">
      <div ref={stage} tabIndex={0} role="listbox" aria-label={t('studio')} aria-activedescendant={`look-${at}`} onPointerDown={drag} onKeyDown={key}
        className="relative h-[62dvh] cursor-grab touch-pan-y overflow-hidden bg-tile [perspective:1100px] active:cursor-grabbing">
        {looks.map((look, i) => Math.abs(i - at) <= 4 && <Card key={look.outfit.id} look={look} i={i} pos={pos} current={i === at} />)}
      </div>
      <div className="flex items-baseline justify-between gap-4 px-5 pt-4">
        <h2 className="min-w-0 truncate font-display text-2xl">{looks[at].title}</h2>
        <p className="shrink-0 text-muted tabular-nums" dir="ltr">{at + 1} / {looks.length}</p>
      </div>
    </section>
  );
}

function Card({ look, i, pos, current }: { look: Look; i: number; pos: MotionValue<number>; current: boolean }) {
  const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
  const { on: figure } = useFigureMode();
  const off = useTransform(pos, (p) => (i - p) * rtl);
  const x = useTransform(off, (d) => `${-50 + Math.sign(d) * Math.min(1, Math.abs(d)) * SPACING * 100 + Math.sign(d) * Math.max(0, Math.abs(d) - 1) * 34}%`);
  const z = useTransform(off, (d) => -Math.min(3, Math.abs(d)) * 190);
  const rotateY = useTransform(off, (d) => -Math.max(-1, Math.min(1, d)) * 38);
  const opacity = useTransform(off, (d) => Math.max(0, 1 - Math.max(0, Math.abs(d) - 0.4) * 0.3));
  const order = useTransform(off, (d) => 100 - Math.round(Math.abs(d) * 10));
  return (
    <motion.div id={`look-${i}`} data-look={i} role="option" aria-selected={current} aria-label={look.title}
      style={{ x, z, rotateY, opacity, zIndex: order }} className={`absolute left-1/2 ${figure ? 'top-[3%] aspect-[5/8] h-[94%]' : 'top-[8%] aspect-[5/7] h-[84%] rounded-md bg-card p-2 shadow-md'}`}>
      {figure ? <LookPhoto outfitId={look.outfit.id} items={look.items} className="pointer-events-none size-full" /> : <FlatLook items={look.items} layout={look.outfit.layout} className="pointer-events-none size-full" />}
    </motion.div>
  );
}
