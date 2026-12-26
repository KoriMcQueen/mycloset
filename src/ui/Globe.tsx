import { useEffect, useRef } from 'react';
import { db, unpackImage } from '../db';
import { itemTitle, t } from '../i18n';
import type { ClothingItem } from '../types';

const CELL = 150;
const COLS = 12;

/** The whole closet as a ball to spin. Good for running into things you forgot you own. */
export function Globe({ items, onOpen }: { items: ClothingItem[]; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const open = useRef(onOpen);
  open.current = onOpen;
  const wears = items.map((i) => `${i.id}${i.thumbId}`).join();

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(devicePixelRatio, 2);
    let gone = false;
    let frame = 0;
    let onScreen = true;
    // All photos in one picture, so each frame only copies small squares.
    const atlas = document.createElement('canvas');
    atlas.width = COLS * CELL;
    atlas.height = Math.ceil(items.length / COLS) * CELL;
    const sheet = atlas.getContext('2d')!;
    const ready = new Set<number>();
    const golden = Math.PI * (3 - Math.sqrt(5));
    const points = items.map((_, n) => {
      const y = items.length === 1 ? 0 : 1 - (2 * (n + 0.5)) / items.length;
      const r = Math.sqrt(1 - y * y);
      return { x: Math.cos(golden * n) * r, y, z: Math.sin(golden * n) * r };
    });
    let [yaw, pitch] = [0.4, -0.25];
    let [vx, vy] = [still ? 0 : 0.09, 0];
    let held = false;
    let placed: { n: number; x: number; y: number; z: number; size: number }[] = [];

    const draw = () => {
      frame = 0;
      if (!held) {
        yaw += vx;
        pitch += vy;
        vx += ((still ? 0 : 0.0028) - vx) * 0.045;
        vy *= 0.94;
        pitch += (Math.max(-0.7, Math.min(0.7, pitch)) - pitch) * 0.08;
      }
      const [w, h] = [canvas.width, canvas.height];
      const R = Math.min(w, h) * 0.41;
      const size = R * Math.min(0.75, 3.1 / Math.sqrt(items.length));
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      placed = points.map((p, n) => {
        const x = p.x * cy + p.z * sy;
        const z = p.z * cy - p.x * sy;
        const y = p.y * cp - z * sp;
        const depth = p.y * sp + z * cp;
        const near = 1 / (1.75 - depth * 0.75);
        return { n, x: w / 2 + x * R * (0.72 + near * 0.28), y: h / 2 - y * R * (0.72 + near * 0.28), z: depth, size: size * (0.35 + near * 0.85) };
      }).sort((a, b) => a.z - b.z);
      ctx.clearRect(0, 0, w, h);
      for (const p of placed) {
        if (!ready.has(p.n)) continue;
        ctx.globalAlpha = 0.16 + 0.84 * Math.max(0, Math.min(1, (p.z + 0.55) / 1.1));
        ctx.drawImage(atlas, (p.n % COLS) * CELL, Math.floor(p.n / COLS) * CELL, CELL, CELL, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      if (!still || held || Math.abs(vx) + Math.abs(vy) > 0.0004) wake();
    };
    const wake = () => { if (!gone && onScreen) frame ||= requestAnimationFrame(draw); };

    void (async () => {
      for (const [n, item] of items.entries()) {
        if (gone) return;
        const row = item.thumbId ? await db.images.get(item.thumbId) : undefined;
        if (!row) continue;
        const photo = await createImageBitmap(unpackImage(row));
        const s = Math.min(CELL / photo.width, CELL / photo.height) * 0.94;
        const [w, h] = [photo.width * s, photo.height * s];
        sheet.drawImage(photo, (n % COLS) * CELL + (CELL - w) / 2, Math.floor(n / COLS) * CELL + (CELL - h) / 2, w, h);
        photo.close();
        ready.add(n);
        if (still) wake();
      }
    })().catch(console.warn);

    const fit = () => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      wake();
    };
    const size = new ResizeObserver(fit);
    size.observe(canvas);
    const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); });
    seen.observe(canvas);

    const down = (e: PointerEvent) => {
      held = true;
      let [last, travel] = [{ x: e.clientX, y: e.clientY }, 0];
      vx = vy = 0;
      canvas.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const [dx, dy] = [ev.clientX - last.x, ev.clientY - last.y];
        last = { x: ev.clientX, y: ev.clientY };
        travel += Math.abs(dx) + Math.abs(dy);
        [vx, vy] = [dx * 0.0065, dy * 0.0065];
        yaw += vx;
        pitch += vy;
        wake();
      };
      const up = (ev: PointerEvent) => {
        held = false;
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointercancel', up);
        wake();
        if (travel > 8 || ev.type === 'pointercancel') return;
        const box = canvas.getBoundingClientRect();
        const [px, py] = [(ev.clientX - box.left) * dpr, (ev.clientY - box.top) * dpr];
        const hit = [...placed].reverse().find((p) => p.z > 0 && Math.hypot(p.x - px, p.y - py) < p.size * 0.5);
        if (hit) open.current(items[hit.n].id);
      };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
    };
    canvas.addEventListener('pointerdown', down);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      canvas.removeEventListener('pointerdown', down);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wears]);

  return (
    <>
      <canvas ref={ref} aria-hidden className="mt-2 block h-[62dvh] w-full cursor-grab touch-none active:cursor-grabbing" />
      {/* The same items for screen readers and keyboards. */}
      <ul className="sr-only">{items.map((i) => <li key={i.id}><button type="button" onClick={() => onOpen(i.id)}>{[i.brand, itemTitle(i)].filter(Boolean).join(' ')}</button></li>)}</ul>
      <p className="pb-4 text-center text-sm text-muted">{t('spin')}</p>
    </>
  );
}
