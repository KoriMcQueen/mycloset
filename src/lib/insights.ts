import type { CalendarLog, Category, ClothingItem, ColorName, Currency, Outfit } from '../types';
import { vibeFor, type Vibe } from './vibe';

export interface Use { item: ClothingItem; outfits: number; wears: number; lastWorn?: string }
export interface Share<K> { key: K; n: number }

const DAY = 86_400_000;
/** Whole days between two dates, whatever the clock does in between. */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00Z`) - Date.parse(`${a}T00:00Z`)) / DAY);

function tally<K>(keys: (K | undefined)[]): Share<K>[] {
  const n = new Map<K, number>();
  for (const k of keys) if (k !== undefined) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([key, count]) => ({ key, n: count })).sort((a, b) => b.n - a.n);
}

/** Everything the insights page says, from what is really in the closet and the calendar. */
export function insightsOf(all: ClothingItem[], allOutfits: Outfit[], allLogs: CalendarLog[], today: string, weeks = 8) {
  const items = all.filter((i) => !i.deletedAt && !i.draft && i.ownership === 'owned');
  const known = new Map(items.map((i) => [i.id, i]));
  const outfits = allOutfits.filter((o) => !o.deletedAt && o.itemIds.some((id) => known.has(id)));
  // A plan for tomorrow is not a wear yet.
  const logs = allLogs.filter((l) => !l.deletedAt && l.wornOn <= today);

  const inOutfits = new Map<string, number>();
  for (const o of outfits) for (const id of new Set(o.itemIds)) inOutfits.set(id, (inOutfits.get(id) ?? 0) + 1);
  // Two outfits on one day with the same shoes are still one day in those shoes.
  const days = new Map<string, Set<string>>();
  for (const l of logs) for (const id of l.itemIds) days.set(id, (days.get(id) ?? new Set()).add(l.wornOn));
  const use: Use[] = items.map((item) => {
    const worn = [...(days.get(item.id) ?? [])].sort();
    return { item, outfits: inOutfits.get(item.id) ?? 0, wears: worn.length, lastWorn: worn.at(-1) };
  });

  // Seven-day stretches that end today, oldest first: on how many days something was logged.
  const loggedDays = new Set(logs.map((l) => l.wornOn));
  const perWeek = Array.from({ length: weeks }, () => 0);
  for (const d of loggedDays) {
    const back = Math.floor(daysBetween(d, today) / 7);
    if (back < weeks) perWeek[weeks - 1 - back]++;
  }

  const priced = use.filter((u) => u.item.price !== undefined);
  const value = new Map<Currency, number>();
  for (const { item } of priced) value.set(item.currency, (value.get(item.currency) ?? 0) + item.price!);

  return {
    items: items.length,
    outfits: outfits.length,
    loggedDays: loggedDays.size,
    use,
    unused: use.filter((u) => !u.outfits && !u.wears),
    perWeek,
    colors: tally<ColorName>(items.map((i) => i.colors[0]?.name)),
    categories: tally<Category>(items.map((i) => i.category)),
    vibes: tally<Vibe>(outfits.map((o) => vibeFor(o, o.itemIds.flatMap((id) => known.get(id) ?? [])))),
    priced: priced.length,
    value: [...value].map(([currency, sum]) => ({ currency, sum })),
    perWear: priced.filter((u) => u.wears).map((u) => ({ ...u, cost: u.item.price! / u.wears })).sort((a, b) => a.cost - b.cost),
  };
}
export type Insights = ReturnType<typeof insightsOf>;
