import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { create } from 'zustand';
import { db, today, uid } from '../db';
import { showDay, t, useLang, vibeName } from '../i18n';
import { vibeFor } from '../lib/vibe';
import { go } from '../nav';
import type { CalendarLog, ClothingItem, Outfit } from '../types';
import { CreateWays } from '../ui/CreateWays';
import { FlatLook } from '../ui/FlatLook';
import { Button, Field, IconButton, Sheet, done, toast } from '../ui/parts';
import { SettingsButton } from '../ui/SettingsButton';
import { Title } from '../ui/Title';
import { useLooks } from './Outfits';

/** The day being looked at, and whether the list of outfits is open for it. */
export const useDay = create<{ day: string; choosing: boolean }>(() => ({ day: today(), choosing: false }));

export async function logOutfit(outfit: Outfit, items: ClothingItem[], wornOn: string) {
  const now = Date.now();
  const id = uid();
  await db.logs.add({ id, wornOn, outfitId: outfit.id, itemIds: items.map((i) => i.id), createdAt: now, updatedAt: now });
  done(t('logged'), () => void db.logs.delete(id));
}

const dateOf = (day: string) => new Date(`${day}T00:00`);

export function Calendar() {
  const lang = useLang();
  const { day, choosing } = useDay();
  const [month, setMonth] = useState(() => { const d = dateOf(day); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const looks = useLooks();
  const logs = useLiveQuery(async () => (await db.logs.toArray()).filter((l) => !l.deletedAt).sort((a, b) => a.createdAt - b.createdAt));
  const items = useLiveQuery(async () => new Map((await db.items.toArray()).filter((i) => !i.deletedAt).map((i) => [i.id, i])));
  if (!looks || !logs || !items) return null;
  const locale = lang === 'he' ? 'he-IL' : 'en-GB';
  const on = (d: string) => logs.filter((l) => l.wornOn === d);
  /** The outfit as it is now, or the clothes as they were if it is gone. */
  const lookOf = (l: CalendarLog) => {
    const look = looks.find((x) => x.outfit.id === l.outfitId);
    return look ?? { outfit: undefined, items: l.itemIds.flatMap((id) => items.get(id) ?? []), title: '' };
  };
  const first = month.getDay(); // Weeks start on Sunday, as in Israel.
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: count }, (_, n) => today(new Date(month.getFullYear(), month.getMonth(), n + 1)));
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const [Prev, Next] = lang === 'he' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const here = on(day);
  return (
    <main className="mx-auto max-w-xl pb-32 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between ps-5 pe-3"><Title text={t('calendar')} /><SettingsButton /></header>
      <div className="flex items-center justify-between px-2 pt-4">
        <IconButton label={t('month_before')} onClick={() => move(-1)}><Prev size={22} /></IconButton>
        <h2 className="text-lg font-semibold" aria-live="polite">{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</h2>
        <IconButton label={t('month_after')} onClick={() => move(1)}><Next size={22} /></IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 px-2">
        {Array.from({ length: 7 }, (_, n) => <span key={n} className="py-1 text-center text-sm text-muted">{new Date(2026, 1, 1 + n).toLocaleDateString(locale, { weekday: 'narrow' })}</span>)}
        {days.map((d, n) => {
          const log = on(d)[0];
          return (
            <button key={d} type="button" aria-pressed={d === day} aria-label={`${dateOf(d).toLocaleDateString(locale, { day: 'numeric', month: 'long' })}${log ? `, ${t('has_outfit')}` : ''}`} onClick={() => useDay.setState({ day: d })}
              style={n === 0 ? { gridColumnStart: first + 1 } : undefined}
              className={`relative aspect-[2/3] rounded ${log ? 'bg-tile text-on-tile' : 'bg-card'} ${d === day ? 'outline-2 outline-ink' : ''}`}>
              <span className={`absolute start-1 top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs tabular-nums ${d === today() ? 'bg-wine font-bold text-on-wine' : ''}`}>{n + 1}</span>
              {/* Out of the flow, so a day with an outfit is as tall as an empty one. */}
              {log && <span className="absolute inset-x-0.5 bottom-0.5 top-5"><FlatLook small items={lookOf(log).items} layout={lookOf(log).outfit?.layout} className="size-full" /></span>}
            </button>
          );
        })}
      </div>
      <section className="px-5 pt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{dateOf(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <Button className="shrink-0 whitespace-nowrap" kind={here.length ? 'quiet' : 'main'} onClick={() => useDay.setState({ choosing: true })}><Plus size={19} />{t(here.length ? 'add_outfit' : 'log_outfit')}</Button>
        </div>
        {!here.length && <p className="pt-3 text-muted">{t('day_empty')}</p>}
        <ul className="grid grid-cols-2 gap-x-2 gap-y-4 pt-4">
          {here.map((l) => {
            const { outfit, items: worn } = lookOf(l);
            return (
              <li key={l.id} className="relative">
                <button type="button" disabled={!outfit} onClick={() => outfit && go(`outfit-${outfit.id}`)} className="block w-full text-start">
                  <FlatLook small items={worn} layout={outfit?.layout} className="aspect-[4/5] rounded bg-tile" />
                  {worn.length > 0 && <span className="mt-2 block px-1">{outfit ? vibeName(vibeFor(outfit, worn)) : t('deleted_outfit')}</span>}
                </button>
                <IconButton label={t('remove')} className="absolute! end-1 top-1 bg-card" onClick={() => { void db.logs.delete(l.id); toast(t('day_removed'), () => void db.logs.put(l)); }}><X size={18} /></IconButton>
              </li>
            );
          })}
        </ul>
      </section>
      {choosing && (
        <Sheet title={t('log_for', { d: showDay(day) })} onClose={() => useDay.setState({ choosing: false })}>
          <h3 className="pt-3 font-semibold">{t('log_new')}</h3>
          <CreateWays onPick={(way) => { useDay.setState({ choosing: false }); go(`create-on-${day}-${way}`); }} />
          <h3 className="pt-7 font-semibold">{t('log_saved')}</h3>
          {looks.length ? (
            <ul className="grid grid-cols-2 gap-x-2 gap-y-4 pt-3">
              {looks.map(({ outfit, items: worn, title }) => (
                <li key={outfit.id}>
                  <button type="button" onClick={() => { void logOutfit(outfit, worn, day); useDay.setState({ choosing: false }); }} className="block w-full text-start">
                    <FlatLook small items={worn} layout={outfit.layout} className="aspect-[4/5] rounded bg-tile" /><span className="mt-1.5 block px-1">{title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="py-8 text-muted">{t('no_outfits')}</p>}
        </Sheet>
      )}
    </main>
  );
}

/** Puts one outfit on a day, from the outfit's own page. */
export function WearSheet({ outfit, items, onClose }: { outfit: Outfit; items: ClothingItem[]; onClose: () => void }) {
  const [day, setDay] = useState(today());
  return (
    <Sheet title={t('add_to_calendar')} onClose={onClose} footer={<Button className="w-full" disabled={!day} onClick={() => { void logOutfit(outfit, items, day); onClose(); }}>{t('save')}</Button>}>
      <div className="pt-4"><Field label={t('date')}><input id="wear-day" type="date" className="field appearance-none" value={day} onChange={(e) => setDay(e.target.value)} /></Field></div>
    </Sheet>
  );
}
