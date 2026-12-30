import { CATEGORIES, COLORS, SUBCATEGORIES, type ClothingItem } from '../types';
import type { Day } from './weather';

const MODEL = 'claude-haiku-5-5';

export interface Turn { role: 'user' | 'assistant'; content: string }
export interface Answer { text: string; looks: ClothingItem[][] }

/** One line per piece. Only words leave the phone, never photos. */
export const closetText = (items: ClothingItem[]) => items.map((i, n) => [
  n + 1, i.category, i.subcategory, i.colors.map((c) => c.name).join('/'), i.brand, i.name, `warmth ${i.warmth}`, i.seasons.join('/'), i.styles.join('/'), i.waterproof && 'waterproof',
].filter(Boolean).join(', ')).join('\n');

const TOOL = {
  name: 'show_outfits',
  description: 'Shows outfits to the person as pictures. Use it whenever you suggest clothes.',
  input_schema: {
    type: 'object',
    properties: {
      message: { type: 'string', description: 'One to three short sentences to the person: why these suit what they asked.' },
      outfits: { type: 'array', maxItems: 3, items: { type: 'object', properties: { items: { type: 'array', items: { type: 'integer' }, description: 'Numbers from the closet list.' } }, required: ['items'] } },
    },
    required: ['message', 'outfits'],
  },
} as const;

/** Keeps only looks made of real pieces that can be worn together. */
export function readAnswer(raw: unknown, items: ClothingItem[]): Answer {
  const blocks = (raw as { content?: { type: string; text?: string; name?: string; input?: { message?: unknown; outfits?: unknown } }[] })?.content;
  if (!Array.isArray(blocks)) throw new Error('ai-format');
  const said = blocks.flatMap((b) => (b.type === 'text' && b.text ? [b.text] : [])).join('\n').trim();
  const call = blocks.find((b) => b.type === 'tool_use' && b.name === TOOL.name)?.input;
  const looks = (Array.isArray(call?.outfits) ? call.outfits : []).slice(0, 3).flatMap((o: { items?: unknown }) => {
    const numbers = Array.isArray(o?.items) ? [...new Set(o.items)] : [];
    const look = numbers.flatMap((n) => (typeof n === 'number' && items[n - 1] ? [items[n - 1]] : []));
    const dressed = look.some((i) => i.category === 'dress') || (look.some((i) => i.category === 'top') && look.some((i) => i.category === 'bottom'));
    return dressed ? [look] : [];
  });
  return { text: typeof call?.message === 'string' && call.message.trim() ? call.message.trim() : said, looks };
}

/** Asks Claude with the person's own key. */
export async function askClaude({ key, items, turns, day, lang, recent, nos }: { key: string; items: ClothingItem[]; turns: Turn[]; day?: Day; lang: 'en' | 'he'; recent: string; nos: string }): Promise<Answer> {
  const system = [
    `You are a personal stylist inside a closet app. Suggest outfits only from the numbered closet below. Answer in ${lang === 'he' ? 'Hebrew, addressing the person in masculine singular' : 'English'}.`,
    'Every outfit has a top and a bottom (or a one-piece), shoes, and outerwear or accessories when they help. Give up to three outfits that differ from each other. Speak briefly and plainly, and be honest when nothing in the closet fits.',
    day ? `Weather: ${day.min} to ${day.max}°C${day.rain ? ', rain likely' : ''}.` : 'The weather is unknown.',
    recent && `Worn in the last week: ${recent}`, nos && `Turned down before: ${nos}`,
    `Closet:\n${closetText(items)}`,
  ].filter(Boolean).join('\n\n');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(60_000),
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: MODEL, max_tokens: 4000, system, tools: [TOOL], messages: turns }),
  });
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'ai-key' : res.status === 429 || res.status === 529 ? 'ai-busy' : res.status === 400 && /credit/i.test(await res.text()) ? 'ai-credit' : `ai-${res.status}`);
  return readAnswer(await res.json(), items);
}

const FIND = {
  name: 'list_clothes',
  description: 'Lists the clothes in the picture.',
  input_schema: {
    type: 'object',
    properties: {
      clothes: {
        type: 'array', maxItems: 14,
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: CATEGORIES.flatMap((c) => SUBCATEGORIES[c] as readonly string[]) },
            color: { type: 'string', enum: COLORS, description: 'Main colour of the cloth.' },
            x: { type: 'number', description: 'Middle of a plain part of the piece, from 0 at the left edge to 1 at the right.' },
            y: { type: 'number', description: 'The same, from 0 at the top to 1 at the bottom.' },
          },
          required: ['kind', 'color', 'x', 'y'],
        },
      },
    },
    required: ['clothes'],
  },
} as const;

/** What is worn in a picture. The answer still has to be checked. */
export async function askPicture(key: string, jpeg: string): Promise<unknown> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(60_000),
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 2000, tools: [FIND],
      system: 'You catalogue outfits for a closet app. Call list_clothes with every garment, pair of shoes, bag and accessory of the outfit. When the same piece appears both folded and worn, list it once, where it is seen best. Leave out plants, books, perfume, bags of shops and text.',
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg } }, { type: 'text', text: 'List the clothes of this outfit.' }] }],
    }),
  });
  if (!res.ok) throw new Error(`ai-${res.status}`);
  return res.json();
}
