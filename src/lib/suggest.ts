import type { Category, ClothingItem, Season, Style, Subcategory } from '../types';
import { hexToLab } from './color';

/** How dressed up each type is, 1 to 5. */
export const DRESS: Partial<Record<Subcategory, number>> = {
  tank: 1, joggers: 1, jumpsuit: 2.2, onePiece: 3.2, shorts: 1.5, sweatshirt: 1.5, tshirt: 2, jeans: 2, sneakers: 2, jacket: 2.7, overshirt: 2.8, polo: 3, cardigan: 3, knit: 3.2,
  leather: 3, vest: 2.5, coat: 3.2, shirt: 3.8, trousers: 3.6, skirt: 3, boots: 3.2, loafers: 4.2, formalShoes: 5, blazer: 4.6, tie: 5, sandals: 1.5,
};
const HEAT: Record<Season, number> = { summer: 1.6, spring: 2.6, fall: 3.4, winter: 4.2 };
export const seasonNow = (d = new Date()): Season => (['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'] as const)[d.getMonth()];

/** For a style few clothes are tagged with, pieces of the right level of dress count too. */
const LEVEL: Record<Style, [number, number]> = { evening: [3, 5], work: [2.8, 5], casual: [1, 3.8], sport: [1, 2] };
/** These need something under them. */
export const needsBase = (i: ClothingItem) => i.subcategory === 'cardigan' || i.subcategory === 'vest' || i.fit?.sleeveless === true;

const isCloth = (i: ClothingItem) => i.category !== 'accessory' && i.category !== 'bag';

/** Higher is better. Rewards one level of dress, few strong colours, and clothes that suit the season. */
export function scoreLook(items: ClothingItem[], season?: Season): number {
  const clothes = items.filter(isCloth);
  let score = 10;
  const levels = clothes.flatMap((i) => (i.subcategory && DRESS[i.subcategory]) ?? []);
  if (levels.length) score -= (Math.max(...levels) - Math.min(...levels)) * 1.5;

  const labs = clothes.flatMap((i) => (i.colors[0] ? [hexToLab(i.colors[0].hex)] : []));
  const strong = labs.filter(([L, a, b]) => Math.hypot(a, b) > 24 && L > 18);
  score -= Math.max(0, strong.length - 1) * 1.6;
  for (const [n, p] of strong.entries()) for (const q of strong.slice(n + 1)) {
    const turn = Math.abs(((Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180) / Math.PI);
    const gap = Math.min(turn, 360 - turn);
    if (gap > 35 && gap < 150) score -= 2.2;
  }
  if (labs.length > 1) {
    const spread = Math.max(...labs.map((l) => l[0])) - Math.min(...labs.map((l) => l[0]));
    score += Math.min(1.6, spread / 34);
  }
  // More than one busy piece at a time competes for attention.
  score -= Math.max(0, clothes.filter((i) => i.colors.length > 2).length - 1) * 1.5;

  if (season) {
    for (const i of clothes) if (i.seasons.length && !i.seasons.includes(season)) score -= 1.8;
    const tops = clothes.filter((i) => i.category === 'top' || i.category === 'outerwear');
    if (tops.length) score -= Math.abs(Math.max(...tops.map((i) => i.warmth)) - HEAT[season]) * 0.5;
  }
  return score;
}

export const pick = <T,>(list: T[], random: () => number) => list[Math.floor(random() * list.length)];

/** Fills open slots with pieces that go together. `slots` holds the choices for each place, `fixed` what is already decided. */
export function shuffleSlots(slots: ClothingItem[][], fixed: (ClothingItem | undefined)[], season?: Season, random = Math.random): (ClothingItem | undefined)[] {
  let best: { score: number; looks: (ClothingItem | undefined)[] } | undefined;
  for (let n = 0; n < 90; n++) {
    const looks = slots.map((s, i) => fixed[i] ?? pick(s, random));
    const worn = looks.filter((i) => i !== undefined);
    if (new Set(worn.map((i) => i.id)).size < worn.length) continue;
    // A little luck, so each press gives something else.
    const score = scoreLook(worn, season) + random() * 2.5;
    if (!best || score > best.score) best = { score, looks };
  }
  return best?.looks ?? fixed;
}

/** New outfits from the closet, best first, each with a different top or bottom. */
export function suggestLooks(items: ClothingItem[], { season, style, count = 6, known = [] }: { season?: Season; style?: Style; count?: number; known?: string[][] }, random = Math.random) {
  const ready = items.filter((i) => !i.manualLaundry && (!season || !i.seasons.length || !isCloth(i) || i.seasons.includes(season)));
  const of = (c: Category) => {
    const all = ready.filter((i) => i.category === c && !(c === 'top' && needsBase(i)));
    if (!style) return all;
    const tagged = all.filter((i) => i.styles.includes(style));
    const [low, high] = LEVEL[style];
    const near = tagged.length < 4 ? all.filter((i) => { const d = i.subcategory && DRESS[i.subcategory]; return d !== undefined && d >= low && d <= high; }) : tagged;
    const fits = near.length ? near : tagged;
    return fits.length || c !== 'shoes' ? fits : all;
  };
  const [tops, bottoms, outers, shoes] = [of('top'), of('bottom'), of('outerwear'), of('shoes')];
  if (!tops.length || !bottoms.length) return [];
  const worn = new Set(known.map((ids) => [...ids].sort().join()));
  const cold = season === 'winter' || season === 'fall';
  const options: { items: ClothingItem[]; score: number }[] = [];
  for (let n = 0; n < 700; n++) {
    const look = [pick(tops, random), ...(outers.length && random() < (cold ? 0.65 : 0.12) ? [pick(outers, random)] : []), pick(bottoms, random), ...(shoes.length ? [pick(shoes, random)] : [])];
    options.push({ items: look, score: scoreLook(look, season) + random() * 0.8 });
  }
  options.sort((a, b) => b.score - a.score);
  const used = new Map<string, number>();
  const chosen: ClothingItem[][] = [];
  for (const { items: look } of options) {
    // The same piece can come back once, so the ideas do not all look alike.
    if (look.some((i) => (used.get(i.id) ?? 0) >= (i.category === 'shoes' ? 3 : 1))) continue;
    const full = [...look, ...extras(look, ready, random)];
    const kind = look.filter((i) => i.category === 'top' || i.category === 'bottom').map((i) => i.subcategory).join();
    if (used.has(kind) || worn.has(full.map((i) => i.id).sort().join())) continue;
    used.set(kind, 1);
    look.forEach((i) => used.set(i.id, (used.get(i.id) ?? 0) + 1));
    chosen.push(full);
    if (chosen.length === count) break;
  }
  return chosen;
}

/** A watch, and a belt close to the colour of the shoes when the trousers call for one. */
export function extras(look: ClothingItem[], ready: ClothingItem[], random: () => number) {
  const of = (s: Subcategory) => ready.filter((i) => i.subcategory === s);
  const out: ClothingItem[] = [];
  const watches = of('watch');
  if (watches.length) out.push(pick(watches, random));
  const shoe = look.find((i) => i.category === 'shoes')?.colors[0];
  if (look.some((i) => i.subcategory === 'trousers') && shoe) {
    const tone = hexToLab(shoe.hex)[0];
    const near = of('belt').filter((i) => i.colors[0]).sort((a, b) => Math.abs(hexToLab(a.colors[0].hex)[0] - tone) - Math.abs(hexToLab(b.colors[0].hex)[0] - tone));
    if (near.length) out.push(near[0]);
  }
  return out;
}
