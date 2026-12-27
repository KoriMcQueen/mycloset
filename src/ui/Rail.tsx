import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { db, unpackImage } from '../db';
import { itemTitle, t, term } from '../i18n';
import { hang, trimmed, type Hung } from '../look/hang';
import type { ClothingItem } from '../types';
import { Button, IconButton } from './parts';
import { useHint } from './useHint';

/** Prepared garments, newest use last. They are costly to make, so they outlive the view. */
const hung = new Map<string, Hung>();
const KEEP = 44;
const keyOf = (i: ClothingItem) => `${i.id}/${i.thumbId}`;
const WEEKS = 14 * 86_400_000;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

async function photoOf(id?: string) {
  const row = id ? await db.images.get(id) : undefined;
  return row && createImageBitmap(unpackImage(row));
}
/** A blurred dark copy: small, so it comes out soft when drawn large. */
const shadows = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function shadowOf(of: HTMLCanvasElement) {
  let s = shadows.get(of);
  if (!s) {
    s = document.createElement('canvas');
    const k = 26 / Math.max(of.width, of.height);
    s.width = Math.ceil(of.width * k) + 6;
    s.height = Math.ceil(of.height * k) + 6;
    const ctx = s.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(of, 3, 3, s.width - 6, s.height - 6);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#14110d';
    ctx.fillRect(0, 0, s.width, s.height);
    shadows.set(of, s);
  }
  return s;
}

