import type { ClothingItem, Outfit, Subcategory } from '../types';
import { hexToLab } from './color';

/** Short descriptions of a whole outfit. */
export const VIBES = [
  'elegant_evening', 'business_formal', 'business_casual', 'smart_casual', 'quiet_elegance', 'modern_classic', 'evening_out',
  'casual_friday', 'cozy_weekend', 'relaxed_weekend', 'everyday_street', 'layered_street', 'varsity_street', 'basketball_street',
  'workwear', 'athleisure', 'sporty_chic', 'easy_summer', 'summer_smart', 'winter_layers',
] as const;
export type Vibe = (typeof VIBES)[number];

/** Reads the kind of occasion from the pieces: what they are, how they layer and how dark they are. */
export function vibeOf(items: ClothingItem[]): Vibe {
  const has = (...s: Subcategory[]) => items.some((i) => i.subcategory && s.includes(i.subcategory));
  const clothes = items.filter((i) => i.category === 'top' || i.category === 'outerwear' || i.category === 'bottom' || i.category === 'dress');
  const light = clothes.reduce((s, i) => s + (i.colors[0] ? hexToLab(i.colors[0].hex)[0] : 50), 0) / Math.max(1, clothes.length);
  const outer = items.some((i) => i.category === 'outerwear');
  const dressy = has('loafers', 'formalShoes', 'boots');

  if (has('jumpsuit')) return 'workwear';
  if (has('onePiece')) return dressy ? 'elegant_evening' : 'easy_summer';
  if (has('tank') && !has('trousers')) return 'basketball_street';
  if (has('shorts')) return has('shirt', 'polo', 'knit') ? 'summer_smart' : 'easy_summer';
  if (has('joggers')) return has('sweatshirt') ? 'athleisure' : has('shirt', 'polo', 'knit', 'cardigan') || outer ? 'sporty_chic' : 'relaxed_weekend';
  if (has('trousers')) {
    if (has('tie') || (has('blazer') && dressy)) return 'business_formal';
    if (has('sweatshirt') && !dressy) return outer ? 'layered_street' : 'relaxed_weekend';
    if (has('coat')) return 'winter_layers';
    if (dressy) {
      if (outer) return light < 34 ? 'elegant_evening' : 'smart_casual';
      if (has('cardigan', 'knit')) return 'quiet_elegance';
      if (has('shirt')) return light < 26 ? 'evening_out' : 'business_casual';
      return has('polo') ? 'evening_out' : 'smart_casual';
    }
    return outer || has('shirt') ? 'modern_classic' : has('polo', 'knit', 'cardigan') ? 'smart_casual' : 'everyday_street';
  }
  if (has('coat')) return 'winter_layers';
  if (has('tie')) return 'smart_casual';
  if (has('jacket', 'leather', 'overshirt') && has('sweatshirt')) return 'varsity_street';
  if (outer) return has('shirt', 'knit') ? 'modern_classic' : 'layered_street';
  if (has('knit', 'cardigan', 'sweatshirt')) return 'cozy_weekend';
  if (has('shirt', 'polo')) return 'casual_friday';
  return 'everyday_street';
}

export const vibeFor = (outfit: Outfit, items: ClothingItem[]): Vibe => outfit.vibe ?? vibeOf(items);
