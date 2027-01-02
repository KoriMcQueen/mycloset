import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { Check, CloudRain, MapPin, MessageCircle, Settings, Shuffle, Sun, ThumbsDown } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { t, useLang, vibeName } from '../i18n';
import { keyOf, propose, type Idea } from '../lib/stylist';
import { vibeOf } from '../lib/vibe';
import { go } from '../nav';
import { Figure } from './Figure';
import { FlatLook } from './FlatLook';
import { useFigureMode } from './LookMode';
import { pulse } from './motion';
import { Button, IconButton } from './parts';
import { PlaceSheet, reasonText, refuseIdea, useCloset, useSettings, useToday, useWeather, wearIdea } from './stylist';
import { BigWord } from './Title';

const COUNT = 12;

/** The top of the closet: ideas for today, one at a time, in front of the day's name. */
export function DayLook({ visible }: { visible: boolean }) {
  const lang = useLang();
  const closet = useCloset();
  const settings = useSettings();
  const now = useToday();
  const days = useWeather(settings?.place);
  const { on: figure } = useFigureMode();
  const [at, setAt] = useState(0);
  const [more, setMore] = useState(false);
  const swiped = useRef(false);
  const [asking, setAsking] = useState(false);
  const { scrollY } = useScroll();
  const drift = useTransform(scrollY, [0, 500], [0, 90]);
  const today = days?.find((d) => d.date === now);
  // Waits for the weather, so the ideas do not change under the finger.
  const ready = !!closet && !!settings && days !== undefined;
  const ideas = useMemo(() => (ready ? propose(closet, { day: today, today: now, seed: now, count: COUNT }) : []), [ready, closet, today, now]);
  if (!closet || !settings) return null;

  const log = closet.logs.filter((l) => l.wornOn === now).at(-1);
  const wornItems = log?.itemIds.flatMap((id) => closet.items.find((i) => i.id === id) ?? []) ?? [];
  const worn: Idea | undefined = log && wornItems.length ? { key: keyOf(wornItems), items: wornItems, outfitId: log.outfitId, score: 0, reasons: [] } : undefined;
  const showWorn = worn && !more;
  const idea = showWorn ? worn : ideas[at % Math.max(1, ideas.length)];
  if (ready && !idea) return null;
  const layout = idea?.outfitId ? closet.outfits.find((o) => o.id === idea.outfitId)?.layout : undefined;
  const show = (n: number) => { setMore(true); setAt((n + ideas.length) % ideas.length); };
  const word = new Date(`${now}T12:00`).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { weekday: 'long' });
  return (
    <section data-top aria-label={t('day_look')} className="relative overflow-hidden bg-tile text-on-tile">
      <div className="absolute inset-x-0 top-[max(6px,env(safe-area-inset-top))] z-10 flex justify-end px-3">
        <button type="button" onClick={() => go('options')} className="press inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold"><Settings size={20} />{t('settings')}</button>
      </div>
      <motion.div style={{ y: drift }} className="absolute inset-x-3 top-[calc(max(6px,env(safe-area-inset-top))+40px)]"><BigWord text={word} /></motion.div>
      <div className={`relative h-[44dvh] max-h-110 ${figure ? 'mt-[max(64px,calc(env(safe-area-inset-top)+50px))]' : 'mt-[calc(max(6px,env(safe-area-inset-top))+36px+min(26vw,150px))]'}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          {idea && (
            <motion.div key={idea.key} className="absolute inset-0" initial={{ opacity: 0, x: lang === 'he' ? -50 : 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: lang === 'he' ? 50 : -50 }} transition={{ type: 'spring', stiffness: 300, damping: 32 }}
              drag={!figure && ideas.length > 1 ? 'x' : false} dragDirectionLock dragSnapToOrigin dragConstraints={{ left: 0, right: 0 }} dragElastic={0.6}
              onDragStart={() => { swiped.current = true; }}
              onDragEnd={(_, info) => {
                setTimeout(() => { swiped.current = false; }, 50);
                if (Math.abs(info.offset.x) < 60 && Math.abs(info.velocity.x) < 400) return;
                show(at + (info.offset.x < 0 ? 1 : -1) * (lang === 'he' ? -1 : 1));
              }}
              onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); } }}>
              {figure ? visible && <Figure outfitId={idea.outfitId ?? `day-${at}`} items={idea.items} className="h-full" /> : <FlatLook items={idea.items} layout={layout} onOpen={(i) => go(`item-${i.id}`)} className="size-full px-3" />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="relative m-2 rounded-lg bg-card p-3 text-ink">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm text-muted">
              {today && <>{today.rain ? <CloudRain size={16} /> : <Sun size={16} />}<bdi dir="ltr" className="tabular-nums">{today.min}–{today.max}°</bdi></>}
              {!settings.place && <button type="button" onClick={() => setAsking(true)} className="-my-3 flex min-h-11 items-center gap-1 underline underline-offset-4"><MapPin size={16} />{t('weather_add')}</button>}
              {settings.place && ready && !today && t('weather_none')}
            </p>
            <h2 className="font-display text-xl leading-tight">{showWorn ? t('wearing_today') : idea && vibeName(vibeOf(idea.items))}</h2>
          </div>
          {!showWorn && ideas.length > 1 && (
            <div className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
              <span dir="ltr" className="tabular-nums">{(at % ideas.length) + 1}/{ideas.length}</span>
              <IconButton label={t('another')} onClick={() => show(at + 1)} className="bg-ground text-ink"><Shuffle size={19} /></IconButton>
            </div>
          )}
        </div>
        {/* Room for two lines, so the closet below does not jump between ideas. */}
        <p className="mt-1 min-h-10 text-sm leading-5 text-muted">{showWorn ? t('wearing_hint') : idea?.reasons.map(reasonText).join(' ')}</p>
        <div className="mt-2 flex items-center gap-2">
          {showWorn ? <Button kind="quiet" className="flex-1" onClick={() => setMore(true)}>{t('see_ideas')}</Button> : (
            <>
              <Button className="flex-1 px-3!" disabled={!idea || idea.key === worn?.key} onClick={(e) => { pulse(e.currentTarget); if (idea) void wearIdea(idea, now).then(() => setMore(false)); }}><Check size={19} />{t('wear_this')}</Button>
              <IconButton label={t('not_for_me')} disabled={!idea} onClick={() => idea && void refuseIdea(idea)} className="size-12! border border-line"><ThumbsDown size={19} /></IconButton>
            </>
          )}
          <button type="button" onClick={() => go('chat')} className="flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-wine px-4 font-semibold text-on-wine"><MessageCircle size={19} />{t('stylist')}</button>
        </div>
      </div>
      {ideas.length > 1 && (
        <div className="relative pb-3 pt-2">
          <h2 className="px-4 pb-2 text-sm font-semibold">{t('more_today')}</h2>
          <div className="scroller scroll-px-3 gap-2 px-3">
            {ideas.map((i, n) => {
              const on = !showWorn && n === at % ideas.length;
              return (
                <button key={i.key} type="button" aria-pressed={on} onClick={() => { show(n); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} className="w-27 shrink-0 text-start">
                  <FlatLook small items={i.items} layout={i.outfitId ? closet.outfits.find((o) => o.id === i.outfitId)?.layout : undefined} className={`aspect-[4/5] w-full rounded bg-card ${on ? 'outline-2 -outline-offset-2 outline-ink' : ''}`} />
                  <span className="mt-1 block truncate text-sm">{vibeName(vibeOf(i.items))}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {asking && <PlaceSheet onClose={() => setAsking(false)} />}
    </section>
  );
}
