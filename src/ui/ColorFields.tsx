import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { updateItem } from '../db';
import { shadeName, t, term } from '../i18n';
import { SWATCH } from '../lib/color';
import { clothsIn, MOST } from '../lib/palette';
import { fits, shadeOf, SHADES, standIn, withShade } from '../lib/shade';
import { COLORS, type ClothingItem, type ColorName, type ItemColor } from '../types';
import { pulse } from './motion';
import { Button, Chip } from './parts';

/** The colours of an item, main one first. One of them is open at a time, and the circles and shades below belong to it. */
export function ColorFields({ item }: { item: ClothingItem }) {
  const { colors } = item;
  const [open, setOpen] = useState(0);
  const [cloths, setCloths] = useState<ItemColor[]>([]);
  useEffect(() => {
    let gone = false;
    void clothsIn(item).then((c) => { if (!gone) setCloths(c); }).catch(() => undefined);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.thumbId, item.processing]);

  const at = Math.min(open, colors.length);
  const now = colors[at] as ItemColor | undefined;
  const shade = shadeOf(item, at);
  const row = useRef<HTMLDivElement>(null);
  // The rows are longer than the screen, so the shade in use is brought into sight when its colour opens.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (on) row.current!.scrollLeft += on.getBoundingClientRect().left - row.current!.getBoundingClientRect().left - (row.current!.clientWidth - on.clientWidth) / 2;
  }, [at, now?.name]);
  const save = (next: ItemColor[]) => void updateItem(item.id, { colors: next, palette: 'hand', shade: undefined });
  /** The shade of the main colour used to be kept beside the colours. Any change moves it into its place. */
  const held = colors.map((c, n) => (n === 0 && item.shade && !c.shade ? { ...c, shade: item.shade } : c));
  const real = (name: ColorName): ItemColor => cloths.find((c) => c.name === name) ?? { name, hex: SWATCH[name], ratio: 0 };
  const choose = (name: ColorName) => {
    if (now?.name === name) return;
    const other = held.findIndex((c) => c.name === name);
    const next = [...held];
    // A colour the item has already changes places with this one.
    if (other >= 0) {
      if (!now) return setOpen(other);
      [next[at], next[other]] = [next[other], next[at]];
    } else {
      const found = real(name);
      // Another name for the same cloth keeps its real colour, and with it the shade.
      next[at] = now && found.hex === SWATCH[name] && !standIn(now.name, now.hex) && fits(name, now.hex) ? { name, hex: now.hex, ratio: now.ratio } : found;
    }
    save(next);
  };
  const add = () => {
    setOpen(colors.length);
    // The next colour the photo shows. When there is none left, the circles wait for a choice.
    const found = cloths.find((c) => !colors.some((x) => x.name === c.name));
    if (found) save([...held, found]);
  };

  return (
    // A fieldset is as wide as what is in it unless told otherwise, and the rows here scroll.
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm text-muted">{t('item_colors')}</legend>
      <div role="group" aria-label={t('item_colors')} className="flex flex-wrap gap-2">
        {colors.map((c, n) => (
          <Chip key={c.name} on={at === n} className="px-3!" onClick={() => setOpen(n)}>
            <span className="size-5 shrink-0 rounded-full border border-line" style={{ background: c.hex }} />{term(c.name)}{n === 0 && colors.length > 1 && <span className="text-sm opacity-60">{t('main_one')}</span>}
          </Chip>
        ))}
        {colors.length < MOST && (at === colors.length && colors.length > 0
          ? <span className="inline-flex min-h-11 items-center rounded border border-dashed border-ink px-3">{t('add_color')}</span>
          : colors.length > 0 && <button type="button" onClick={add} className="press inline-flex min-h-11 items-center gap-1.5 rounded border border-dashed border-line px-3 text-muted"><Plus size={18} />{t('add_color')}</button>)}
      </div>
      <div className="mt-3 grid grid-cols-6 justify-items-center gap-y-1">
        {COLORS.map((c) => (
          <button key={c} type="button" aria-label={term(c)} aria-pressed={now?.name === c} onClick={(e) => { pulse(e.currentTarget.firstElementChild); choose(c); }} className="grid size-11 place-items-center rounded-full">
            <span className={`size-7 rounded-full border border-line ${now?.name === c ? 'outline-2 outline-offset-2 outline-ink' : ''}`} style={{ background: colors.find((x) => x.name === c)?.hex ?? SWATCH[c] }} />
          </button>
        ))}
      </div>
      {now && (
        <div ref={row} role="group" aria-label={t('shade')} className="scroller -mx-5 mt-2 gap-2 px-5">
          {SHADES[now.name].map((s) => (
            <Chip key={s.id} on={shade?.id === s.id} onClick={() => save(held.map((c, n) => (n === at ? withShade(c, s) : c)))}>
              <span className="size-4 shrink-0 rounded-full border border-line" style={{ background: s.hex }} /><span className="whitespace-nowrap">{shadeName(s)}</span>
            </Chip>
          ))}
        </div>
      )}
      {now && at > 0 && (
        <div className="mt-3 flex gap-2">
          <Button kind="quiet" className="flex-1" onClick={() => { save([held[at], ...held.filter((_, n) => n !== at)]); setOpen(0); }}>{t('make_main')}</Button>
          <Button kind="quiet" className="flex-1" onClick={() => { save(held.filter((_, n) => n !== at)); setOpen(at - 1); }}>{t('take_off')}</Button>
        </div>
      )}
    </fieldset>
  );
}
