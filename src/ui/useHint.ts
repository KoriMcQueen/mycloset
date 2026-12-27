import { useState } from 'react';

const read = (key: string) => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };

/** An explanation that leaves for good once the person has both moved along and opened something. */
export function useHint(name: string) {
  const key = `hint-${name}`;
  const [done, setDone] = useState(() => read(key));
  const did = (what: 'moved' | 'opened') => setDone((now) => {
    if (now.includes(what)) return now;
    const next = `${now} ${what}`;
    try { localStorage.setItem(key, next); } catch { /* It stays for this visit only. */ }
    return next;
  });
  return { show: !(done.includes('moved') && done.includes('opened')), did };
}
