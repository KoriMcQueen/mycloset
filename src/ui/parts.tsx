import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { create } from 'zustand';
import { UNDO_TIME } from '../db';
import { t, useLang } from '../i18n';
import { enter, leave, refused } from '../lib/photos';
import { goBack } from '../nav';
import { rubber, SPRING } from './motion';

const useImage = (id: string | undefined) => {
  const [shown, setShown] = useState<{ id: string; url?: string }>();
  // Before the first paint, so a photo that is already open does not blink.
  useLayoutEffect(() => {
    if (!id) return;
    let gone = false;
    const { url, wait } = enter(id);
    if (url) setShown({ id, url }); else void wait.then((u) => { if (!gone) setShown({ id, url: u }); });
    return () => { gone = true; leave(id); };
  }, [id]);
  const retry = () => { if (id) void refused(id).then((url) => { if (url) setShown({ id, url }); }).catch(console.warn); };
  return [shown?.id === id ? shown?.url : undefined, retry] as const;
};

/** True while the element is near the screen. */
export function useNear(ref: React.RefObject<Element | null>, on: boolean) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!on) return;
    // Shown anyway if the browser never says where it is.
    const late = setTimeout(() => setNear(true), 1500);
    const watch = new IntersectionObserver((list) => { clearTimeout(late); setNear(list[list.length - 1].isIntersecting); }, { rootMargin: '700px 300px' });
    watch.observe(ref.current!);
    return () => { clearTimeout(late); watch.disconnect(); };
  }, [ref, on]);
  return near;
}

export function Photo({ id, alt, className = '', onReady }: { id?: string; alt: string; className?: string; onReady?: (img: HTMLImageElement) => void }) {
  const [url, retry] = useImage(id);
  return url ? <img src={url} onLoad={(e) => onReady?.(e.currentTarget)} onError={retry} alt={alt} decoding="async" className={`object-contain ${className}`} draggable={false} /> : <span className={className} />;
}

export function Button({ kind = 'main', className = '', ...props }: React.ComponentProps<'button'> & { kind?: 'main' | 'quiet' | 'danger' }) {
  const look = {
    main: 'bg-ink text-on-ink disabled:bg-line disabled:text-muted',
    quiet: 'bg-card border border-line',
    danger: 'text-alert font-semibold',
  }[kind];
  return <button type="button" {...props} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded px-5 font-semibold ${look} ${className}`} />;
}

export function IconButton({ label, className = '', ...props }: React.ComponentProps<'button'> & { label: string }) {
  return <button type="button" aria-label={label} {...props} className={`relative grid size-11 shrink-0 place-items-center rounded-full ${className}`} />;
}

export function Chip({ on, className = '', ...props }: React.ComponentProps<'button'> & { on: boolean }) {
  return (
    <button type="button" aria-pressed={on} {...props}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded border px-4 ${on ? 'border-ink bg-ink text-on-ink' : 'border-line bg-card'} ${className}`} />
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  const lang = useLang();
  const Back = lang === 'he' ? ArrowRight : ArrowLeft;
  return (
    <header className="sticky top-0 z-20 flex items-center gap-1 bg-ground px-2 pb-1 pt-[max(8px,env(safe-area-inset-top))]">
      <IconButton label={t('back')} onClick={() => goBack()}><Back size={22} /></IconButton>
      <h1 className="min-w-0 flex-1 truncate font-display text-2xl">{title}</h1>
      {children}
    </header>
  );
}

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  /** Pulling the top edge down closes the sheet, as in phone apps. */
  const pull = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const dialog = ref.current!;
    const grip = e.currentTarget;
    const start = { y: e.clientY, at: e.timeStamp };
    grip.setPointerCapture(e.pointerId);
    dialog.style.transition = 'none';
    // Down it follows the finger. Up there is nowhere to go, so it only gives a little.
    const pulled = (by: number) => (by > 0 ? by : rubber(by, 26));
    const move = (ev: PointerEvent) => { dialog.style.translate = `0 ${pulled(ev.clientY - start.y)}px`; };
    const end = (ev: PointerEvent) => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      const far = ev.clientY - start.y;
      const leave = ev.type === 'pointerup' && (far > 120 || (far > 30 && far / (ev.timeStamp - start.at) > 0.6));
      dialog.style.transition = 'translate 0.22s ease-out';
      dialog.style.translate = leave ? '0 100%' : '';
      if (leave) setTimeout(onClose, 200);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  };
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      dialog.close();
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[88dvh] w-full max-w-xl overflow-hidden rounded-t-2xl bg-ground text-ink shadow-2xl">
      <div className="flex max-h-[88dvh] flex-col">
        <div onPointerDown={pull} className="relative flex touch-none items-center justify-between ps-5 pe-2 pt-5 before:absolute before:left-1/2 before:top-2 before:h-1 before:w-10 before:-translate-x-1/2 before:rounded-full before:bg-line">
          <h2 className="font-display text-2xl">{title}</h2>
          <IconButton label={t('close')} onClick={onClose}><X size={22} /></IconButton>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        <div className={`px-5 pb-[max(16px,env(safe-area-inset-bottom))] ${footer ? 'border-t border-line pt-3' : ''}`}>{footer}</div>
      </div>
    </dialog>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm text-muted">{label}</span>{children}</label>;
}

