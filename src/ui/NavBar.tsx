import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react';
import { CalendarDays, ChartNoAxesColumn, Layers, Shirt } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t, useLang } from '../i18n';
import { go, TABS, type Tab } from '../nav';

const ICONS = { closet: Shirt, studio: Layers, calendar: CalendarDays, insights: ChartNoAxesColumn };
const TOP = 16;
const HEIGHT = 58;
const FLOW = { type: 'spring', stiffness: 260, damping: 22, mass: 0.9 } as const;

/** The bar's outline, with a liquid dip where the bead rests. */
function outline(width: number, x: number, dip: number) {
  const [w, d] = [44, 30 * dip];
  return `M0 ${TOP} H${x - w} C${x - w * 0.52} ${TOP} ${x - w * 0.62} ${TOP + d} ${x} ${TOP + d} S${x + w * 0.52} ${TOP} ${x + w} ${TOP} H${width} V400 H0 Z`;
}

/** Bottom navigation. The bead flows to the tapped tab, and can be dragged along the bar. */
export function NavBar({ active }: { active?: Tab }) {
  const lang = useLang();
  const bar = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const [spots, setSpots] = useState<{ width: number; at: Record<Tab, number> }>();
  const x = useMotionValue(0);
  const shown = useMotionValue(0);
  const settled = useRef(false);
  const [over, setOver] = useState<Tab>();
  const lit = over ?? active;

  useLayoutEffect(() => {
    const measure = () => {
      const el = bar.current!;
      const left = el.getBoundingClientRect().left;
      const at = Object.fromEntries(TABS.map((name) => {
        const b = el.querySelector(`[data-tab=${name}]`)!.getBoundingClientRect();
        return [name, b.left - left + b.width / 2];
      })) as Record<Tab, number>;
      setSpots({ width: el.clientWidth, at });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(bar.current!);
    return () => watch.disconnect();
    // Hebrew puts the tabs in the opposite order.
  }, [lang]);

  useEffect(() => {
    if (!spots) return;
    const draw = () => {
      // Moving fast flattens the dip, like a drop skimming the surface.
      const calm = 1 - Math.min(0.55, Math.abs(x.getVelocity()) / 2600);
      path.current?.setAttribute('d', outline(spots.width, x.get(), shown.get() * calm));
    };
    draw();
    const off = [x.on('change', draw), shown.on('change', draw)];
    return () => off.forEach((f) => f());
  }, [spots, x, shown]);

  useEffect(() => {
    if (!spots || over) return;
    if (active) {
      if (settled.current) void animate(x, spots.at[active], FLOW); else x.jump(spots.at[active]);
      settled.current = true;
    }
    void animate(shown, active ? 1 : 0, FLOW);
  }, [active, spots, over, x, shown]);

  const nearest = (px: number) => TABS.reduce((a, b) => (Math.abs(spots!.at[b] - px) < Math.abs(spots!.at[a] - px) ? b : a));
  const drag = (e: React.PointerEvent<HTMLElement>) => {
    if (!spots || !active) return;
    const el = e.currentTarget;
    const start = { px: e.clientX, x: x.get() };
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      x.set(Math.max(24, Math.min(spots.width - 24, start.x + ev.clientX - start.px)));
      setOver(nearest(x.get()));
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      setOver(undefined);
      const to = nearest(x.get());
      if (to !== active) go(to);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };

  const Lit = lit && ICONS[lit];
  const y = useTransform(shown, [0, 1], [40, 0]);
  const beadX = useTransform(x, (v) => v - 22);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20">
      <div ref={bar} className="relative mx-auto max-w-xl pb-[env(safe-area-inset-bottom)]" style={{ paddingTop: TOP }}>
        <svg aria-hidden className="absolute inset-0 size-full overflow-hidden text-card drop-shadow-[0_-2px_8px_rgb(22_24_29/0.1)]"><path ref={path} fill="currentColor" /></svg>
        {/* iPhones can leave a gap under the bar while the page settles. This keeps it closed. */}
        <span aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-28 bg-card" />
        <motion.div aria-hidden style={{ x: beadX, y, opacity: shown }} onPointerDown={drag}
          className="absolute left-0 top-0 z-10 grid size-11 cursor-grab touch-none place-items-center rounded-full bg-ink text-on-ink shadow-md active:cursor-grabbing">
          <AnimatePresence mode="popLayout" initial={false}>
            {Lit && (
              <motion.span key={lit} initial={{ scale: 0.3, y: 14, opacity: 0, filter: 'blur(5px)' }} animate={{ scale: 1, y: 0, opacity: 1, filter: 'blur(0px)' }} exit={{ scale: 0.3, y: 14, opacity: 0, filter: 'blur(5px)' }} transition={FLOW}>
                <Lit size={21} />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
        <div className="relative flex px-1" style={{ height: HEIGHT }}>
          {TABS.map((name, i) => {
            const Icon = ICONS[name];
            const on = lit === name;
            return [
              i === 2 && <span key="gap" className="w-17 shrink-0" />,
              <button key={name} data-tab={name} type="button" aria-current={active === name ? 'page' : undefined}
                onClick={() => (active === name ? tapAgain(name) : go(name))}
                className={`flex flex-1 flex-col items-center justify-end gap-0.5 pb-1.5 text-[13px] ${on ? 'font-semibold' : 'text-muted'}`}>
                <Icon size={22} strokeWidth={1.75} className={`transition-opacity duration-150 ${on ? 'opacity-0' : ''}`} />{t(name)}
              </button>,
            ];
          })}
        </div>
      </div>
    </nav>
  );
}

/** Tapping the tab you are on jumps between the day's look and the clothes under it. */
function tapAgain(name: Tab) {
  const shelf = name === 'closet' ? document.getElementById('shelf') : null;
  const to = shelf && scrollY < shelf.offsetTop - 40 ? shelf.offsetTop - 8 : 0;
  scrollTo({ top: to, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
