import { CATEGORIES, COLORS, SUBCATEGORIES, type Category, type ColorName, type Subcategory } from '../types';
import type { Wish } from './stylist';

type Thing = Subcategory | Category | ColorName;

/** Everyday words for clothes and colours, in both languages. Hebrew entries are stems, so plurals match too. */
const WORDS: Partial<Record<Thing, string>> = {
  tshirt: 't-?shirts?|tees?|טי ?שירט|טישרט', polo: 'polos?|פולו', shirt: 'button[- ]?(up|down)s?|dress shirts?|shirts?|מכופתר', knit: 'knit(wear|s)?|sweaters?|jumpers?|סריג|סוודר', cardigan: 'cardigans?|קרדיגן',
  sweatshirt: 'sweatshirts?|hoodies?|סווטשירט|קפוצ|הודי', tank: 'tanks?|jerseys?|vests?|גופיי?ה|גופיות', trousers: 'trousers|slacks|chinos|מכנס(י|יים)? אלגנט|מחויט', jeans: "jeans|denim|ג'?ינס", joggers: 'joggers|sweatpants|טרנינג', shorts: 'shorts|קצר(ים)?(?= |$)|שורט',
  leather: 'leather|עור(?= |$)', blazer: 'blazers?|בלייזר', coat: 'coats?|puffer|מעיל', overshirt: 'overshirts?|אוברשירט', jacket: "jackets?|ז'?קט", outerwear: 'outerwear|layers?|עליונית|שכבות',
  sneakers: 'sneakers?|trainers|סניקרס|נעלי ספורט', loafers: 'loafers?|מוקסינ|לואפר', boots: 'boots?|מגפ', belt: 'belts?|חגור', watch: 'watch(es)?|שעון', hat: 'hats?|caps?|כובע', tie: 'ties?|עניב', jewelry: 'jewell?e?ry|necklaces?|bracelets?|תכשיט|שרשרת|צמיד', sunglasses: 'sunglasses|shades|משקפ', bag: 'bags?|תיק', crossbody: 'crossbody',
  black: 'black|שחור', gray: 'gr[ae]y|אפור', white: 'white|לבנ?(?= |$|ה|ים)|לבן', beige: "beige|cream|בז'?(?= |$)|שמנת", brown: 'brown|חומ?(?=ה|ים)|(צבע )חום', burgundy: 'burgundy|wine|בורדו', red: 'red|אדומ?|אדום', pink: 'pink|ורוד', orange: 'orange|כתומ?|כתום',
  yellow: 'yellow|צהוב', olive: 'olive|זית', green: 'green|ירוק', cyan: 'cyan|turquoise|teal|aqua|טורקיז|ציאן|תורכיז', lightblue: 'light blue|sky blue|תכלת', navy: 'navy|כחול כהה|נייבי', blue: 'blue|כחול', purple: 'purple|סגול',
};
const ALL: Thing[] = [...CATEGORIES, ...CATEGORIES.flatMap((c) => SUBCATEGORIES[c] as readonly Subcategory[]), ...COLORS];
const START = '(?:^|[\\s,.!?:"(־-])[ובלהכמש]{0,2}';
const finders = ALL.flatMap((thing) => (WORDS[thing] ? [{ thing, at: new RegExp(`${START}(?:${WORDS[thing]})`, 'gi') }] : []));
const has = (text: string, words: string) => new RegExp(`(?:^|[^a-z])(?:${words})(?![a-z])`, 'i').test(text);
const NOT = /(?:בלי|ללא|לא|without|no|not|except|חוץ מ|anything but)[\s-]*(?:a |an |the |any |my |את |עם )?(?:(?:מכנסי|חולצת|חולצה|חולצות|נעלי|נעליים|בגדים?|צבע|pants|shoes|clothes|anything)(?: ב?צבע| in)? )?[ובלהכמש]{0,2}$/i;

export interface Heard { wish: Wish; /** Asked for more of the same. */ again: boolean; /** Start from nothing. */ reset: boolean; understood: boolean }