export function ChipGroup({ label, children }: { label: string; children: ReactNode }) {
  return <fieldset><legend className="mb-1.5 text-sm text-muted">{label}</legend><div className="flex flex-wrap gap-2">{children}</div></fieldset>;
}

export const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const useToast = create<{ text?: string; undo?: () => void; ok?: boolean; n: number }>(() => ({ n: 0 }));
/** With `undo`, the message shows an Undo button and how long it stays available. */
export const toast = (text: string, undo?: () => void) => useToast.setState((s) => ({ text, undo, ok: false, n: s.n + 1 }));
/** The same for something that worked, with a check mark that beats once. */
export const done = (text: string, undo?: () => void) => useToast.setState((s) => ({ text, undo, ok: true, n: s.n + 1 }));

export function Toast() {
  const { text, undo, ok, n } = useToast();
  const hide = () => useToast.setState({ text: undefined, undo: undefined });
  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(hide, undo ? UNDO_TIME : 5000);
    return () => clearTimeout(timer);
  }, [text, undo, n]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--toast,80px)+env(safe-area-inset-bottom))] z-40 flex justify-center">
      <AnimatePresence mode="popLayout">
        {text && (
          <motion.div key={n} initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 72, transition: { duration: 0.2, ease: 'easeIn' } }} transition={SPRING}
            // A swipe down sends it away. A short one springs back.
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.08, bottom: 0.9 }}
            onDragEnd={(_, { offset, velocity }) => { if (offset.y > 28 || velocity.y > 250) hide(); }}
            className="pointer-events-auto flex touch-none items-center rounded-full bg-ink ps-6 text-on-ink shadow-lg">
            {ok && (
              <span aria-hidden className="relative -ms-1.5 me-2.5 grid size-6 place-items-center">
                <motion.span className="absolute inset-0 rounded-full border-2 border-current" initial={{ opacity: 0.7, scale: 0.8 }} animate={{ opacity: 0, scale: 2 }} transition={{ duration: 0.6, delay: 0.15, ease: 'easeOut' }} />
                <motion.span className="grid size-6 place-items-center rounded-full bg-on-ink text-ink" initial={{ scale: 0.4 }} animate={{ scale: [0.4, 1.18, 1] }} transition={{ duration: 0.4 }}>
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><motion.path d="M3 8.5l3.3 3.3L13 5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25, delay: 0.12 }} /></svg>
                </motion.span>
              </span>
            )}
            <p className="py-3 pe-6">{text}</p>
            {undo && (
              <button type="button" onClick={() => { undo(); hide(); }} className="flex min-h-12 items-center gap-2 pe-6 font-semibold">
                <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden>
                  <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity=".3" strokeWidth="2" />
                  <motion.circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" initial={{ pathLength: 1 }} animate={{ pathLength: 0 }} transition={{ duration: UNDO_TIME / 1000, ease: 'linear' }} />
                </svg>
                {t('undo')}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
