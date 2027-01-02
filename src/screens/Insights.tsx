import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { db, today } from '../db';
import { countOutfits, itemTitle, showDate, t, term, useLang, vibeName } from '../i18n';
import { insightsOf, type Insights as Data, type Use } from '../lib/insights';
import { go } from '../nav';
import type { Filters } from '../lib/closet';
import { colorRail, NO_FILTERS } from '../lib/closet';
import { SettingsButton } from '../ui/SettingsButton';
import { Title } from '../ui/Title';
import { leaveFrom } from '../ui/motion';
import { Button, Photo } from '../ui/parts';
import { LazyPhoto } from './Board';
import { useDay } from './Calendar';
import { useFilters } from './Closet';

type By = 'outfits' | 'wears';
const nameOf = (u: Use) => u.item.brand ?? itemTitle(u.item);
const times = (by: By, n: number) => (by === 'outfits' ? t('in_outfits', { x: countOutfits(n) }) : n === 1 ? t('worn_once') : t('worn_times', { n }));
const money = (n: number, currency: string) => new Intl.NumberFormat(document.documentElement.lang === 'he' ? 'he-IL' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: n < 20 ? 1 : 0 }).format(n);
const percent = (n: number, of: number) => Math.round((n / Math.max(1, of)) * 100);

/** What the closet and the calendar say about how the clothes are used. */
export function Insights() {
  useLang();
  const rows = useLiveQuery(async () => ({ items: await db.items.toArray(), outfits: await db.outfits.toArray(), logs: await db.logs.toArray() }));
  const now = today();
  const data = useMemo(() => rows && insightsOf(rows.items, rows.outfits, rows.logs, now), [rows, now]);
  if (!data) return null;
  return (
    <main className="mx-auto max-w-xl pb-32 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between ps-5 pe-3"><Title text={t('insights')} /><SettingsButton /></header>
      {data.items ? <Page data={data} now={now} /> : <p className="px-5 pt-5 text-muted">{t('insights_empty')}</p>}
    </main>
  );
}

function Page({ data, now }: { data: Data; now: string }) {
  const rail = useMemo(() => colorRail(data.use.map((u) => u.item)), [data]);
  const [chosen, setBy] = useState<By>('outfits');
  // Without anything in the calendar there is only one way to look.
  const by = data.loggedDays ? chosen : 'outfits';
  const used = data.use.filter((u) => u[by] > 0);
  const top = [...used].sort((a, b) => b[by] - a[by] || b.outfits - a.outfits).slice(0, 8);
  const idle = data.use.filter((u) => !u[by]);
  return (
    <>
      {data.loggedDays > 0 && (
        <div role="group" aria-label={t('count_by')} className="mx-5 mt-4 inline-flex rounded-full border border-line bg-card p-0.5 text-sm">
          {(['outfits', 'wears'] as const).map((k) => <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={`min-h-11 rounded-full px-4 ${by === k ? 'bg-ink font-semibold text-on-ink' : 'text-muted'}`}>{t(k === 'outfits' ? 'by_outfits' : 'by_wears')}</button>)}
        </div>
      )}
      <Skyline use={data.use} by={by} used={used.length} />

      {top.length > 0 && (
        <Section title={t(by === 'outfits' ? 'most_outfits' : 'most_worn')} note={by === 'outfits' ? t('most_note', { x: [top[0].item.brand, itemTitle(top[0].item)].filter(Boolean).join(', '), n: top[0].outfits, of: data.outfits }) : undefined}>
          <Strip>{top.map((u) => <Piece key={u.item.id} use={u} note={times(by, u[by])} />)}</Strip>
        </Section>
      )}
      {idle.length > 0 && (
        <Section title={t(by === 'outfits' ? 'not_in_outfits' : 'not_worn', { n: idle.length })} note={t(by === 'outfits' ? 'not_in_outfits_note' : 'not_worn_note')}>
          <Strip>{idle.map((u) => <Piece key={u.item.id} use={u} note={by === 'outfits' ? t('try_it') : u.outfits ? times('outfits', u.outfits) : t('in_none')} start={by === 'outfits'} />)}</Strip>
        </Section>
      )}

      <Section title={t('weeks')}><Weeks data={data} now={now} /></Section>

      <Section title={t('main_colors')}>
        <Bars of={data.items} rows={data.colors.slice(0, 6).map(({ key, n }) => ({
          key, n, label: term(key), pick: { colors: [key] },
          fill: rail.find((r) => r.name === key)?.hexes,
        }))} />
      </Section>
      <Section title={t('kinds')}><Bars of={data.items} rows={data.categories.map(({ key, n }) => ({ key, n, label: term(key), pick: { category: key } }))} /></Section>
      {data.vibes.length > 0 && <Section title={t('occasions')}><Bars of={data.outfits} rows={data.vibes.slice(0, 6).map(({ key, n }) => ({ key, n, label: vibeName(key) }))} /></Section>}

      <Section title={t('money')}><Money data={data} /></Section>
    </>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="pt-10">
      <h2 className="px-5 font-display text-2xl">{title}</h2>
      {note && <p className="px-5 pt-1 text-muted">{note}</p>}
      <div className="pt-4">{children}</div>
    </section>
  );
}
const Strip = ({ children }: { children: ReactNode }) => <ul className="scroller scroll-px-5 gap-2 px-5">{children}</ul>;

