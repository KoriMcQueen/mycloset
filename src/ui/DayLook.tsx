import { motion, useScroll, useTransform } from 'motion/react';
import { Shuffle } from 'lucide-react';
import { useState } from 'react';
import { today } from '../db';
import { t, useLang } from '../i18n';
import { go } from '../nav';
import { seasonNow } from '../lib/suggest';
import { useLooks } from '../screens/Outfits';
import { Figure } from './Figure';
import { FlatLook } from './FlatLook';
import { useFigureMode } from './LookMode';
import { IconButton } from './parts';
import { BigWord } from './Title';

/** The top of the closet: one look for today, standing in front of the day's name. */
export function DayLook({ visible }: { visible: boolean }) {
  const lang = useLang();
  const looks = useLooks();
  const { on: figure } = useFigureMode();
  const [skip, setSkip] = useState(0);
  const { scrollY } = useScroll();
  const drift = useTransform(scrollY, [0, 500], [0, 130]);
  if (!looks?.length) return null;
  const now = new Date();
  // Clothes only: a watch is for every season and says nothing about the weather.
  const wearable = looks.filter((l) => l.items.every((i) => i.ownership === 'owned' && !i.manualLaundry && (i.category === 'accessory' || i.category === 'shoes' || i.category === 'bag' || !i.seasons.length || i.seasons.includes(seasonNow(now)))));
  const pool = wearable.length ? wearable : looks;
  const seed = [...today(now)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const look = pool[(seed + skip * 7) % pool.length];
  const day = now.toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { weekday: 'long' });
  return (
    <section aria-label={t('day_look')} className="relative h-[min(66dvh,600px)] overflow-hidden bg-tile text-on-tile">
      <motion.div style={{ y: drift }} className="absolute inset-x-3 top-[max(20px,env(safe-area-inset-top))]"><BigWord text={day} /></motion.div>
      {!figure && <FlatLook items={look.items} layout={look.outfit.layout} onOpen={(i) => go(`item-${i.id}`)} className="absolute inset-x-3 bottom-20 top-[calc(max(20px,env(safe-area-inset-top))+min(27vw,150px))]" />}
      {figure && <div className="absolute inset-x-0 bottom-3 top-[max(44px,calc(env(safe-area-inset-top)+24px))]">
        {visible && <Figure key={look.outfit.id} outfitId={look.outfit.id} items={look.items} className="h-full" />}
      </div>}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-3 ps-5">
        <button type="button" onClick={() => go(`outfit-${look.outfit.id}`)} className={`${figure ? 'max-w-[31%]' : 'max-w-[75%]'} pb-1.5 text-start`}>
          <span className="block text-sm">{t('day_look')}</span>
          <span className="block font-display text-xl leading-tight">{look.title}</span>
        </button>
        <IconButton label={t('another')} onClick={() => setSkip(skip + 1)} className="bg-card text-ink shadow-sm">
          <motion.span animate={{ rotate: skip * 180 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}><Shuffle size={19} /></motion.span>
        </IconButton>
      </div>
    </section>
  );
}
