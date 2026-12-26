import { ArrowUp, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { today, uid } from '../db';
import { t, term, useLang } from '../i18n';
import { hear } from '../lib/ask';
import { askClaude, type Turn } from '../lib/claude';
import { keyOf, propose, type Idea, type Wish } from '../lib/stylist';
import type { ClothingItem } from '../types';
import { IconButton, PageHeader } from '../ui/parts';
import { IdeaCard, refuseIdea, useCloset, useSettings, useWeather } from '../ui/stylist';

interface Message { id: string; mine: boolean; text: string; ideas?: Idea[]; wornOn?: string }
interface Talk { messages: Message[]; wish: Wish; seen: string[]; busy: boolean }
const EMPTY: Talk = { messages: [], wish: {}, seen: [], busy: false };
/** The talk lasts while the app is open. */
const useTalk = create<Talk>(() => EMPTY);

const dayAfter = (day: string) => { const d = new Date(`${day}T12:00`); d.setDate(d.getDate() + 1); return today(d); };

/** Says back what was understood, so a wrong guess is easy to notice. */
function describe(wish: Wish) {
  const parts = [
    wish.date ? t('for_date') : wish.style && t(`for_${wish.style}`),
    wish.tomorrow && t('for_tomorrow'),
    wish.heat && t(wish.heat > 0 ? 'made_warmer' : 'made_lighter'),
    wish.dress && t(wish.dress > 0 ? 'made_dressier' : 'made_simpler'),
    wish.want?.length && t('made_with', { x: wish.want.map((w) => term(w).toLowerCase()).join(', ') }),
    wish.avoid?.length && t('made_without', { x: wish.avoid.map((w) => term(w).toLowerCase()).join(', ') }),
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}:` : t('for_any');
}

export function Chat() {
  const lang = useLang();
  const closet = useCloset();
  const settings = useSettings();
  const days = useWeather(settings?.place);
  const { messages, wish, seen, busy } = useTalk();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  const now = today();
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [messages.length, busy]);
  // The page keeps to the space above the keyboard, which iOS does not take off the page height.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => { box.current?.style.setProperty('--view', `${view.height}px`); if (view.offsetTop) scrollTo(0, 0); };
    fit();
    view.addEventListener('resize', fit);
    return () => view.removeEventListener('resize', fit);
  }, []);
  // Messages from the app stay clear of the writing row.
  useEffect(() => { const root = document.documentElement; root.style.setProperty('--toast', '132px'); return () => { root.style.removeProperty('--toast'); }; }, []);
  const wornKeys = useMemo(() => new Set(closet?.logs.map((l) => `${l.wornOn}:${[...l.itemIds].sort().join()}`)), [closet]);
  if (!closet || !settings) return null;

  const say = (m: Omit<Message, 'id'>) => useTalk.setState((s) => ({ messages: [...s.messages, { ...m, id: uid() }] }));
  /** The built-in stylist: rules only, no connection needed. */
  const answer = (said: string, note = '') => {
    const heard = hear(said, wish);
    const next = heard.wish;
    const wornOn = next.tomorrow ? dayAfter(now) : now;
    if (!heard.understood) return say({ mine: false, text: [note, t('not_understood')].filter(Boolean).join(' ') });
    const ideas = propose(closet, { wish: next, day: days?.find((d) => d.date === wornOn), today: wornOn, seed: `${wornOn}${JSON.stringify(next)}${seen.length}`, seen: new Set(seen) });
    useTalk.setState({ wish: next, seen: [...seen, ...ideas.map((i) => i.key)] });
    say({ mine: false, text: [note, ideas.length ? describe(next) : t('no_match_wish')].filter(Boolean).join(' '), ideas, wornOn });
  };
  const askAi = async (said: string, key: string) => {
    const ready = closet.items.filter((i) => !i.manualLaundry);
    const number = new Map(ready.map((i, n) => [i.id, n + 1]));
    const turns: Turn[] = [...messages, { mine: true, text: said, ideas: undefined }].slice(-12).map((m) => ({
      role: m.mine ? 'user' as const : 'assistant' as const,
      content: m.text + (m.ideas?.length ? `\n(Shown: ${m.ideas.map((i) => i.items.map((x) => number.get(x.id)).join('+')).join(' | ')})` : ''),
    }));
    // A talk has to open with the person.
    while (turns[0]?.role === 'assistant') turns.shift();
    const names = (ids: string[]) => ids.flatMap((id) => { const i = closet.items.find((x) => x.id === id); return i && i.category !== 'accessory' ? [`${i.colors[0]?.name ?? ''} ${i.subcategory}`.trim()] : []; }).join(' + ');
    const tomorrow = hear(said).wish.tomorrow;
    const wornOn = tomorrow ? dayAfter(now) : now;
    const weekAgo = today(new Date(Date.now() - 7 * 86400e3));
    const { text: reply, looks } = await askClaude({
      key, items: ready, turns, lang, day: days?.find((d) => d.date === wornOn),
      recent: closet.logs.filter((l) => l.wornOn > weekAgo && l.wornOn <= now).map((l) => names(l.itemIds)).join('; '), nos: closet.nos.slice(-8).map(names).join('; '),
    });
    say({ mine: false, text: reply || t('for_any'), wornOn, ideas: looks.map((items: ClothingItem[]) => ({ key: keyOf(items), items, score: 0, reasons: [] })) });
  };
  const send = async (said: string) => {
    if (!said.trim() || busy) return;
    say({ mine: true, text: said.trim() });
    setText('');
    if (!settings.aiKey) return answer(said);
    useTalk.setState({ busy: true });
    try {
      await askAi(said.trim(), settings.aiKey);
    } catch (e) {
      console.warn(e);
      const why = e instanceof Error ? e.message : '';
      answer(said, t(why === 'ai-key' ? 'ai_bad_key' : why === 'ai-busy' ? 'ai_busy' : why === 'ai-credit' ? 'ai_credit' : 'ai_failed'));
    } finally {
      useTalk.setState({ busy: false });
    }
  };
  const quick = ['q_work', 'q_date', 'q_evening', 'q_casual', 'q_sport', 'q_tomorrow'] as const;
  const tune = ['q_other', 'q_warmer', 'q_lighter', 'q_dressier', 'q_simpler'] as const;
  return (
    <main ref={box} className="mx-auto flex h-[calc(var(--view,100dvh)-var(--banner,0px))] max-w-xl flex-col">
      <PageHeader title={t('stylist')}>{messages.length > 0 && <IconButton label={t('start_over')} onClick={() => useTalk.setState(EMPTY)}><RotateCcw size={20} /></IconButton>}</PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-2" role="log" aria-live="polite">
        <Bubble text={t(closet.items.length ? 'chat_hello' : 'empty_title')} />
        {messages.map((m) => (
          <div key={m.id}>
            <Bubble text={m.text} mine={m.mine} />
            {!!m.ideas?.length && (
              <div className="scroller -mx-4 snap-x snap-mandatory scroll-px-4 gap-3 px-4 pb-2">
                {m.ideas.map((idea) => <IdeaCard key={idea.key} idea={idea} wornOn={m.wornOn ?? now} worn={wornKeys.has(`${m.wornOn ?? now}:${idea.key}`)} className="w-[68%] max-w-72 shrink-0 snap-start"
                  onRefuse={() => { void refuseIdea(idea); useTalk.setState((s) => ({ messages: s.messages.map((x) => (x.id === m.id ? { ...x, ideas: x.ideas?.filter((i) => i.key !== idea.key) } : x)) })); }} />)}
              </div>
            )}
          </div>
        ))}
        {busy && <Bubble text={t('thinking')} faint />}
        <div ref={end} />
      </div>
      <div className="border-t border-line pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
        <div className="scroller gap-2 px-4 pb-2">
          {[...(messages.length ? tune : []), ...quick].map((k) => <button key={k} type="button" disabled={busy || !closet.items.length} onClick={() => void send(t(k))} className="min-h-11 shrink-0 rounded-full border border-line bg-card px-4 disabled:opacity-50">{t(k)}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="flex gap-2 px-4">
          <input id="chat" value={text} onChange={(e) => setText(e.target.value)} aria-label={t('chat_placeholder')} placeholder={t('chat_placeholder')} autoComplete="off" enterKeyHint="send" className="field min-w-0 flex-1 rounded-full! px-4!" />
          <button type="submit" aria-label={t('send')} disabled={!text.trim() || busy || !closet.items.length} className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-on-ink disabled:bg-line disabled:text-muted"><ArrowUp size={21} /></button>
        </form>
      </div>
    </main>
  );
}

function Bubble({ text, mine = false, faint = false }: { text: string; mine?: boolean; faint?: boolean }) {
  // The side follows the app's direction, the text its own language.
  return (
    <div className={`my-2 flex ${mine ? 'justify-end' : ''}`}>
      <p dir="auto" className={`max-w-[84%] whitespace-pre-line rounded-2xl px-4 py-2.5 ${mine ? 'bg-ink text-on-ink' : 'bg-card'} ${faint ? 'breathe text-muted' : ''}`}>{text}</p>
    </div>
  );
}