/** Turns a sentence into a wish, on top of what was already asked. Works without a connection. */
export function hear(text: string, before: Wish = {}): Heard {
  const s = ` ${text.replace(/[׳’`]/g, "'").replace(/[״”“]/g, '"').trim()} `;
  const reset = has(s, 'start over|reset|never mind|from scratch') || /מהתחלה|מחדש|תשכח|לא משנה/.test(s);
  const wish: Wish = reset ? {} : { ...before, want: [...(before.want ?? [])], avoid: [...(before.avoid ?? [])] };
  let hits = reset ? 1 : 0;
  const set = (patch: Partial<Wish>) => { Object.assign(wish, patch); hits++; };

  // Leaving the kind of day out keeps the one from before.
  if (has(s, 'date|dates|romantic|girlfriend|wife') || /דייט|רומנטי|חברה שלי|עם אשתי|בת הזוג/.test(s)) set({ date: true, style: undefined, dress: 0 });
  else if (has(s, 'wedding|gala|formal event') || /חתונה|אירוע רשמי|בר מצווה|ברית/.test(s)) set({ style: 'evening', date: false, dress: 1 });
  else if (has(s, 'evening|night out|party|dinner|bar|club') || /ערב|מסיבה|מסעדה|יציאה|לצאת/.test(s)) set({ style: 'evening', date: false, dress: 0 });
  else if (has(s, 'work|office|meeting|interview|business') || /עבודה|משרד|פגישה|ראיון|עסקי/.test(s)) set({ style: 'work', date: false, dress: has(s, 'interview') || /ראיון/.test(s) ? 1 : 0 });
  else if (has(s, 'gym|workout|training|sporty|run') || /אימון|ספורט(?!יבי שיק)|חדר כושר|ריצה/.test(s)) { if (!/נעלי ספורט/.test(s)) set({ style: 'sport', date: false, dress: 0 }); }
  else if (has(s, 'casual|friends|weekend|relaxed|errands|everyday') || /יומיומי|חברים|קז'ואל|סופ"?ש|נוח|סידורים|זרוק/.test(s)) set({ style: 'casual', date: false, dress: 0 });

  if (has(s, 'less (formal|dressy)|too (formal|dressy|elegant)|dress(ed)? down|more casual') || /פחות (רשמי|אלגנטי|חגיגי)|לא (יותר )?(מדי )?(רשמי|אלגנטי)|(רשמי|אלגנטי|חגיגי) מדי/.test(s)) set({ dress: (before.dress ?? 0) - 1 });
  else if (has(s, 'more (formal|elegant|dressy)|dress(ed)? up|smarter|too casual|fancier|elegant') || /יותר (רשמי|אלגנטי|חגיגי|יפה)|(רשמי|אלגנטי|חגיגי)/.test(s)) set({ dress: (reset ? 0 : before.dress ?? 0) + 1 });

  if (has(s, "too (hot|warm)|i'?m hot|lighter|cooler|less warm|something light") || /חם לי|חם מדי|פחות חם|קליל|יותר קל|קל יותר|קריר יותר|דק יותר/.test(s)) set({ heat: Math.max(-2, (before.heat ?? 0) - 1) });
  else if (has(s, "too cold|i'?m cold|warmer|it'?s cold|freezing|cozy") || /קר לי|קר מדי|חם יותר|יותר חם|קר בחוץ|קפוא|מחמם/.test(s)) set({ heat: Math.min(2, (before.heat ?? 0) + 1) });

  if (has(s, 'tomorrow') || /מחר/.test(s)) set({ tomorrow: true });
  else if (has(s, 'today') || /היום/.test(s)) set({ tomorrow: false });

  let rest = s;
  for (const { thing, at } of finders) {
    for (const m of rest.matchAll(at)) {
      const no = NOT.test(s.slice(0, m.index + 1)) || NOT.test(s.slice(Math.max(0, m.index - 26), m.index + (m[0].match(/^[\s,.!?:"(־-][ובלהכמש]{0,2}/)?.[0].length ?? 1)));
      wish.want = (wish.want ?? []).filter((w) => w !== thing);
      wish.avoid = (wish.avoid ?? []).filter((w) => w !== thing);
      (no ? wish.avoid : wish.want).push(thing);
      hits++;
      // "Navy" is not also "blue", and an overshirt is not also a shirt.
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  const again = has(s, 'another|other|else|more ideas|different|again|next') || /עוד|אחר|משהו שונה|הבא/.test(s);
  return { wish, again, reset, understood: hits > 0 || again };
}
