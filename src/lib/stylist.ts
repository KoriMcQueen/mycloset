import type { Category, ClothingItem, ColorName, Placed, Season, Style, Subcategory } from '../types';
import { hexToLab } from './color';
import { DRESS, extras, needsBase, pick, scoreLook, seasonNow } from './suggest';
import { vibeOf } from './vibe';
import type { Day } from './weather';

/** What the person asked for. Everything is optional; an empty wish is an ordinary day. */
export interface Wish {
  style?: Style;
  date?: boolean;
  /** Steps warmer (+) or lighter (-) than the weather calls for. */
  heat?: number;
  /** Steps more (+) or less (-) dressed up. */
  dress?: number;
  want?: (Subcategory | Category | ColorName)[];
  avoid?: (Subcategory | Category | ColorName)[];
  tomorrow?: boolean;
}

export interface Worn { wornOn: string; itemIds: string[]; outfitId?: string }
export interface Closet {
  items: ClothingItem[];
  outfits: { id: string; itemIds: string[]; layout?: Placed[] }[];
  logs: Worn[];
  /** Looks turned down with "not for me". */
  nos: string[][];
}
export interface Idea { key: string; items: ClothingItem[]; outfitId?: string; score: number; reasons: Reason[] }
export type Reason =
  | { kind: 'weather'; min: number; max: number; layers: boolean }
  | { kind: 'rain' }
  | { kind: 'neutral' }
  | { kind: 'accent'; color: ColorName }
  | { kind: 'saved' }
  | { kind: 'rested'; item: ClothingItem; days: number }
  | { kind: 'wanted'; what: Subcategory | Category | ColorName };

