import { useLayoutEffect, useRef, useState } from 'react';
import { renamePage } from '../nav';

/**
 * Pages one above the other, as in a feed: each stops in its place, with the next one peeking in.
 * It opens at `start`, and the address follows, so coming back from a page further in lands on the same one.
 */
export function useFeed(page: 'outfit' | 'inspo', ids: string[] | undefined, start: string) {
  const list = useRef<HTMLUListElement>(null);
  const [id, setId] = useState(start);
  /** The one it came to rest on. */
  const [rest, setRest] = useState(start);
  const last = useRef({ at: 0, key: '' });
  const finger = useRef<string>(undefined);
  const next = useRef<string>(undefined);
  const pause = useRef(0);
  const key = ids?.join() ?? '';
  // Undo is tapped later, when the list is no longer the one its message was made with.
  const latest = useRef(ids);
  latest.current = ids;
  const found = ids?.indexOf(id) ?? -1;
  // When the one in view is deleted, the one after it takes its place.
  const at = found < 0 ? Math.max(0, Math.min(last.current.at, (ids?.length ?? 0) - 1)) : found;

  useLayoutEffect(() => {
    const el = list.current;
    if (!ids?.length || !el) return;
    if (next.current && ids.includes(next.current)) {
      const to = next.current;
      next.current = undefined;
      last.current.key = '';
      return setId(to);
    }
    const now = ids[at];
    // While a finger scrolls, the list is already where it should be.
    if (finger.current !== now || last.current.key !== key) {
      el.scrollTop = at * (el.firstElementChild as HTMLElement).offsetHeight;
      setRest(now);
      if (now !== start || last.current.key) renamePage(`${page}-${now}`);
    }
    last.current = { at, key };
    finger.current = undefined;
    if (now !== id) setId(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, id]);
  useLayoutEffect(() => () => clearTimeout(pause.current), []);

  const onScroll = (e: React.UIEvent<HTMLUListElement>) => {
    const el = e.currentTarget;
    const row = el.firstElementChild as HTMLElement | null;
    const now = row && ids?.[Math.max(0, Math.min(ids.length - 1, Math.round(el.scrollTop / row.offsetHeight)))];
    if (!now) return;
    if (now !== id) { finger.current = now; setId(now); }
    clearTimeout(pause.current);
    pause.current = window.setTimeout(() => { setRest(now); renamePage(`${page}-${now}`); }, 140);
  };
  return {
    at, rest, list,
    /** Moves to one that is in the list, or is about to be. */
    show: (to: string) => { if (latest.current?.includes(to)) { last.current.key = ''; setId(to); } else next.current = to; },
    feed: { ref: list, onScroll, className: 'min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [overflow-anchor:none] [scrollbar-width:none]' },
  };
}
