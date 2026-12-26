import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { lookPhoto, loadPieces } from '../look/figure';
import { Stage } from '../look/stage';
import type { ClothingItem } from '../types';
import { BigWord } from './Title';

/** The angle a look rests at. */
const REST = -0.16;
const LIMIT = 0.6;
const HOME = { type: 'spring', stiffness: 90, damping: 14 } as const;

/** The dressed figure. Dragging turns it, and it swings back when let go. */
export function Figure({ outfitId, items, word, className = '' }: { outfitId: string; items: ClothingItem[]; word?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const turn = useMotionValue(REST);
  const still = useReducedMotion();
  // The word sits further back than the figure, so it slides the other way.
  const behind = useTransform(turn, (v) => (REST - v) * 28);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [round, setRound] = useState(0);
  const wears = items.map((i) => `${i.id}${i.imageId}${i.subcategory}`).join();

  useEffect(() => {
    let gone = false;
    let stage: Stage | undefined;
    let unlisten: (() => void) | undefined;
    // A fresh canvas each time: a canvas that lost its 3D context cannot get it back.
    const canvas = document.createElement('canvas');
    canvas.className = 'size-full';
    const lost = (e: Event) => { e.preventDefault(); if (!gone) setRound((r) => r + 1); };
    void (async () => {
      const el = box.current!;
      const dpr = Math.min(devicePixelRatio, 2.5);
      canvas.width = Math.round(el.clientWidth * dpr);
      canvas.height = Math.round(el.clientHeight * dpr);
      const pieces = await loadPieces(items, Math.min(1.5, canvas.height / 960));
      if (gone) return;
      stage = new Stage(canvas);
      canvas.addEventListener('webglcontextlost', lost);
      stage.wear(pieces);
      el.replaceChildren(canvas);
      let frame = 0;
      const draw = () => { frame ||= requestAnimationFrame(() => { frame = 0; if (!gone) stage?.draw(turn.get()); }); };
      unlisten = turn.on('change', draw);
      stage.draw(turn.get());
      setState('ready');
      if (!still) { void animate(turn, [REST, -0.42, REST], { duration: 1.5, ease: 'easeInOut' }); }
    })().catch((e) => { console.warn(e); if (!gone) setState('failed'); });
    return () => {
      gone = true;
      unlisten?.();
      canvas.removeEventListener('webglcontextlost', lost);
      stage?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wears, round]);

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const from = { x: e.clientX, turn: turn.get() };
    turn.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget;
    const move = (ev: PointerEvent) => {
      const to = from.turn + (ev.clientX - from.x) / 220;
      turn.set(Math.max(-LIMIT, Math.min(LIMIT, to)));
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      void animate(turn, REST, HOME);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };

  return (
    <div className={`relative ${className}`}>
      {word && <motion.div style={{ x: behind }} className="absolute inset-x-1 top-1"><BigWord text={word} /></motion.div>}
      {state === 'loading' && <LookPhoto outfitId={outfitId} items={items} className="pointer-events-none absolute inset-0" />}
      {/* Vertical swipes still scroll the page. */}
      <div ref={box} onPointerDown={drag} role="img" aria-label={t('outfit')} className="relative size-full cursor-grab touch-pan-y active:cursor-grabbing" />
      {state === 'failed' && <p className="absolute inset-0 grid place-items-center p-6 text-center text-on-tile">{t('no_3d')}</p>}
    </div>
  );
}

/** A still of the look, made when it first scrolls into view. */
export function LookPhoto({ outfitId, items, className = '' }: { outfitId: string; items: ClothingItem[]; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string>();
  const wears = items.map((i) => `${i.imageId}${i.subcategory}`).join();
  useEffect(() => {
    let gone = false;
    let made: string | undefined;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      void lookPhoto(outfitId, items).then((b) => { if (!gone) setUrl((made = URL.createObjectURL(b))); }).catch(console.warn);
    }, { rootMargin: '300px' });
    seen.observe(ref.current!);
    return () => { gone = true; seen.disconnect(); if (made) URL.revokeObjectURL(made); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outfitId, wears]);
  return <span ref={ref} className={`block ${className}`}>{url && <img src={url} alt="" draggable={false} className="size-full object-contain" />}</span>;
}