/** The same numbers every time for the same seed, so the day's ideas stay put. */
export function seeded(text: string) {
  let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let n = Math.imul(a ^ (a >>> 15), 1 | a);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** How warm the top half should be, 1 to 5.5, from how the day feels. */
const heatFor = (feels: number) => Math.max(1.2, Math.min(5.5, 6 - feels * 0.165));
const seasonsFor = (feels: number): Season[] => (feels >= 26 ? ['summer'] : feels >= 21 ? ['summer', 'spring'] : feels >= 16 ? ['spring', 'fall'] : feels >= 11 ? ['fall', 'winter'] : ['winter']);
const isCloth = (i: ClothingItem) => i.category === 'top' || i.category === 'bottom' || i.category === 'dress' || i.category === 'outerwear';
const matches = (i: ClothingItem, w: string) => i.subcategory === w || i.category === w || (isCloth(i) || i.category === 'shoes' ? i.colors[0]?.name === w : false);
const DAY = 86400e3;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** Wearing two layers adds warmth, but less than their sum. */
const warmthOf = (items: ClothingItem[]) => {
  const tops = items.filter((i) => i.category === 'top' || i.category === 'outerwear' || i.category === 'dress').map((i) => i.warmth).sort((a, b) => b - a);
  return tops.length ? tops[0] + 0.45 * (tops.length - 1) : 3;
};
const LEVEL: Record<Style, number> = { sport: 1.4, casual: 2.3, work: 3.6, evening: 3.9 };

export interface Ask { wish?: Wish; day?: Day; today: string; seed: string; count?: number; /** Looks already shown, by key. */ seen?: Set<string> }

export const keyOf = (items: { id: string }[]) => items.map((i) => i.id).sort().join();

/** Picks outfits for the day: ones already saved and new ones, scored the same way. */
export function propose(closet: Closet, { wish = {}, day, today, seed, count = 3, seen }: Ask): Idea[] {
  const random = seeded(seed);
  const items = closet.items;
  const byId = new Map(items.map((i) => [i.id, i]));
  // Evenings are cooler than the middle of the day.
  const late = wish.date || wish.style === 'evening';
  const feels = day ? (late ? day.warm * 0.35 + day.cool * 0.65 : day.warm * 0.65 + day.cool * 0.35) : undefined;
  const seasons = feels === undefined ? [seasonNow(new Date(`${today}T12:00`))] : seasonsFor(feels);
  const guess = { winter: 14, fall: 19, spring: 20, summer: 29 }[seasons[0]];
  const heat = Math.max(1, Math.min(5.5, heatFor(feels ?? guess) + (wish.heat ?? 0)));
  const level = (wish.date ? 3.3 : wish.style ? LEVEL[wish.style] : undefined);
  const target = level === undefined && !wish.dress ? undefined : (level ?? 2.8) + (wish.dress ?? 0) * 0.8;

  const lastWorn = new Map<string, string>();
  for (const l of closet.logs) if (l.wornOn <= today) for (const id of l.itemIds) if ((lastWorn.get(id) ?? '') < l.wornOn) lastWorn.set(id, l.wornOn);
  const no = new Map<string, number>();
  const noPairs = new Set<string>();
  const noKeys = new Set<string>();
  const pairOf = (list: ClothingItem[]) => list.filter((i) => i.category === 'top' || i.category === 'bottom').map((i) => i.id).sort().join();
  const all = new Map(closet.items.map((i) => [i.id, i]));
  for (const ids of closet.nos) {
    const look = ids.flatMap((id) => all.get(id) ?? []);
    noKeys.add([...ids].sort().join());
    noPairs.add(pairOf(look));
    for (const i of look) if (isCloth(i)) no.set(i.id, (no.get(i.id) ?? 0) + 1);
  }

  const score = (look: ClothingItem[]) => {
    const cloth = look.filter(isCloth);
    const shoe = look.find((i) => i.category === 'shoes');
    let s = scoreLook(look);
    s -= Math.abs(warmthOf(look) - heat) * 1.7;
    for (const i of cloth) if (i.seasons.length && !i.seasons.some((x) => seasons.includes(x))) s -= 1.1;
    const short = look.some((i) => i.subcategory === 'shorts' || i.subcategory === 'tank' || i.subcategory === 'sandals');
    if (short && heat > 2.6 && wish.style !== 'sport') s -= 3.5;
    if (day?.rain) s += look.some((i) => i.waterproof) ? 1.4 : look.some((i) => i.category === 'outerwear') ? 0.5 : -0.4;
    if (target !== undefined) {
      const levels = [...cloth, ...(shoe ? [shoe] : [])].flatMap((i) => (i.subcategory && DRESS[i.subcategory]) ?? []);
      s -= Math.abs(levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length) - target) * 2.6;
    }
    if (wish.style) s += (cloth.filter((i) => i.styles.includes(wish.style!)).length / Math.max(1, cloth.length)) * 1.6;
    for (const w of wish.want ?? []) s += look.some((i) => matches(i, w)) ? 4 : -4;
    for (const i of cloth) {
      const last = lastWorn.get(i.id);
      const rest = last ? daysBetween(last, today) : undefined;
      // Trousers and jackets come back sooner than shirts.
      if (rest !== undefined) s -= Math.max(0, (i.category === 'top' ? 9 : 4) - rest) * (i.category === 'top' ? 0.55 : 0.3);
      s -= Math.min(2.4, (no.get(i.id) ?? 0) * 0.6);
    }
    if (noPairs.has(pairOf(look))) s -= 5;
    return s;
  };
  const allowed = (look: ClothingItem[]) => {
    const key = keyOf(look);
    return !noKeys.has(key) && !seen?.has(key) && !(wish.avoid ?? []).some((w) => look.some((i) => matches(i, w)));
  };

  const options: { items: ClothingItem[]; outfitId?: string; score: number }[] = [];
  for (const o of closet.outfits) {
    // Drawn for every outfit, so turning one down does not reshuffle the rest.
    const luck = random();
    const look = o.itemIds.flatMap((id) => byId.get(id) ?? []);
    if (look.length < o.itemIds.length || !look.some((i) => i.category === 'top' || i.category === 'dress') || !allowed(look)) continue;
    // A look the person made themselves is known to work for them.
    options.push({ items: look, outfitId: o.id, score: score(look) + 1.3 + luck * 1.4 });
  }
  const ok = (c: Category) => items.filter((i) => i.category === c && !(wish.avoid ?? []).some((w) => matches(i, w)));
  const base = ok('top').filter((i) => !needsBase(i));
  const [bottoms, outers, shoes] = [ok('bottom'), ok('outerwear'), ok('shoes')];
  if (base.length && bottoms.length) {
    // Leans towards what was asked for, or a rare piece would seldom come up.
    const lean = (list: ClothingItem[]) => { const hit = list.filter((i) => (wish.want ?? []).some((w) => matches(i, w))); return hit.length && random() < 0.6 ? pick(hit, random) : pick(list, random); };
    const layer = (wish.want ?? []).some((w) => w === 'outerwear' || outers.some((i) => i.subcategory === w)) ? 0.9 : heat > 3 ? 0.6 : heat > 2.4 ? 0.25 : 0.03;
    for (let n = 0; n < 900; n++) {
      const look = [lean(base), ...(outers.length && random() < layer ? [lean(outers)] : []), lean(bottoms), ...(shoes.length ? [lean(shoes)] : [])];
      options.push({ items: look, score: score(look) + random() * 0.9 });
    }
  }
  options.sort((a, b) => b.score - a.score);
  // There are always more new combinations than saved outfits, so the best saved one that suits the day goes first.
  const own = options.find((o) => o.outfitId && o.score > options[0].score - 3.5);
  if (own) options.unshift(own);

  const chosen: Idea[] = [];
  const used = new Set<string>();
  const wants = wish.want ?? [];
  const granted = (list: ClothingItem[]) => wants.filter((w) => list.some((i) => matches(i, w))).length;
  // Most of the ideas are new ones: the saved outfits are already known.
  const fresh = options.some((o) => !o.outfitId);
  let kept = 0;
  // On an ordinary day the ideas also differ in kind: say a smart one, a street one and a sporty one.
  const open = !wish.style && !wish.date && !wants.length;
  const vibes = new Set<string>();
  // Each round asks for less, and only runs if there are not enough ideas yet.
  for (const round of open ? ['kinds', 'pieces', 'tops'] : ['pieces', 'tops']) for (const o of options) {
    if (chosen.length === count) break;
    if (round === 'kinds' && vibes.has(vibeOf(o.items))) continue;
    if (o.outfitId && fresh && kept >= Math.max(1, Math.floor(count / 3))) continue;
    // Once one idea has what was asked for, one without it would look like a mistake.
    if (chosen.length && granted(o.items) < granted(chosen[0].items)) continue;
    const main = o.items.filter((i) => i.category === 'top' || i.category === 'bottom' || i.category === 'dress');
    // Each idea brings its own top and bottom, so three ideas are three choices.
    // A piece that was asked for may come back.
    if (main.some((i) => used.has(i.id) && (round !== 'tops' || i.category !== 'bottom') && !wants.some((w) => matches(i, w)))) continue;
    const look = o.outfitId ? o.items : [...o.items, ...extras(o.items, items, random).filter((i) => !(wish.avoid ?? []).some((w) => matches(i, w)))];
    if (!allowed(look) || chosen.some((c) => c.key === keyOf(look))) continue;
    main.forEach((i) => used.add(i.id));
    vibes.add(vibeOf(o.items));
    if (o.outfitId) kept++;
    chosen.push({ key: keyOf(look), items: look, outfitId: o.outfitId, score: o.score, reasons: explain(look, { wish, day, today, saved: !!o.outfitId, lastWorn }) });
  }
  return chosen;
}

