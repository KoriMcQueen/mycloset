import type { Place } from '../types';

export interface Day { date: string; min: number; max: number; /** How it feels at the warmest and coolest. */ warm: number; cool: number; rain: boolean }

const KEY = 'weather';
const HOURS = 3;

/** One decimal is about ten kilometres: enough for the weather, and no more exact than it has to be. */
export const roughly = (n: number) => Math.round(n * 10) / 10;

export function readForecast(raw: unknown): Day[] {
  const d = (raw as { daily?: Record<string, unknown[]> })?.daily;
  if (!d || !Array.isArray(d.time)) throw new Error('weather-format');
  return d.time.flatMap((date, i) => {
    const n = (k: string) => Number(d[k]?.[i] ?? NaN);
    const [min, max] = [n('temperature_2m_min'), n('temperature_2m_max')];
    if (typeof date !== 'string' || !Number.isFinite(min) || !Number.isFinite(max)) return [];
    const [warm, cool] = [n('apparent_temperature_max'), n('apparent_temperature_min')];
    return [{ date, min: Math.round(min), max: Math.round(max), warm: Number.isFinite(warm) ? warm : max, cool: Number.isFinite(cool) ? cool : min, rain: n('precipitation_probability_max') >= 50 || n('precipitation_sum') >= 1.5 }];
  });
}

/** Today and tomorrow. Kept for a few hours, and still used without a connection as long as it covers today. */
export async function forecast(place: Place, today: string): Promise<Day[] | undefined> {
  const where = `${place.lat},${place.lon}`;
  let saved: { at: number; where: string; days: Day[] } | undefined;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { /* no saved weather */ }
  const usable = saved?.where === where && saved.days.some((d) => d.date === today) ? saved : undefined;
  if (usable && Date.now() - usable.at < HOURS * 3600e3) return usable.days;
  try {
    const query = new URLSearchParams({
      latitude: String(place.lat), longitude: String(place.lon), timezone: 'auto', forecast_days: '3',
      daily: 'temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max',
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`weather-${res.status}`);
    const days = readForecast(await res.json());
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), where, days })); } catch { /* works without saving */ }
    return days;
  } catch (e) {
    console.warn('No weather', e);
    return usable?.days;
  }
}

export async function findPlaces(name: string, lang: string): Promise<(Place & { country: string })[]> {
  const query = new URLSearchParams({ name, count: '5', language: lang, format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`places-${res.status}`);
  const { results = [] } = (await res.json()) as { results?: { name: string; latitude: number; longitude: number; country?: string; admin1?: string }[] };
  return results.map((r) => ({ name: r.name, lat: roughly(r.latitude), lon: roughly(r.longitude), country: [r.admin1, r.country].filter(Boolean).join(', ') }));
}
