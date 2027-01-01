import { COLORS, type Category, type ClothingItem, type ColorName, type Season, type Style } from '../types';
import { hexToLab } from './color';
import { shadeOf, SHADES } from './shade';

export interface Filters {
  query: string;
  category?: Category;
  colors: ColorName[];
  /** Ids of shades, each narrowing its own colour in `colors`. */
  shades: string[];
  seasons: Season[];
  styles: Style[];
  brands: string[];
  sort: 'mine' | 'newest' | 'brand' | 'price';
}

export const NO_FILTERS: Filters = { query: '', category: undefined, colors: [], shades: [], seasons: [], styles: [], brands: [], sort: 'mine' };

const any = <T,>(wanted: T[], has: T[]) => !wanted.length || wanted.some((w) => has.includes(w));

/** A chosen colour matches any item that has it, or with shades chosen only the ones that have it in those. */
function wears(i: ClothingItem, color: ColorName, shades: string[]) {
  const wanted = SHADES[color].filter((s) => shades.includes(s.id));
  if (!wanted.length) return i.colors.some((c) => c.name === color);
  return i.colors.some((c, n) => c.name === color && wanted.includes(shadeOf(i, n)!));
}

/** The shades the closet has of a colour, with how many items are in each. */
export function shadesIn(items: ClothingItem[], color: ColorName) {
  const n = new Map<string, number>();
  for (const i of items) {
    const s = shadeOf(i, i.colors.findIndex((c) => c.name === color));
    if (s) n.set(s.id, (n.get(s.id) ?? 0) + 1);
  }
  return SHADES[color].flatMap((s) => (n.has(s.id) ? [{ ...s, n: n.get(s.id)! }] : []));
}

/** Within one group any choice matches; every group must match. */
export function filterItems(items: ClothingItem[], f: Filters, label: (i: ClothingItem) => string) {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter((i) => {
      if (f.category && i.category !== f.category) return false;
      if (f.colors.length && !f.colors.some((c) => wears(i, c, f.shades))) return false;
      if (!any(f.seasons, i.seasons) || !any(f.styles, i.styles)) return false;
      if (!any(f.brands, i.brand ? [i.brand] : [])) return false;
      const text = label(i).toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => {
      if (f.sort === 'newest') return b.createdAt - a.createdAt;
      if (f.sort === 'brand') return (a.brand ?? '\uffff').localeCompare(b.brand ?? '\uffff') || a.sortOrder - b.sortOrder;
      if (f.sort === 'price') return (b.price ?? -1) - (a.price ?? -1) || a.sortOrder - b.sortOrder;
      return a.sortOrder - b.sortOrder;
    });
}

/** Groups the closet by dominant colour for the colour rail, each group light to dark. */
export function colorRail(items: ClothingItem[]) {
  const groups = new Map<ColorName, string[]>();
  for (const { colors: [main] } of items) if (main) groups.set(main.name, [...(groups.get(main.name) ?? []), main.hex]);
  // A colour that is nowhere the main one still gets its stripe, or there would be no way to ask for it.
  const mains = new Set(groups.keys());
  for (const { colors: [, ...others] } of items) for (const c of others) if (!mains.has(c.name)) groups.set(c.name, [...(groups.get(c.name) ?? []), c.hex]);
  return COLORS.filter((c) => groups.has(c)).map((name) => ({
    name,
    hexes: groups.get(name)!.map((h) => [hexToLab(h)[0], h] as const).sort((a, b) => b[0] - a[0]).map(([, h]) => h),
  }));
}
