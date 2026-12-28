import { describe, expect, it } from 'vitest';
import type { CalendarLog, ClothingItem, Outfit } from '../types';
import { insightsOf } from './insights';

const item = (id: string, more: Partial<ClothingItem> = {}) => ({ id, ownership: 'owned', category: 'top', subcategory: 'tshirt', colors: [{ name: 'black', hex: '#111111', ratio: 1 }], seasons: [], styles: [], currency: 'ILS', ...more }) as unknown as ClothingItem;
const outfit = (id: string, itemIds: string[], more: Partial<Outfit> = {}) => ({ id, itemIds, styles: [], seasons: [], ...more }) as unknown as Outfit;
const log = (wornOn: string, itemIds: string[]) => ({ id: wornOn + itemIds.join(), wornOn, itemIds }) as unknown as CalendarLog;

describe('insightsOf', () => {
  const items = [item('a', { price: 300 }), item('b', { price: 90, currency: 'USD' }), item('c'), item('gone', { deletedAt: 1 }), item('wish', { ownership: 'wishlist', price: 999 }), item('new', { draft: true })];
  const r = insightsOf(items, [outfit('1', ['a', 'b']), outfit('2', ['a', 'gone']), outfit('3', ['a'], { deletedAt: 1 })],
    [log('2026-12-28', ['a']), log('2026-12-28', ['a', 'b']), log('2026-12-20', ['a']), log('2026-12-30', ['c'])], '2026-12-28');

  it('counts only clothes and outfits that are really there', () => {
    expect([r.items, r.outfits]).toEqual([3, 2]);
    expect(r.use.map((u) => [u.item.id, u.outfits, u.wears])).toEqual([['a', 2, 2], ['b', 1, 1], ['c', 0, 0]]);
  });
  it('does not take a plan for a wear', () => {
    expect(r.unused.map((u) => u.item.id)).toEqual(['c']);
    expect(r.loggedDays).toBe(2);
  });
  it('splits days into weeks that end today', () => {
    expect(r.perWeek).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
  });
  it('keeps currencies apart and divides price by days worn', () => {
    expect(r.value).toEqual([{ currency: 'ILS', sum: 300 }, { currency: 'USD', sum: 90 }]);
    expect(r.perWear.map((u) => [u.item.id, u.cost])).toEqual([['b', 90], ['a', 150]]);
  });
  it('is quiet on an empty closet', () => {
    const none = insightsOf([], [], [], '2026-12-28');
    expect([none.items, none.unused.length, none.colors.length]).toEqual([0, 0, 0]);
  });
});
