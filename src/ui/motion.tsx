import { animate, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useRef } from 'react';

/** Springs carry on from wherever they are, so every animation can be interrupted. */
export const SPRING = { type: 'spring', stiffness: 420, damping: 36 } as const;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
