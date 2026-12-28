import { useLiveQuery } from 'dexie-react-hooks';
import { motion, MotionConfig, useAnimationControls } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { db, DEFAULT_SETTINGS } from './db';
import { setLang, t, useLang } from './i18n';
import { coming, TABS, useRoute, type Route, type Tab } from './nav';
import { Calendar } from './screens/Calendar';
import { Chat } from './screens/Chat';
import { ColorEditor } from './screens/ColorEditor';
import { Create, EditOutfit } from './screens/Create';
import { Closet } from './screens/Closet';
import { Item } from './screens/Item';
import { NewItems } from './screens/NewItems';
import { Outfit, Outfits } from './screens/Outfits';
import { Options } from './screens/Options';
import { useFigureMode } from './ui/LookMode';
import { NavBar } from './ui/NavBar';
import { Title } from './ui/Title';
import { useUpdate } from './ui/useUpdate';
import { AddMenu } from './ui/AddMenu';
import { hasSpot, SPRING } from './ui/motion';
import { ImportSheet } from './ui/Import';
import { isDemo, mustInstallFirst } from './ui/env';
import { Install } from './ui/Install';
import { Toast } from './ui/parts';

/** Tabs run side by side; everything else sits deeper, one step further along. */
const depth = (r: Route) => { const i = TABS.indexOf(r.page as Tab); return i < 0 ? TABS.length : i; };


export function App() {
  useLang();
  const [browsing, setBrowsing] = useState(false);
  const route = useRoute();
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? DEFAULT_SETTINGS);
  const { lang, theme = 'studio' } = settings ?? {};
  const { ready: updateReady, update } = useUpdate(TABS.some((name) => name === route.page) || route.page === 'options');
  const place = 'id' in route ? `${route.page}-${route.id}` : route.page;
  const installing = mustInstallFirst && !browsing;
  // The install page follows the phone's language, before any setting exists.
  useEffect(() => { if (lang && !installing) setLang(lang); }, [lang, installing]);
  const figure = settings?.figure ?? false;
  useLayoutEffect(() => { useFigureMode.setState({ on: figure }); }, [figure]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--color-ground').trim());
  }, [theme]);
  useEffect(() => { if (route.page !== 'closet' && route.page !== 'studio') scrollTo(0, 0); }, [place, route.page]);
  // New pages come from the side they sit on, mirrored in Hebrew.
  const last = useRef({ place, depth: depth(route), from: 0, back: false });
  if (last.current.place !== place) {
    const side = coming.side || Math.sign(depth(route) - last.current.depth) || 1;
    coming.side = 0;
    last.current = { place, depth: depth(route), from: side * (lang === 'he' ? -56 : 56), back: last.current.place.startsWith('outfit-') };
  }
  const { from } = last.current;
  // Back from one outfit, the grid stands still and only that outfit moves.
  const fromLook = route.page === 'studio' && last.current.back;
  const closet = useAnimationControls();
  const onCloset = route.page === 'closet';
  useLayoutEffect(() => {
    if (!onCloset || !from || document.querySelector('[data-tile]') === null) return;
    const flying = [...document.querySelectorAll<HTMLElement>('[data-tile]')].some((el) => hasSpot(el.dataset.tile!));
    if (flying) return;
    closet.set({ x: from, opacity: 0 });
    void closet.start({ x: 0, opacity: 1, transition: SPRING });
  }, [onCloset, from, closet]);
  const started = !!lang;
  // The launch picture leaves once the first screen is drawn.
  useEffect(() => {
    if (!started) return;
    const splash = document.getElementById('splash');
    if (!splash) return;
    const leave = () => { splash.classList.add('done'); setTimeout(() => splash.remove(), 400); };
    splash.onclick = leave;
    const playing = splash.getAnimations({ subtree: true }).map((a) => a.finished);
    void Promise.allSettled([new Promise((r) => setTimeout(r, 250)), ...playing]).then(leave);
  }, [started]);
  if (installing) return <Install onSkip={() => setBrowsing(true)} />;
  if (!lang) return null;
  const withNav = route.page === 'options' || TABS.some((name) => name === route.page);

  return (
    <MotionConfig reducedMotion="user">
      {isDemo && <p ref={(el) => document.documentElement.style.setProperty('--banner', `${el?.offsetHeight ?? 0}px`)} className="bg-ink px-5 pb-2 pt-[max(8px,env(safe-area-inset-top))] text-sm text-on-ink">{t('demo')}</p>}
      {/* The closet stays mounted, so coming back from an item keeps the scroll position. */}
      <motion.div hidden={!onCloset} animate={closet}><KeepScroll on={onCloset}><Closet visible={onCloset} /></KeepScroll></motion.div>
      {!onCloset && (
        <motion.div key={place} initial={((route.page === 'item' || route.page === 'outfit') && hasSpot(route.id)) || fromLook ? false : { x: from, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={SPRING}>
      {route.page === 'calendar' && <Calendar />}
      {route.page === 'chat' && <Chat />}
      {route.page === 'create' && <Create key={route.id} way={route.id} />}
      {route.page === 'edit' && <EditOutfit key={route.id} id={route.id} />}
      {route.page === 'color' && <ColorEditor key={route.id} id={route.id} />}
      {route.page === 'insights' && (
        <main className="px-5 pt-[max(20px,env(safe-area-inset-top))]"><Title text={t(route.page)} /><p className="mt-5 max-w-sm text-muted">{t(`soon_${route.page}`)}</p></main>
      )}
      {route.page === 'studio' && <Outfits />}
      {route.page === 'outfit' && <Outfit key={route.id} id={route.id} />}
      {route.page === 'item' && <Item key={route.id} id={route.id} />}
      {route.page === 'new' && <NewItems />}
      {route.page === 'options' && <Options />}
        </motion.div>
      )}

      {withNav && <NavBar active={TABS.find((name) => name === route.page)} />}
      {withNav && <AddMenu />}
      <ImportSheet />
      <Toast />
      {updateReady && (
        <div className="fixed inset-x-4 top-[max(12px,env(safe-area-inset-top))] z-40 mx-auto flex max-w-md items-center justify-between rounded bg-ink py-1 ps-4 text-on-ink shadow-lg">
          {t('update_ready')}<button type="button" className="min-h-11 px-4 font-semibold underline underline-offset-4" onClick={update}>{t('update')}</button>
        </div>
      )}
    </MotionConfig>
  );
}

let closetScroll = 0;
function KeepScroll({ on, children }: { on: boolean; children: React.ReactNode }) {
  useEffect(() => {
    if (!on) return;
    scrollTo(0, closetScroll);
    const track = () => { closetScroll = scrollY; };
    addEventListener('scroll', track, { passive: true });
    return () => removeEventListener('scroll', track);
  }, [on]);
  return children;
}
