import { useSyncExternalStore } from 'react';

export const TABS = ['closet', 'studio', 'calendar', 'insights'] as const;
export type Tab = (typeof TABS)[number];
export type Route = { page: Tab | 'new' | 'options' | 'chat' } | { page: 'item' | 'outfit' | 'color' | 'create' | 'edit' | 'inspo'; id: string };

const parse = (hash: string): Route => {
  const name = hash.slice(1);
  if (name.startsWith('item-')) return { page: 'item', id: name.slice(5) };
  if (name.startsWith('outfit-')) return { page: 'outfit', id: name.slice(7) };
  const deep = /^(color|create|edit|inspo)-(.+)$/.exec(name);
  if (deep) return { page: deep[1] as 'color', id: deep[2] };
  return { page: ([...TABS, 'new', 'options', 'chat'] as const).find((p) => p === name) ?? 'closet' };
};

/** Which side the next page comes from, when its place in the app does not tell. */
export const coming = { side: 0 };

let moves = 0;
const subscribe = (l: () => void) => {
  addEventListener('hashchange', l);
  return () => removeEventListener('hashchange', l);
};

export const useRoute = () => parse(useSyncExternalStore(subscribe, () => location.hash));
export const go = (to: string) => { moves++; location.hash = to; };
export const goBack = (fallback = 'closet') => {
  if (moves > 0) { moves--; history.back(); } else location.replace(`#${fallback}`);
};
