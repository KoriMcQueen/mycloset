import type { Vibe } from './lib/vibe';
import type { Fit } from './look/fit';

export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'] as const;
export type Category = (typeof CATEGORIES)[number];

export const SUBCATEGORIES = {
  top: ['tshirt', 'polo', 'shirt', 'knit', 'cardigan', 'sweatshirt', 'tank'],
  bottom: ['trousers', 'jeans', 'joggers', 'shorts', 'skirt'],
  dress: ['onePiece', 'jumpsuit'],
  outerwear: ['jacket', 'leather', 'overshirt', 'blazer', 'coat', 'vest'],
  shoes: ['sneakers', 'loafers', 'boots', 'sandals', 'formalShoes'],
  bag: ['backpack', 'tote', 'crossbody'],
  accessory: ['watch', 'belt', 'jewelry', 'hat', 'scarf', 'sunglasses', 'tie'],
} as const satisfies Record<Category, readonly string[]>;
export type Subcategory = (typeof SUBCATEGORIES)[Category][number];

export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export const STYLES = ['casual', 'work', 'evening', 'sport'] as const;
export type Style = (typeof STYLES)[number];

export const COLORS = [
  'black', 'gray', 'white', 'beige', 'brown', 'burgundy', 'red', 'pink',
  'orange', 'yellow', 'olive', 'green', 'lightblue', 'blue', 'navy', 'purple',
] as const;
export type ColorName = (typeof COLORS)[number];

export const CURRENCIES = ['ILS', 'USD', 'EUR', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface ItemColor {
  hex: string;
  name: ColorName;
  ratio: number;
}

export interface Base {
  id: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  importRef?: { source: 'acloset'; key: string };
}

/** Colour corrections made on the item. Amounts run from -100 to 100. */
export interface ColorEdit {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  /** Degrees clockwise: 0, 90, 180 or 270. */
  turn: number;
  /** One colour in the photo and what it is in reality. */
  from?: string;
  to?: string;
}

export interface ClothingItem extends Base {
  ownership: 'owned' | 'wishlist' | 'archived';
  /** Still on the "new items" page, not yet in the closet. */
  draft?: boolean;
  processing: 'queued' | 'working' | 'failed' | 'done';
  imageId?: string;
  originalImageId?: string;
  thumbId?: string;
  /** The photo before colour corrections, kept so they can be changed or taken back. */
  baseImageId?: string;
  edit?: ColorEdit;
  category?: Category;
  subcategory?: Subcategory;
  name?: string;
  /** First entry is the dominant colour. */
  colors: ItemColor[];
  seasons: Season[];
  styles: Style[];
  warmth: number;
  waterproof: boolean;
  brand?: string;
  price?: number;
  currency: Currency;
  purchaseDate?: string;
  rating?: number;
  sortOrder: number;
  tagSource: 'manual' | 'ai';
  /** Hints for dressing the figure. */
  fit?: Fit;
}

/** Raw bytes, because iOS can lose the content of a Blob kept in IndexedDB. */
export interface StoredImage {
  id: string;
  type: string;
  bytes: ArrayBuffer;
}

export interface Outfit extends Base {
  name?: string;
  /** Chosen description. Without it the app works one out. */
  vibe?: Vibe;
  itemIds: string[];
  styles: Style[];
  seasons: Season[];
  source: 'canvas' | 'shuffle' | 'suggested';
  /** Free placement on a 400 x 500 board: middle of each piece, size against its usual one, and degrees. */
  layout?: Placed[];
  previewImageId?: string;
}

export interface Placed { itemId: string; x: number; y: number; scale: number; rotation: number; z: number }

/** A picture of an outfit worth copying, and the clothes marked in it. */
export interface Inspiration extends Base {
  imageId?: string;
  thumbId?: string;
  /** Width against height, so the wall does not jump while pictures load. */
  ratio: number;
  pieces: Piece[];
  /** The outfit made after it. */
  outfitId?: string;
}

export interface Piece {
  id: string;
  /** Where it was tapped, as a share of the picture. */
  x: number;
  y: number;
  category: Category;
  subcategory: Subcategory;
  color: ColorName;
  hex: string;
  /** Chosen from the closet. Empty when left out on purpose, missing while the closest one stands in. */
  itemId?: string;
  /** What was added to the wishlist for it. */
  wishId?: string;
}

export interface CalendarLog extends Base {
  wornOn: string;
  outfitId?: string;
  itemIds: string[];
  occasion?: string;
  weather?: { min: number; max: number; rainMm: number };
  note?: string;
}

export interface Trip extends Base {
  destination: { name: string; lat: number; lon: number };
  startDate: string;
  endDate: string;
  plan: { date: string; outfitId: string }[];
  extras: { label: string; qty: number }[];
  packedKeys: string[];
}

export const THEMES = ['studio', 'mint', 'bordeaux', 'olive', 'leather'] as const;
export type Theme = (typeof THEMES)[number];

export interface Place { name: string; lat: number; lon: number }

export interface Settings {
  id: 'app';
  lang: 'en' | 'he';
  currency: Currency;
  theme?: Theme;
  /** Show outfits on the 3D figure. Otherwise the pieces lie side by side. */
  figure?: boolean;
  lastBackupAt?: number;
  /** The preview's sample closet has fully arrived. */
  demoReady?: boolean;
  /** Where to read the weather. */
  place?: Place;
  /** The person's own Claude API key. Never part of a backup. */
  aiKey?: string;
  /** Looks turned down, newest last. */
  nos?: string[][];
}