function Piece({ use, note, start }: { use: Use; note: string; /** Opens a new outfit with this piece in it. */ start?: boolean }) {
  const { item } = use;
  return (
    <li className="w-28 shrink-0">
      <button type="button" onClick={(e) => { if (start) return go(`create-with-${item.id}`); leaveFrom(e.currentTarget.querySelector('img'), item.id); go(`item-${item.id}`); }} className="block w-full text-start">
        <span className="block aspect-[4/5] rounded bg-tile p-2"><LazyPhoto id={item.thumbId} /></span>
        <span className="mt-1.5 block truncate text-sm font-semibold">{nameOf(use)}</span>
        <span className={`block truncate text-sm text-muted ${start ? 'underline underline-offset-4' : ''}`}>{note}</span>
      </button>
    </li>
  );
}

/** Every garment is one line in its own colour, as tall as it is used. A finger along it names them. */
function Skyline({ use, by, used }: { use: Use[]; by: By; used: number }) {
  const box = useRef<HTMLDivElement>(null);
  const sorted = useMemo(() => [...use].sort((a, b) => b[by] - a[by]), [use, by]);
  const most = Math.max(1, sorted[0]?.[by] ?? 1);
  const [at, setAt] = useState<number>();
  const touch = (e: React.PointerEvent) => {
    const { left, width } = box.current!.getBoundingClientRect();
    const share = (e.clientX - left) / width;
    setAt(Math.max(0, Math.min(sorted.length - 1, Math.floor((document.documentElement.dir === 'rtl' ? 1 - share : share) * sorted.length))));
  };
  const now = at === undefined ? undefined : sorted[at];
  return (
    <section className="mt-6 bg-tile pt-6 text-on-tile">
      <h2 className="px-5 font-display text-3xl leading-tight">{t(by === 'outfits' ? 'used_outfits' : 'used_worn', { p: percent(used, use.length) })}</h2>
      <p className="px-5 pt-1 opacity-75">{t('used_of', { n: used, of: use.length })}</p>
      <div className="mt-4 flex h-16 items-center gap-3 px-5" aria-live="polite">
        {now ? (
          <button type="button" onClick={() => go(`item-${now.item.id}`)} className="flex min-w-0 items-center gap-3 text-start">
            <span className="size-16 shrink-0"><Photo id={now.item.thumbId} alt="" className="block size-full" /></span>
            <span className="min-w-0"><span className="block truncate font-semibold">{[now.item.brand, itemTitle(now.item)].filter(Boolean).join(', ')}</span><span className="block opacity-75">{now[by] ? times(by, now[by]) : t(by === 'outfits' ? 'in_none' : 'never_worn')}</span></span>
          </button>
        ) : <p className="opacity-75">{t('skyline_hint')}</p>}
      </div>
      <div ref={box} role="img" aria-label={t('used_of', { n: used, of: use.length })} onPointerDown={touch} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') touch(e); }}
        className="mx-5 mt-2 flex h-40 touch-pan-y cursor-crosshair items-end border-b border-on-tile/40">
        {sorted.map((u, n) => (
          <span key={u.item.id} className="flex h-full min-w-0 flex-1 items-end px-[0.4px]">
            <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.45, delay: Math.min(0.25, n * 0.004), ease: [0.2, 0.8, 0.2, 1] }}
              className={`w-full origin-bottom rounded-t-[1.5px] transition-opacity ${at !== undefined && at !== n ? 'opacity-35' : ''}`}
              style={{ height: `${Math.max(1.5, (u[by] / most) * 100)}%`, background: u.item.colors[0]?.hex ?? '#8d8f94' }} />
          </span>
        ))}
      </div>
      <p className="px-5 pb-5 pt-2 text-sm opacity-75">{t(by === 'outfits' ? 'skyline_outfits' : 'skyline_worn')}</p>
    </section>
  );
}

