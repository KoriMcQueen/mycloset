import { COLORS, type Category, type ClothingItem, type ColorName, type Season, type Style } from '../types';
import { hexToLab } from './color';

export interface Filters {
  query: string;
  category?: Category;
  colors: ColorName[];
  seasons: Season[];
  styles: Style[];
  brands: string[];
  status?: 'available' | 'laundry';
  sort: 'mine' | 'newest' | 'brand' | 'price';
}

export const NO_FILTERS: Filters = { query: '', category: undefined, status: undefined, colors: [], seasons: [], styles: [], brands: [], sort: 'mine' };

const any = <T,>(wanted: T[], has: T[]) => !wanted.length || wanted.some((w) => has.includes(w));

/** Within one group any choice matches; every group must match. */
export function filterItems(items: ClothingItem[], f: Filters, label: (i: ClothingItem) => string) {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter((i) => {
      if (f.category && i.category !== f.category) return false;
      if (f.status && (f.status === 'laundry') !== i.manualLaundry) return false;
      if (!any(f.colors, i.colors.map((c) => c.name))) return false;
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
  return COLORS.filter((c) => groups.has(c)).map((name) => ({
    name,
    hexes: groups.get(name)!.map((h) => [hexToLab(h)[0], h] as const).sort((a, b) => b[0] - a[0]).map(([, h]) => h),
  }));
}
