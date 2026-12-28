import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Springs carry on from wherever they are, so every animation can be interrupted. */
export const SPRING = { type: 'spring', stiffness: 420, damping: 36 } as const;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A pull past the end moves less and less, and shows that there is nothing further. */
export const rubber = (past: number, room = 90) => Math.sign(past) * room * (1 - 1 / (Math.abs(past) * 0.55 / room + 1));

/** One beat with a ring that spreads: the tap was taken. */
export function pulse(el: Element | null | undefined) {
  if (!el || calm()) return;
  el.animate([{ scale: 1 }, { scale: 1.09, offset: 0.35 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
  const { left, top, width, height } = el.getBoundingClientRect();
  const ring = document.createElement('span');
  ring.ariaHidden = 'true';
  ring.style.cssText = `position:fixed;pointer-events:none;z-index:50;left:${left}px;top:${top}px;width:${width}px;height:${height}px;border-radius:${getComputedStyle(el).borderRadius};border:2px solid var(--color-ink)`;
  // A dialog covers everything outside it, so the ring goes inside.
  (el.closest('dialog') ?? document.body).append(ring);
  const grow = 18;
  ring.animate([{ opacity: 0.55, transform: 'none' }, { opacity: 0, transform: `scale(${1 + grow / width}, ${1 + grow / height})` }], { duration: 420, easing: 'ease-out' }).finished.finally(() => ring.remove());
}

/** Icons that take turns in one place melt into each other. */
export function SwapIcon({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="grid place-items-center *:col-start-1 *:row-start-1">
      <AnimatePresence initial={false}>
        <motion.span key={id} initial={{ opacity: 0, scale: 0.5, filter: 'blur(6px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.5, filter: 'blur(6px)' }} transition={{ duration: 0.2, ease: 'easeOut' }}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Uncovers an element from the point that was tapped. */
export function revealFrom(el: HTMLElement | null, at: { x: number; y: number }) {
  if (!el || calm()) return;
  const box = el.getBoundingClientRect();
  const [x, y] = [at.x - box.left, at.y - box.top];
  const far = Math.hypot(Math.max(x, box.width - x), innerHeight);
  el.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }], { duration: 420, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
}

/** The same for the whole screen, over a picture of how it looked before. */
export function revealPage(change: () => void, at: { x: number; y: number }) {
  if (!document.startViewTransition || calm()) return change();
  const far = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
  void document.startViewTransition(change).ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0px at ${at.x}px ${at.y}px)`, `circle(${far}px at ${at.x}px ${at.y}px)`] }, { duration: 460, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => undefined);
}

/** Text whose digits roll to their new value. */
export function RollingText({ text, className = '' }: { text: string; className?: string }) {
  const digits = text.match(/\d/g)?.length ?? 0;
  let seen = 0;
  return (
    <p className={className} aria-label={text}>
      <span aria-hidden>
        {text.split(/(\d+)/).map((part, i) =>
          /^\d+$/.test(part) ? (
            <span key={i} dir="ltr" className="inline-flex h-[1.5em] overflow-hidden align-bottom tabular-nums leading-[1.5]">
              {/* Keyed from the right, so units stay units when a digit is added. */}
              {[...part].map((d) => <Digit key={digits - seen++} value={+d} />)}
            </span>
          ) : <span key={i}>{part}</span>)}
      </span>
    </p>
  );
}

function Digit({ value }: { value: number }) {
  return (
    <motion.span className="flex h-max shrink-0 flex-col self-start" initial={false} animate={{ y: `${-value * 10}%` }} transition={SPRING}>
      {Array.from({ length: 10 }, (_, n) => <span key={n} className="h-[1.5em]">{n}</span>)}
    </motion.span>
  );
}

/** Leans towards a nearby mouse, or a finger that slides while pressing. */
export function Magnetic({ children, reach = 56, className }: { children: React.ReactNode; reach?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const [tx, ty] = [useMotionValue(0), useMotionValue(0)];
  const x = useSpring(tx, { stiffness: 260, damping: 18 });
  const y = useSpring(ty, { stiffness: 260, damping: 18 });
  useEffect(() => {
    if (still) return;
    const rest = () => { tx.set(0); ty.set(0); };
    const move = (e: PointerEvent) => {
      const box = ref.current!.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2 - x.get());
      const dy = e.clientY - (box.top + box.height / 2 - y.get());
      if (Math.hypot(dx, dy) > reach) return rest();
      tx.set(dx * 0.3);
      ty.set(dy * 0.3);
    };
    const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse') rest(); };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', rest);
    document.documentElement.addEventListener('pointerleave', rest);
    return () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', rest);
      document.documentElement.removeEventListener('pointerleave', rest);
    };
  }, [still, reach, tx, ty, x, y]);
  return <motion.div ref={ref} style={{ x, y }} className={className}>{children}</motion.div>;
}

/** Moves a soft light to the pointer. Pair with the `spotlight` class. */
export const followLight = (e: React.PointerEvent<HTMLElement>) => {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`);
};

interface Spot { id: string; x: number; y: number; w: number }
let spot: Spot | undefined;

/** Where the picture itself sits inside its box, ignoring the empty space around it. */
function pictureSpot(img: HTMLImageElement, id: string): Spot | undefined {
  const box = img.getBoundingClientRect();
  if (!box.width || !img.naturalWidth) return undefined;
  const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
  return { id, x: box.left + box.width / 2, y: box.top + box.height / 2, w: img.naturalWidth * scale };
}

/** Remembers a photo's place, so the same photo on the next screen can grow out of it. */
export const leaveFrom = (img: HTMLImageElement | null | undefined, id: string) => { spot = img ? pictureSpot(img, id) : undefined; };
export const hasSpot = (id: string) => spot?.id === id;

export function arriveAt(img: HTMLImageElement, id: string) {
  const from = spot;
  if (from?.id !== id) return;
  spot = undefined;
  const to = pictureSpot(img, id);
  if (!to || calm()) return;
  // Off-screen tiles clip their content; lift that while the photo travels.
  const tile = img.closest<HTMLElement>('.tile');
  if (tile) tile.style.contentVisibility = 'visible';
  img.style.position = 'relative';
  img.style.zIndex = '30';
  void animate(img, { x: [from.x - to.x, 0], y: [from.y - to.y, 0], scale: [from.w / to.w, 1] }, SPRING).then(() => {
    if (tile) tile.style.contentVisibility = '';
    img.style.zIndex = '';
    img.style.position = '';
    img.style.transform = '';
  });
}

/** The same for a whole outfit: its board grows from the tile to the page, and back. */
export const leaveBox = (el: Element | null | undefined, id: string) => {
  const box = el?.getBoundingClientRect();
  spot = box?.width ? { id, x: box.left + box.width / 2, y: box.top + box.height / 2, w: box.width } : undefined;
};
export function arriveBox(el: HTMLElement | null | undefined, id: string) {
  const from = spot;
  if (from?.id !== id) return;
  spot = undefined;
  const box = el?.getBoundingClientRect();
  if (!el || !box?.width || calm()) return;
  el.style.zIndex = '30';
  void animate(el, { x: [from.x - box.left - box.width / 2, 0], y: [from.y - box.top - box.height / 2, 0], scale: [from.w / box.width, 1] }, SPRING).then(() => { el.style.zIndex = ''; el.style.transform = ''; });
}
