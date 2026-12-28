import { useLiveQuery } from 'dexie-react-hooks';
import { Bookmark, Check, LocateFixed, Search, ThumbsDown } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db, DEFAULT_SETTINGS, newOutfit, saveSettings, today, uid } from '../db';
import { itemTitle, t, term, useLang, vibeName } from '../i18n';
import { vibeOf } from '../lib/vibe';
import type { Closet, Idea, Reason } from '../lib/stylist';
import { findPlaces, forecast, roughly, type Day } from '../lib/weather';
import { go } from '../nav';
import type { Place } from '../types';
import { FlatLook } from './FlatLook';
import { Button, IconButton, Sheet, done, toast } from './parts';

export const useSettings = () => useLiveQuery(async () => (await db.settings.get('app')) ?? DEFAULT_SETTINGS);

/** Everything the stylist looks at. */
export function useCloset(): Closet | undefined {
  const nos = useSettings()?.nos;
  const rows = useLiveQuery(async () => ({
    items: (await db.items.toArray()).filter((i) => !i.deletedAt && !i.draft && i.category && i.ownership === 'owned').sort((a, b) => a.sortOrder - b.sortOrder),
    outfits: (await db.outfits.toArray()).filter((o) => !o.deletedAt),
    logs: (await db.logs.toArray()).filter((l) => !l.deletedAt),
  }));
  return useMemo(() => rows && { ...rows, nos: nos ?? [] }, [rows, nos]);
}

/** The coming days' weather. `undefined` while loading, empty when there is none. */
export function useWeather(place: Place | undefined): Day[] | undefined {
  const [days, setDays] = useState<Day[]>();
  const now = useToday();
  useEffect(() => {
    if (!place) return setDays([]);
    let gone = false;
    setDays(undefined);
    void forecast(place, now).then((d) => { if (!gone) setDays(d ?? []); });
    return () => { gone = true; };
  }, [place?.lat, place?.lon, now]); // eslint-disable-line react-hooks/exhaustive-deps
  return days;
}

/** Follows the date, for an app left open overnight. */
export function useToday() {
  const [day, setDay] = useState(today());
  useEffect(() => {
    const check = () => setDay(today());
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 60_000);
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(timer); };
  }, []);
  return day;
}

export function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'weather': return t(r.layers ? 'why_layers' : 'why_weather', { a: r.min, b: r.max });
    case 'rain': return t('why_rain');
    case 'neutral': return t('why_neutral');
    case 'accent': return t('why_accent', { x: term(r.color).toLowerCase() });
    case 'saved': return t('why_saved');
    case 'rested': return t('why_rested', { x: itemTitle(r.item).toLowerCase(), n: r.days });
    case 'wanted': return t('why_wanted', { x: term(r.what).toLowerCase() });
  }
}

/** Makes sure the look is among the outfits, and gives its id. */
export async function keepIdea(idea: Idea) {
  if (idea.outfitId) return { id: idea.outfitId, fresh: false };
  const same = (await db.outfits.toArray()).find((o) => !o.deletedAt && [...o.itemIds].sort().join() === idea.key);
  if (same) return { id: same.id, fresh: false };
  const row = newOutfit({ itemIds: idea.items.map((i) => i.id), source: 'suggested' });
  await db.outfits.add(row);
  return { id: row.id, fresh: true };
}

export async function wearIdea(idea: Idea, wornOn: string) {
  const { id: outfitId, fresh } = await keepIdea(idea);
  const [id, now] = [uid(), Date.now()];
  await db.logs.add({ id, wornOn, outfitId, itemIds: idea.items.map((i) => i.id), createdAt: now, updatedAt: now });
  done(t('logged'), () => { void db.logs.delete(id); if (fresh) void db.outfits.delete(outfitId); });
}

const MOST = 150;
export async function refuseIdea(idea: Idea) {
  const before = (await db.settings.get('app'))?.nos ?? [];
  await saveSettings({ nos: [...before, idea.items.map((i) => i.id)].slice(-MOST) });
  toast(t('no_noted'), () => void saveSettings({ nos: before }));
}

