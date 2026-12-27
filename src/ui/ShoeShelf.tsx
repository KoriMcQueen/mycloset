import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { db, unpackImage } from '../db';
import { itemTitle, t, term } from '../i18n';
import { trimmed } from '../look/hang';
import type { ClothingItem } from '../types';
import { useHint } from './useHint';

/** Shoes on a shelf under the rail. One stands in front, and a swipe brings the next. */
export function ShoeShelf({ items, title, onOpen }: { items: ClothingItem[]; title: boolean; onOpen: (id: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(0);
  const hint = useHint('shelf');
  const ids = items.map((i) => i.id).join();

  useEffect(() => {
    const el = row.current!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const place = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const middle = box.left + box.width / 2;
      let [near, best] = [0, Infinity];
      // The slots keep still for the scroll to snap to. Only the shoe inside moves.
      [...el.children].forEach((slot, n) => {
        const b = slot.getBoundingClientRect();
        const d = (b.left + b.width / 2 - middle) / b.width;
        const far = Math.min(1, Math.abs(d));
        if (Math.abs(d) < best) { best = Math.abs(d); near = n; }
        if (Math.abs(d) > 2.5) return;
        const shoe = slot.firstElementChild as HTMLElement;
        shoe.style.transform = still ? `scale(${1 - far * 0.45})` : `translateX(${-d * 34}%) perspective(900px) rotateY(${Math.max(-1, Math.min(1, d)) * -34}deg) scale(${1 - far * 0.45})`;
        shoe.style.opacity = String(1 - far * 0.35);
      });
      setFront(near);
      if (near) hint.did('moved');
    };
    const wake = () => { frame ||= requestAnimationFrame(place); };
    el.scrollLeft = 0;
    wake();
    el.addEventListener('scroll', wake, { passive: true });
    const size = new ResizeObserver(wake);
    size.observe(el);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', wake); size.disconnect(); };
  }, [ids]);

  const item = items[Math.min(front, items.length - 1)];
  return (
    <section aria-label={term('shoes')} className="relative overflow-hidden bg-tile pb-6 pt-6 text-on-tile">
      {title && <h2 className="px-5 font-display text-2xl">{term('shoes')}</h2>}
      <div className="relative">
        {/* The board the shoes stand on: its top, then its front edge. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-10 bg-linear-to-b from-[#a97c58] to-[#c69a74]" />
        <div aria-hidden className="absolute inset-x-0 top-full h-3 bg-linear-to-b from-[#8a5f40] to-[#6b4630] shadow-[0_10px_14px_rgb(0_0_0/0.22)]" />
        <div ref={row} className="scroller relative snap-x snap-mandatory px-[17%]">
          {items.map((i, n) => (
            <button key={i.id} type="button" aria-label={[i.brand, itemTitle(i)].filter(Boolean).join(' ')}
              onClick={(e) => { if (n === front) { hint.did('opened'); onOpen(i.id); } else e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }}
              className="flex h-44 w-full shrink-0 snap-center snap-always items-end justify-center pb-4 -outline-offset-4">
              <Shoe item={i} on={Math.abs(n - front) < 4} />
            </button>
          ))}
        </div>
      </div>
      <div className="px-5 pt-7 text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
            <p className="font-semibold">{item.brand ?? itemTitle(item)}</p>
            <p className="text-sm opacity-70">{[item.brand && itemTitle(item), item.colors[0] && term(item.colors[0].name)].filter(Boolean).join(', ')}</p>
          </motion.div>
        </AnimatePresence>
        {hint.show && <p className="pt-3 text-sm opacity-70">{t('shelf_hint')}</p>}
      </div>
    </section>
  );
}

/** Cut to its outline, so every pair touches the board, and drawn at about the same size. */
function Shoe({ item, on }: { item: ClothingItem; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState<number>();
  const id = item.imageId ?? item.thumbId;
  useEffect(() => {
    if (!on || !id) return;
    let gone = false;
    void (async () => {
      const row = await db.images.get(id);
      if (!row) return;
      const photo = await createImageBitmap(unpackImage(row));
      const cut = trimmed(photo, 900);
      photo.close();
      const canvas = ref.current;
      if (gone || !canvas) return;
      canvas.width = cut.width;
      canvas.height = cut.height;
      canvas.getContext('2d')!.drawImage(cut, 0, 0);
      setShape(cut.width / cut.height);
    })().catch(console.warn);
    return () => { gone = true; };
  }, [on, id]);
  // A tall photo would tower over a flat one, so the width follows the shape.
  const width = Math.min(82, 58 * Math.sqrt(shape ?? 1.7));
  return (
    <span className="relative block origin-bottom will-change-transform" style={{ width: `${width}%` }}>
      <span aria-hidden className="absolute inset-x-[4%] -bottom-1.5 h-4 rounded-[50%] bg-black/45 blur-[6px]" />
      <canvas ref={ref} className={`relative block max-h-38 w-full object-contain object-bottom transition-opacity duration-300 ${shape ? '' : 'opacity-0'}`} />
    </span>
  );
}