/** Days with an outfit in the calendar, week by week. */
function Weeks({ data, now }: { data: Data; now: string }) {
  const weeks = data.perWeek;
  const start = (n: number) => { const d = new Date(`${now}T12:00`); d.setDate(d.getDate() - 7 * (weeks.length - 1 - n) - 6); return d; };
  if (!data.loggedDays) {
    return (
      <div className="px-5">
        <p className="pb-4 text-muted">{t('weeks_empty')}</p>
        <Button onClick={() => { useDay.setState({ day: now, choosing: true }); go('calendar'); }}>{t('mark_today')}</Button>
      </div>
    );
  }
  return (
    <div className="px-5">
      <p className="pb-3 text-muted">{t('weeks_note', { n: weeks.at(-1)! })}</p>
      <ol className="flex h-32 items-end gap-2 border-b border-line">
        {weeks.map((n, i) => (
          <li key={i} aria-label={`${showDate(start(i))}: ${t('days_of_7', { n })}`} className="flex h-full flex-1 flex-col items-center justify-end">
            <span aria-hidden className="pb-1 text-sm tabular-nums">{n || ''}</span>
            <span aria-hidden className={`w-full max-w-6 rounded-t ${i === weeks.length - 1 ? 'bg-ink' : 'bg-ink/45'}`} style={{ height: `${(n / 7) * 78}%`, minHeight: n ? 0 : 2 }} />
          </li>
        ))}
      </ol>
      <p aria-hidden className="flex justify-between pt-1.5 text-sm text-muted"><span>{start(0).toLocaleDateString(document.documentElement.lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'short' })}</span><span>{t('this_week')}</span></p>
    </div>
  );
}

interface Row { key: string; label: string; n: number; /** Colours of the garments themselves. */ fill?: string[]; pick?: Partial<Filters> }
/** Amounts side by side. Where the closet can show the same clothes, a tap goes there. */
function Bars({ rows, of }: { rows: Row[]; of: number }) {
  const most = Math.max(...rows.map((r) => r.n));
  return (
    <ul className="px-5">
      {rows.map((r) => {
        const body = (
          <>
            <span className="w-32 shrink-0 truncate">{r.label}</span>
            <span className="flex min-w-0 flex-1"><span className={`flex h-5 overflow-hidden rounded-e ${r.fill ? 'outline -outline-offset-1 outline-ink/15' : 'bg-ink/80'}`} style={{ width: `${(r.n / most) * 100}%` }}>{r.fill?.map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}</span></span>
            <span className="w-16 shrink-0 text-end tabular-nums">{r.n} <span className="text-sm text-muted">{percent(r.n, of)}%</span></span>
          </>
        );
        const look = 'flex min-h-11 w-full items-center gap-3 text-start';
        return <li key={r.key}>{r.pick ? <button type="button" className={look} onClick={() => { useFilters.getState().set({ ...NO_FILTERS, ...r.pick }); go('closet'); setTimeout(() => document.getElementById('shelf')?.scrollIntoView(), 60); }}>{body}</button> : <div className={look}>{body}</div>}</li>;
      })}
    </ul>
  );
}

function Money({ data }: { data: Data }) {
  if (!data.priced) return <p className="px-5 text-muted">{t('money_empty')}</p>;
  return (
    <div className="px-5">
      {/* Never added together: there is no exchange rate here. */}
      <p className="flex flex-wrap gap-x-5 text-3xl font-semibold">{data.value.map((v) => <span key={v.currency}>{money(v.sum, v.currency)}</span>)}</p>
      <p className="pt-1 text-muted">{t('money_note', { n: data.priced, of: data.items })}</p>
      <h3 className="pt-6 font-semibold">{t('per_wear')}</h3>
      {!data.perWear.length && <p className="pt-1 text-muted">{t('per_wear_empty')}</p>}
      <ul>
        {data.perWear.slice(0, 5).map((u) => (
          <li key={u.item.id}>
            <button type="button" onClick={() => go(`item-${u.item.id}`)} className="flex min-h-16 w-full items-center gap-3 border-b border-line py-1 text-start">
              <span className="size-13 shrink-0 rounded bg-tile p-1"><LazyPhoto id={u.item.thumbId} /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{nameOf(u)}</span><span className="block text-sm text-muted">{times('wears', u.wears)}</span></span>
              <span className="font-semibold tabular-nums">{money(u.cost, u.item.currency)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