/** The closet as a clothes rail. Garments hang side-on, and the one in the middle turns to face you. */
export function Rail({ items, onOpen }: { items: ClothingItem[]; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(() => Math.min(2, Math.floor((items.length - 1) / 2)));
  const [close, setClose] = useState(false);
  const hint = useHint('rail');
  const zoom = useRef(false);
  const wakeUp = useRef(() => {});
  const place = useRef<string>(undefined);
  const wears = items.map(keyOf).join();
  const show = (on: boolean) => { if (on) hint.did('opened'); zoom.current = on; setClose(on); wakeUp.current(); };

  useEffect(() => { box.current!.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, []);
  useEffect(() => {
    if (!close) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') show(false); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [close]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(devicePixelRatio, 2.5);
    const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
    const last = items.length - 1;
    const recent = items.map((i) => Date.now() - i.createdAt < WEEKS);
    // Right after an import everything is new, and then nothing is.
    const fresh = recent.filter(Boolean).length <= items.length / 3 ? recent : [];
    // A changed filter keeps the same garment in the middle when it is still there.
    const kept = items.findIndex((i) => i.id === place.current);
    let at = kept >= 0 ? kept : Math.min(2, Math.floor(last / 2));
    let speed = 0;
    let goal: number | undefined;
    let facing = Math.round(at);
    let held = false;
    let near = 0;
    let gone = false;
    let onScreen = true;
    let frame = 0;
    let before = 0;
    let sharp: { key: string; canvas: HTMLCanvasElement } | undefined;
    let boxes: { n: number; l: number; r: number }[] = [];
    const turn = new Float32Array(items.length);
    const spin = new Float32Array(items.length);
    const sway = new Float32Array(items.length);
    const born = new Map<string, number>();
    zoom.current = false;
    setClose(false);
    setFront(facing);
    place.current = items[facing]?.id;
    turn[facing] = 1;

    const face = (n: number) => { if (n === facing) return; facing = n; place.current = items[n].id; setFront(n); hint.did('moved'); };
    /** Space for one garment on the rail, by how far it has turned. */
    const room = (n: number) => {
      const h = hung.get(keyOf(items[n]));
      return mix((h?.sideW ?? 70) + 15, (h?.w ?? 170) + 34, smooth(0.1, 0.9, turn[n]));
    };

    const step = (dt: number) => {
      if (!held) {
        if (goal !== undefined) {
          speed += ((goal - at) * 120 - speed * 21) * dt;
          at += speed * dt;
          if (Math.abs(goal - at) < 0.002 && Math.abs(speed) < 0.02) { at = goal; speed = 0; goal = undefined; }
        } else if (speed) {
          at += speed * dt;
          speed *= Math.exp(-dt * 3.2);
          if (Math.abs(speed) < 2.4 || at < 0 || at > last) goal = Math.max(0, Math.min(last, Math.round(at + speed * 0.18)));
        }
      }
      at = Math.max(-0.45, Math.min(last + 0.45, at));
      const slow = Math.abs(speed) < 7;
      if (slow) face(Math.max(0, Math.min(last, goal ?? Math.round(at))));
      near += ((zoom.current ? 1 : 0) - near) * (1 - Math.exp(-dt * (still ? 60 : 9)));
      if (Math.abs((zoom.current ? 1 : 0) - near) < 0.002) near = zoom.current ? 1 : 0;
      let moving = held || speed !== 0 || goal !== undefined || (near > 0 && near < 1);
      for (let n = 0; n <= last; n++) {
        const to = n === facing && slow ? 1 : 0;
        if (still) turn[n] = to;
        else if (turn[n] !== to || spin[n]) {
          spin[n] += ((to - turn[n]) * 90 - spin[n] * 15) * dt;
          turn[n] += spin[n] * dt;
          if (Math.abs(to - turn[n]) < 0.002 && Math.abs(spin[n]) < 0.02) { turn[n] = to; spin[n] = 0; }
          moving = true;
        }
        // Hooks slide first and the cloth follows.
        const lean = still ? 0 : Math.max(-0.09, Math.min(0.09, speed * 0.011 * dir));
        if (Math.abs(lean - sway[n]) > 0.0004) { sway[n] += (lean - sway[n]) * (1 - Math.exp(-dt * (6 + (n % 4)))); moving = true; } else sway[n] = lean;
      }
      return moving;
    };

    const metal = (x: number, y: number, w: number, h: number) => {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      for (const [o, c] of [[0, '#8d8f93'], [0.25, '#f4f5f6'], [0.5, '#a5a7ab'], [1, '#4c4e52']] as const) g.addColorStop(o, c);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    };
    /** Draws a picture in upright strips, its far side a little smaller, as something that is turning. */
    const turned = (img: HTMLCanvasElement, x: number, y: number, w: number, h: number, tilt: number) => {
      if (Math.abs(tilt) < 0.01) { ctx.drawImage(img, x, y, w, h); return; }
      const strips = Math.max(8, Math.min(26, Math.round(w / 6)));
      for (let s = 0; s < strips; s++) {
        const k = 1 + tilt * ((s + 0.5) / strips - 0.5);
        ctx.drawImage(img, (s / strips) * img.width, 0, img.width / strips, img.height, x + (s / strips) * w, y, w / strips + 0.6, h * k);
      }
    };
    const hanger = (h: Hung, open: number, across: number) => {
      // The hook over the rail is seen from its thin side when the garment faces forward.
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#6d6f74';
      ctx.lineWidth = 2.4;
      const r = 6.5;
      const flat = mix(1, 0.3, open);
      ctx.beginPath();
      ctx.moveTo(0, h.by === 'clips' ? 0 : 9);
      ctx.lineTo(0, -15);
      ctx.bezierCurveTo(0, -20, r * flat, -20, r * flat, -28);
      ctx.bezierCurveTo(r * flat, -38, -r * flat, -38, -r * flat, -29);
      ctx.stroke();
      ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      const wide = (h.by === 'clips' ? h.w * 0.4 : 36) * mix(0.1, 1, across);
      if (h.by === 'clips') {
        ctx.fillStyle = '#77797e';
        ctx.fillRect(-wide, -2, wide * 2, 3);
        ctx.fillStyle = '#3c3d41';
        for (const side of [-1, 1]) ctx.fillRect(side * wide - 3.5, -4, 7, 13);
        return;
      }
      // Tops hide it inside, and side-on only the hook is seen.
      if (h.opening || h.covered || !across) return;
      wooden(0, wide);
    };
    const wooden = (y: number, wide: number) => {
      const wood = ctx.createLinearGradient(0, y - 4, 0, y + 14);
      wood.addColorStop(0, '#a06c49');
      wood.addColorStop(0.3, '#7c4e32');
      wood.addColorStop(1, '#4a2a1a');
      ctx.strokeStyle = wood;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-wide, y + wide * 0.42);
      ctx.quadraticCurveTo(-wide * 0.3, y, 0, y);
      ctx.quadraticCurveTo(wide * 0.3, y, wide, y + wide * 0.42);
      ctx.stroke();
    };
    /** The part of the hanger inside a top: before the back of the collar, behind its front edge. */
    const inside = (h: Hung, x: number, y: number, w: number, tall: number) => {
      if (!h.opening) return;
      const edge = h.opening.map(([px, py]) => [x + px * w, y + py * tall]);
      const peak = y + (h.peak ?? 0) * tall;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(edge[0][0], -60);
      for (const [px, py] of edge) ctx.lineTo(px, py);
      ctx.lineTo(edge[edge.length - 1][0], -60);
      ctx.clip();
      const squeeze = w / h.w;
      // It darkens the cloth behind it.
      ctx.save();
      ctx.globalAlpha *= 0.22;
      ctx.translate(1.5, 4);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-60 * squeeze, peak + 25);
      ctx.quadraticCurveTo(-18 * squeeze, peak, 0, peak);
      ctx.quadraticCurveTo(18 * squeeze, peak, 60 * squeeze, peak + 25);
      ctx.stroke();
      ctx.restore();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#6d6f74';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, peak);
      ctx.stroke();
      ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      wooden(peak, 60 * squeeze);
      // The front edge throws a little shade on it.
      ctx.beginPath();
      ctx.rect(edge[0][0], peak - 4, w, 60);
      ctx.clip();
      ctx.globalAlpha *= 0.16;
      ctx.strokeStyle = '#000';
      ctx.lineJoin = 'round';
      for (const wide of [7, 4, 2]) {
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (const [px, py] of edge) ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.restore();
    };
    const tag = (x: number, y: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.1);
      ctx.strokeStyle = 'rgb(0 0 0 / 0.45)';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 2); ctx.stroke();
      ctx.font = '600 9px Figtree, Heebo, system-ui, sans-serif';
      const word = t('tag_new');
      const w = ctx.measureText(word).width + 11;
      ctx.fillStyle = '#17181b';
      ctx.fillRect(-w / 2, 0, w, 15);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, 0, 8);
      ctx.restore();
    };

    /** Garment `n` with its hook at the origin, `open` from 0 (side-on) to 1 (facing you). */
    const garment = (n: number, open: number, now: number) => {
      const key = keyOf(items[n]);
      const h = hung.get(key);
      if (!h) return;
      const first = born.get(key) ?? now;
      born.set(key, first);
      ctx.globalAlpha *= still ? 1 : smooth(0, 260, now - first + 16);
      const top = h.by === 'clips' ? 1 : 3;
      const angle = (open * Math.PI) / 2;
      let [img, w, neck, tilt, dark] = [h.front, h.w, h.neck, 0, 0];
      if (open < 0.42) {
        img = h.side; w = h.sideW * Math.max(0.24, Math.cos(angle * 1.9)); neck = h.sideNeck; tilt = -0.09 * Math.sin(angle * 2); dark = 0.3 * Math.sin(angle * 1.6);
      } else {
        w = h.w * mix(0.12, 1, Math.max(0, Math.sin(((open - 0.42) / 0.58) * (Math.PI / 2)))); tilt = 0.11 * Math.cos(angle); dark = 0.3 * Math.cos(angle);
      }
      // The hanger turns with the cloth, so it never sticks out past it.
      const across = img === h.front ? w / h.w : 0;
      hanger(h, open, across);
      const tall = (img.height / h.front.height) * h.h;
      const x = -w * neck;
      const cast = shadowOf(img);
      ctx.save();
      ctx.globalAlpha *= 0.3;
      const [px, py] = [(w * 3) / (cast.width - 6), (tall * 3) / (cast.height - 6)];
      ctx.drawImage(cast, x - px + 9, top - py + 9, w + px * 2, tall + py * 2);
      ctx.restore();
      const best = near > 0.02 && n === facing && sharp?.key === key ? sharp.canvas : undefined;
      turned(img === h.front && best ? best : img, x, top, w, tall, tilt);
      if (dark > 0.02) {
        // Turning away from the light.
        ctx.save();
        ctx.globalAlpha *= dark;
        turned(blackOf(img), x, top, w, tall, tilt);
        ctx.restore();
      }
      if (img === h.front) inside(h, x, top, w, tall);
      if (h.by === 'clips') {
        ctx.fillStyle = '#3c3d41';
        const wide = h.w * 0.4 * mix(0.1, 1, across);
        for (const side of [-1, 1]) ctx.fillRect(side * wide - 3.5, -4, 7, 12);
      }
      if (fresh[n]) tag(mix(9, 24, open), top + 14);
    };

    const draw = (now: number) => {
      frame = 0;
      const dt = Math.min(0.034, before ? (now - before) / 1000 : 0.016);
      step(dt / 2);
      const moving = step(dt / 2);
      const [W, H] = [canvas.width / dpr, canvas.height / dpr];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingQuality = 'high';
      const size = Math.min((H - 150) / 300, W / 440, 1.35);
      const rail = 46 + Math.max(0, (H - 150 - 300 * size) * 0.4);

      // Where each hook sits, with the garment that is at the middle of the scroll in the middle of the screen.
      const base = Math.max(0, Math.min(last, Math.floor(at)));
      const xs = new Map([[base, 0]]);
      const reach = W / 2 / size + 220;
      for (let n = base + 1, x = 0; n <= last && x < reach * 2; n++) xs.set(n, (x += (room(n - 1) + room(n)) / 2));
      for (let n = base - 1, x = 0; n >= 0 && x > -reach * 2; n--) xs.set(n, (x -= (room(n + 1) + room(n)) / 2));
      const part = at - base;
      const middle = part * (part > 0 ? (xs.get(base + 1) ?? 90) : 90);

      const away = 1 - smooth(0, 0.6, near);
      ctx.globalAlpha = away;
      ctx.fillStyle = 'rgb(0 0 0 / 0.1)';
      ctx.fillRect(0, rail + 9, W, 4);
      metal(0, rail - 2.5, W, 5);
      boxes = [];
      const order = [...xs.keys()].filter((n) => n !== facing).concat(xs.has(facing) ? facing : []);
      let making = false;
      for (const n of order) {
        const x = W / 2 + (xs.get(n)! - middle) * size * dir;
        if (x < -150 * size || x > W + 150 * size) continue;
        const half = (room(n) / 2) * size;
        boxes.push({ n, l: x - half, r: x + half });
        const mine = n === facing;
        const h = hung.get(keyOf(items[n]));
        if (!h) making = true;
        ctx.save();
        ctx.globalAlpha = mine ? 1 : away;
        if (ctx.globalAlpha > 0.01) {
          const big = h ? Math.min((H - 178) / (h.h + 40), (W - 36) / h.w) : size;
          const z = mine ? smooth(0, 1, near) : 0;
          ctx.translate(mix(x, W / 2 + (h ? (h.neck - 0.5) * h.w * big : 0), z), mix(rail + 34 * size, 36 * big + 4, z));
          ctx.scale(mix(size, big, z), mix(size, big, z));
          ctx.rotate(sway[n] * (1 - z));
          garment(n, Math.max(0, Math.min(1, turn[n])), now);
          if (h && now - (born.get(keyOf(items[n])) ?? 0) < 280) making = true;
        }
        ctx.restore();
      }
      before = moving || making ? now : 0;
      if (moving || making) wake();
    };
    const wake = () => { if (!gone && onScreen) frame ||= requestAnimationFrame(draw); };
    wakeUp.current = () => { void clearer(); wake(); };

    const clearer = async () => {
      if (!zoom.current) return;
      const item = items[facing];
      const key = keyOf(item);
      if (sharp?.key === key) return;
      const photo = await photoOf(item.imageId ?? item.thumbId).catch(() => undefined);
      if (!photo || gone) return;
      sharp = { key, canvas: trimmed(photo, 1300) };
      photo.close();
      wake();
    };

    // Nearest garments first, one at a time, so the rail keeps moving while they are made.
    void (async () => {
      const failed = new Set<number>();
      while (!gone) {
        let next = -1;
        for (let d = 0; d < 14 && next < 0; d++) {
          for (const n of [Math.round(at) + d, Math.round(at) - d]) if (items[n] && !failed.has(n) && !hung.has(keyOf(items[n]))) { next = n; break; }
        }
        if (next < 0 || !onScreen) { await new Promise((r) => setTimeout(r, 120)); continue; }
        try {
          const photo = await photoOf(items[next].thumbId ?? items[next].imageId);
          if (!photo) { failed.add(next); continue; }
          hung.set(keyOf(items[next]), hang(photo, items[next]));
          photo.close();
          for (const [k] of hung) {
            if (hung.size <= KEEP) break;
            const n = items.findIndex((i) => keyOf(i) === k);
            if (n < 0 || Math.abs(n - at) > 15) { hung.delete(k); born.delete(k); }
          }
        } catch (e) { console.warn(e); failed.add(next); }
        wake();
        await new Promise((r) => setTimeout(r, Math.abs(speed) > 3 ? 24 : 4));
      }
    })();

    const fit = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; wake(); };
    const size = new ResizeObserver(fit);
    size.observe(canvas);
    const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); });
    seen.observe(canvas);

    const down = (e: PointerEvent) => {
      const from = { x: e.clientX, at, facing };
      let [x, time, travel] = [e.clientX, e.timeStamp, 0];
      held = true;
      goal = undefined;
      speed = 0;
      canvas.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const dx = ev.clientX - x;
        travel = Math.max(travel, Math.abs(ev.clientX - from.x));
        if (travel < 6) return;
        if (zoom.current) return;
        const by = (-dx * dir) / 92;
        const past = at < 0 || at > last ? 0.35 : 1;
        at += by * past;
        speed = mix(speed, (by * 1000) / Math.max(8, ev.timeStamp - time), 0.5);
        [x, time] = [ev.clientX, ev.timeStamp];
        wake();
      };
      const up = (ev: PointerEvent) => {
        held = false;
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointercancel', up);
        if (ev.timeStamp - time > 90) speed = 0;
        if (zoom.current) { if (travel < 8 && ev.type === 'pointerup') show(false); wake(); return; }
        if (travel < 8 && ev.type === 'pointerup') {
          const px = ev.clientX - canvas.getBoundingClientRect().left;
          const hit = boxes.find((b) => px >= b.l && px <= b.r);
          if (hit && hit.n === from.facing) { goal = hit.n; show(true); } else goal = hit?.n ?? Math.round(at);
        } else if (Math.abs(speed) < 2.4) {
          // A slow drag moves on by at least one once it has clearly left.
          const moved = at - from.at;
          goal = Math.max(0, Math.min(last, Math.abs(moved) > 0.28 && Math.round(at) === from.facing ? from.facing + Math.sign(moved) : Math.round(at)));
        }
        speed = Math.max(-34, Math.min(34, speed));
        wake();
      };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      wake();
    };
    const wheel = (e: WheelEvent) => {
      if (zoom.current || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      speed = Math.max(-30, Math.min(30, speed + (e.deltaX * dir) / 14));
      goal = undefined;
      wake();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('wheel', wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wears]);

  const item = items[Math.min(front, items.length - 1)];
  const name = item.brand ?? itemTitle(item);
  const about = [item.brand && itemTitle(item), item.colors[0] && term(item.colors[0].name)].filter(Boolean).join(', ');
  return (
    <div ref={box} className="relative overflow-hidden bg-tile text-on-tile">
      <canvas ref={ref} aria-hidden className="block h-[62dvh] max-h-[680px] min-h-[420px] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-5 pb-5 text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <p className={close ? 'font-display text-2xl' : 'font-semibold'}>{name}</p>
            <p className="text-sm opacity-70">{about}</p>
          </motion.div>
        </AnimatePresence>
        {close ? <Button className="pointer-events-auto" onClick={() => onOpen(item.id)}>{t('details')}</Button> : <p aria-hidden={!hint.show} className={`flex min-h-12 items-center text-sm transition-opacity duration-500 ${hint.show ? 'opacity-70' : 'opacity-0'}`}>{t('rail_hint')}</p>}
      </div>
      {close && <IconButton label={t('close')} onClick={() => show(false)} className="absolute! end-2 top-2"><X size={22} /></IconButton>}
      {/* The same items for screen readers and keyboards. */}
      <ul className="sr-only">{items.map((i) => <li key={i.id}><button type="button" onClick={() => onOpen(i.id)}>{[i.brand, itemTitle(i)].filter(Boolean).join(' ')}</button></li>)}</ul>
    </div>
  );
}

const blacks = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function blackOf(of: HTMLCanvasElement) {
  let b = blacks.get(of);
  if (!b) {
    b = document.createElement('canvas');
    b.width = Math.ceil(of.width / 3);
    b.height = Math.ceil(of.height / 3);
    const ctx = b.getContext('2d')!;
    ctx.drawImage(of, 0, 0, b.width, b.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillRect(0, 0, b.width, b.height);
    blacks.set(of, b);
  }
  return b;
}
