import type { ClothingItem, Subcategory } from '../types';

/** Neck opening, as a share of the photo's width and height, measured from the top centre. */
export interface Neck { rx: number; ry: number; v?: boolean }

export interface Fit {
  neck?: Neck;
  /** Half the torso's width, as a share of the photo's width. */
  half?: number;
  sleeveless?: boolean;
  /** Shoulder line, as a share of the photo's height. */
  shoulder?: number;
  /** Outline of one shoe, for photos that show a pair. Points are shares of width and height. */
  shoe?: [number, number][];
  /** Which way the toe points in the photo. */
  toe?: 'left' | 'right';
}

/** Torso half width on the figure. Photos carry no scale, so each type gets a natural one. */
export const TORSO: Partial<Record<Subcategory, number>> = {
  tshirt: 102, polo: 100, shirt: 99, tank: 97, knit: 99, sweatshirt: 105, cardigan: 104,
  jacket: 105, leather: 106, overshirt: 105, blazer: 108, coat: 116, vest: 105,
};

const NECK: Partial<Record<Subcategory, Neck>> = {
  tank: { rx: 0.2, ry: 0.16 }, knit: { rx: 0.1, ry: 0.08 }, sweatshirt: { rx: 0.12, ry: 0.1 },
};
const COLLAR: Neck = { rx: 0.1, ry: 0.13, v: true };

/** Lower numbers sit closer to the skin. */
const ORDER: Partial<Record<Subcategory, number>> = { tshirt: 1, polo: 2, shirt: 3, tank: 4, knit: 5, sweatshirt: 6, cardigan: 7, vest: 8 };
export const layerOf = (i: ClothingItem) => (i.subcategory && ORDER[i.subcategory]) ?? (i.category === 'outerwear' ? 9 : 3);

/** Worn open when something is underneath. */
export const opens = (i: ClothingItem) => i.category === 'outerwear' || i.subcategory === 'cardigan' || i.subcategory === 'shirt';
export const neckOf = (i: ClothingItem): Neck => i.fit?.neck ?? (i.subcategory && NECK[i.subcategory]) ?? COLLAR;