/** Up to three facts that led to the choice. Only things that are true of this look. */
function explain(look: ClothingItem[], { wish, day, today, saved, lastWorn }: { wish: Wish; day?: Day; today: string; saved: boolean; lastWorn: Map<string, string> }): Reason[] {
  const out: Reason[] = [];
  const cloth = look.filter(isCloth);
  const got = (wish.want ?? []).find((w) => look.some((i) => matches(i, w)));
  if (got) out.push({ kind: 'wanted', what: got });
  if (day) out.push({ kind: 'weather', min: day.min, max: day.max, layers: cloth.filter((i) => i.category === 'top' || i.category === 'outerwear').length > 1 });
  if (day?.rain && look.some((i) => i.waterproof)) out.push({ kind: 'rain' });
  const strong = cloth.filter((i) => { if (!i.colors[0]) return false; const [L, a, b] = hexToLab(i.colors[0].hex); return Math.hypot(a, b) > 24 && L > 18; });
  if (cloth.length > 1 && cloth.every((i) => i.colors.length)) {
    if (!strong.length) out.push({ kind: 'neutral' });
    else if (strong.length === 1) out.push({ kind: 'accent', color: strong[0].colors[0].name });
  }
  const rested = cloth.flatMap((item) => { const last = lastWorn.get(item.id); return last ? [{ item, days: daysBetween(last, today) }] : []; }).sort((a, b) => b.days - a.days)[0];
  if (rested && rested.days >= 14) out.push({ kind: 'rested', ...rested });
  if (saved) out.push({ kind: 'saved' });
  return out.slice(0, 3);
}
