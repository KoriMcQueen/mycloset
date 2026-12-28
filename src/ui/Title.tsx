import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Titles that have swung in already. Seen many times a day, the entrance would only be in the way. */
const greeted = new Set<string>();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A page title whose letters hang like clothes on a rail: they swing in, and widen under a finger or mouse.
 * The widening is the typeface's own width axis. Hebrew has no such axis here, so its letters are scaled.
 */
export function Title({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const letters = [...text];
  useEffect(() => {
    const root = ref.current!;
    if (calm()) return;
    const spans = [...root.querySelectorAll<HTMLElement>('[data-letter]')];
    const latin = /^[\x20-\x7e]*$/.test(text);
    const again = greeted.has(text);
    greeted.add(text);
    const s = spans.map((_, i) => ({ angle: again ? 0 : (i % 2 ? -1 : 1) * (16 + i * 2), spin: 0, wide: 0, grow: 0, wait: i * 3 }));
    let pointer: number | undefined;
    let frame = 0;
    const step = () => {
      let moving = false;
      const boxes = pointer === undefined ? undefined : spans.map((el) => el.offsetLeft + el.offsetWidth / 2);
      s.forEach((l, i) => {
        if (l.wait > 0) { l.wait--; moving = true; return; }
        l.spin = (l.spin - l.angle * 0.045) * 0.93;
        l.angle += l.spin;
        const near = boxes ? Math.exp(-(((boxes[i] - pointer!) / 34) ** 2)) : 0;
        l.grow = (l.grow + (near - l.wide) * 0.13) * 0.72;
        l.wide += l.grow;
        if (Math.abs(l.angle) + Math.abs(l.spin) > 0.05 || Math.abs(l.grow) > 0.001 || near > 0.01) moving = true;
        const w = Math.max(-0.1, Math.min(1.15, l.wide));
        spans[i].style.transform = `rotate(${l.angle.toFixed(2)}deg)${latin ? '' : ` scaleX(${(1 + w * 0.3).toFixed(3)})`}`;
        if (latin) spans[i].style.fontVariationSettings = `'wdth' ${(100 + Math.max(0, w) * 86).toFixed(0)}, 'wght' 120`;
      });
      frame = moving ? requestAnimationFrame(step) : 0;
    };
    const wake = () => { frame ||= requestAnimationFrame(step); };
    const move = (e: PointerEvent) => { pointer = e.clientX - root.getBoundingClientRect().left; wake(); };
    const tap = (e: PointerEvent) => { move(e); s.forEach((l, i) => { l.spin += (i % 2 ? -1 : 1) * 2.2; }); };
    const leave = () => { pointer = undefined; wake(); };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerdown', tap);
    root.addEventListener('pointerleave', leave);
    root.addEventListener('pointercancel', leave);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerdown', tap);
      root.removeEventListener('pointerleave', leave);
      root.removeEventListener('pointercancel', leave);
    };
  }, [text]);
  return (
    <h1 ref={ref} aria-label={text} className={`relative w-max touch-pan-y font-display text-5xl leading-none select-none ${className}`}>
      {letters.map((l, i) => <span key={`${text}${i}`} data-letter aria-hidden className="inline-block origin-top whitespace-pre">{l}</span>)}
    </h1>
  );
}

/** One word set as large as its space allows, to stand behind the figure. */
export function BigWord({ text, className = '' }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const fit = () => {
      const [w, el] = [box.current?.clientWidth ?? 0, word.current];
      if (!w || !el) return;
      const now = parseFloat(getComputedStyle(el).fontSize);
      setSize(Math.min(190, (w * now) / el.offsetWidth));
    };
    fit();
    void document.fonts.ready.then(fit);
    const watch = new ResizeObserver(fit);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [text]);
  return (
    <div ref={box} aria-hidden className={`pointer-events-none flex justify-center overflow-visible font-display leading-none text-wine ${className}`}>
      <span ref={word} className="whitespace-nowrap" style={{ fontSize: size || 60, visibility: size ? 'visible' : 'hidden' }}>{text}</span>
    </div>
  );
}
