import { useEffect, useRef, useState } from 'react';

const HOLD = 320;
const EDGE = 90;

/** Press and hold a tile, then drag it to a new place. Works for touch and mouse. */
export function useDragOrder(ids: string[], enabled: boolean, onDrop: (ids: string[]) => void) {
  const [drag, setDrag] = useState<{ id: string; order: string[]; x: number; y: number; w: number; h: number }>();
  const live = useRef(drag);
  live.current = drag;
  const latest = useRef({ ids, onDrop });
  latest.current = { ids, onDrop };
  const justDropped = useRef(false);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = (id: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (!enabled || e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const point = { ...start };
    const grip = { x: start.x - box.left, y: start.y - box.top };
    let holding = false;
    let frame = 0;
    let last: string | undefined;

    const place = () => {
      const now = live.current;
      if (!now) return;
      const over = document.elementsFromPoint(point.x, point.y).find((el) => el instanceof HTMLElement && el.dataset.tile);
      const target = (over as HTMLElement | undefined)?.dataset.tile;
      let { order } = now;
      // Neighbours are still gliding after a swap, so the same one does not swap twice in a row.
      if (target && target !== id && target !== last) {
        const to = order.indexOf(target);
        order = order.filter((x) => x !== id);
        order.splice(to, 0, id);
      }
      if (target) last = target;
      setDrag({ ...now, order, x: point.x - grip.x, y: point.y - grip.y });
    };
    const edgeScroll = () => {
      const by = point.y < EDGE ? point.y - EDGE : point.y > innerHeight - EDGE - 60 ? point.y - (innerHeight - EDGE - 60) : 0;
      if (by) { scrollBy(0, by / 6); place(); }
      frame = requestAnimationFrame(edgeScroll);
    };
    const timer = setTimeout(() => {
      holding = true;
      setDrag({ id, order: latest.current.ids, x: box.left, y: box.top, w: box.width, h: box.height });
      frame = requestAnimationFrame(edgeScroll);
    }, HOLD);
    const move = (ev: PointerEvent) => {
      point.x = ev.clientX;
      point.y = ev.clientY;
      if (holding) place();
      else if (Math.hypot(point.x - start.x, point.y - start.y) > 8) end();
    };
    const keepPage = (ev: TouchEvent) => { if (holding) ev.preventDefault(); };
    const noMenu = (ev: Event) => ev.preventDefault();
    const end = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', end);
      removeEventListener('touchmove', keepPage);
      removeEventListener('contextmenu', noMenu);
      stop.current = undefined;
      setDrag(undefined);
    };
    const drop = () => {
      const order = live.current?.order;
      if (holding) {
        justDropped.current = true;
        setTimeout(() => { justDropped.current = false; }, 50);
      }
      end();
      if (order && order.join() !== latest.current.ids.join()) latest.current.onDrop(order);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', end);
    addEventListener('touchmove', keepPage, { passive: false });
    addEventListener('contextmenu', noMenu);
    stop.current = end;
  };
  return { drag, onPointerDown, wasDrag: () => justDropped.current };
}