/** One suggestion, with why it was chosen and what can be done with it. */
export function IdeaCard({ idea, wornOn, worn, onRefuse, className = '' }: { idea: Idea; wornOn: string; worn: boolean; onRefuse?: () => void; className?: string }) {
  const [saved, setSaved] = useState(!!idea.outfitId);
  return (
    <article className={`flex flex-col rounded bg-card ${className}`}>
      <FlatLook items={idea.items} onOpen={(i) => go(`item-${i.id}`)} className="aspect-[4/5] w-full rounded-t bg-tile text-on-tile" />
      <div className="flex flex-1 flex-col p-3">
        <h3 className="font-display text-lg leading-tight">{vibeName(vibeOf(idea.items))}</h3>
        {idea.reasons.length > 0 && <p className="mt-1 text-sm text-muted">{idea.reasons.slice(0, 2).map(reasonText).join(' ')}</p>}
        <div className="mt-auto flex items-center gap-1 pt-3">
          <Button className="flex-1 px-2!" disabled={worn} onClick={() => void wearIdea(idea, wornOn)}>{worn ? <><Check size={18} />{t('chosen')}</> : t('wear_this')}</Button>
          <IconButton label={t('save_outfit')} disabled={saved} onClick={() => { setSaved(true); void keepIdea(idea).then(() => done(t('outfit_saved'))); }}><Bookmark size={20} className={saved ? 'fill-ink' : ''} /></IconButton>
          {onRefuse && <IconButton label={t('not_for_me')} onClick={onRefuse}><ThumbsDown size={19} /></IconButton>}
        </div>
      </div>
    </article>
  );
}

/** Asks for a city, or takes the phone's rough position. */
export function PlaceSheet({ onClose }: { onClose: () => void }) {
  const lang = useLang();
  const [name, setName] = useState('');
  const [found, setFound] = useState<(Place & { country: string })[]>();
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'denied'>('idle');
  const pick = (place: Place) => { void saveSettings({ place }); onClose(); };
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setState('busy');
    try { setFound(await findPlaces(name.trim(), lang)); setState('idle'); } catch (x) { console.warn(x); setState('failed'); }
  };
  const locate = () => {
    setState('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => pick({ name: t('my_area'), lat: roughly(coords.latitude), lon: roughly(coords.longitude) }),
      () => setState('denied'), { timeout: 12_000, maximumAge: 3600e3 },
    );
  };
  return (
    <Sheet title={t('weather_where')} onClose={onClose}>
      <p className="pt-2 text-muted">{t('weather_privacy')}</p>
      <form onSubmit={(e) => void search(e)} className="mt-4 flex gap-2">
        <input id="city" className="field min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('city')} aria-label={t('city')} autoComplete="address-level2" enterKeyHint="search" />
        <button type="submit" aria-label={t('find')} disabled={state === 'busy'} className="grid size-12 shrink-0 place-items-center rounded bg-ink text-on-ink disabled:opacity-50"><Search size={20} /></button>
      </form>
      {'geolocation' in navigator && <button type="button" onClick={locate} disabled={state === 'busy'} className="mt-2 flex min-h-12 items-center gap-2 underline underline-offset-4 disabled:opacity-50"><LocateFixed size={19} />{t('use_location')}</button>}
      {state === 'failed' && <p role="alert" className="pt-2 text-alert">{t('weather_failed')}</p>}
      {state === 'denied' && <p role="alert" className="pt-2 text-alert">{t('location_denied')}</p>}
      {found && !found.length && <p className="pt-3 text-muted">{t('city_none')}</p>}
      <ul className="divide-y divide-line pt-2">
        {found?.map((p) => <li key={`${p.lat},${p.lon}${p.name}`}><button type="button" onClick={() => pick({ name: p.name, lat: p.lat, lon: p.lon })} className="block min-h-14 w-full py-2 text-start"><span className="block font-semibold">{p.name}</span><span className="block text-sm text-muted">{p.country}</span></button></li>)}
      </ul>
    </Sheet>
  );
}
