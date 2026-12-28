import { ArrowRight, Eye, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db, unpackImage } from '../db';
import { t, useLang } from '../i18n';
import { extractColors } from '../lib/color';
import { isPlain, NO_EDIT, recolor, renderEdit } from '../lib/recolor';
import { saveEdit } from '../lib/upload';
import { goBack } from '../nav';
import type { ColorEdit } from '../types';
import { Button, IconButton, PageHeader, done, toast } from '../ui/parts';

const AMOUNTS = ['brightness', 'contrast', 'saturation', 'warmth', 'tint'] as const;
const TRACK = {
  brightness: 'linear-gradient(to right,#222,#fff)', contrast: 'linear-gradient(to right,#999,#777 50%,#000 50%,#fff)', saturation: 'linear-gradient(to right,#999,#c0392b)',
  warmth: 'linear-gradient(to right,#5b8def,#ddd,#f0a03c)', tint: 'linear-gradient(to right,#3faa6a,#ddd,#c653a8)',
};

/** Brings a photo's colours closer to the real garment. The photo itself is kept, so nothing is lost. */
export function ColorEditor({ id }: { id: string }) {
  useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [base, setBase] = useState<HTMLCanvasElement>();
  const [edit, setEdit] = useState<ColorEdit>(NO_EDIT);
  const [before, setBefore] = useState(false);
  const [state, setState] = useState<'ready' | 'saving' | 'missing'>('ready');
  useEffect(() => {
    let gone = false;
    void (async () => {
      const item = await db.items.get(id);
      const row = item && !item.deletedAt ? await db.images.get(item.baseImageId ?? item.imageId ?? '') : undefined;
      if (!row || !item) return setState('missing');
      const bitmap = await createImageBitmap(unpackImage(row));
      const small = renderEdit(bitmap, NO_EDIT, 640);
      bitmap.close();
      if (gone) return;
      const main = extractColors(small.getContext('2d')!.getImageData(0, 0, small.width, small.height).data)[0]?.hex;
      setEdit({ ...NO_EDIT, from: main, ...item.edit });
      setBase(small);
    })().catch((e) => { console.warn(e); setState('missing'); });
    return () => { gone = true; };
  }, [id]);
  useEffect(() => {
    if (!base) return;
    const frame = requestAnimationFrame(() => { if (canvas.current) renderEdit(base, before ? { ...NO_EDIT, turn: edit.turn } : edit, 640, canvas.current); });
    return () => cancelAnimationFrame(frame);
  }, [base, edit, before]);
  if (state === 'missing') return <main><PageHeader title={t('missing')} /></main>;

  const set = (patch: Partial<ColorEdit>) => setEdit((e) => ({ ...e, ...patch }));
  /** Picks up the photo's own colour under the finger, before any change. */
  const sample = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!base) return;
    const flat = renderEdit(base, { ...NO_EDIT, turn: edit.turn });
    const box = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(box.width / flat.width, box.height / flat.height);
    const x = (e.clientX - box.left - (box.width - flat.width * scale) / 2) / scale;
    const y = (e.clientY - box.top - (box.height - flat.height * scale) / 2) / scale;
    const { data } = flat.getContext('2d')!.getImageData(Math.round(x) - 4, Math.round(y) - 4, 9, 9);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; sum[3]++; }
    if (sum[3]) set({ from: '#' + sum.slice(0, 3).map((v) => Math.round(v / sum[3]).toString(16).padStart(2, '0')).join(''), to: undefined });
  };
  /** What the chosen colour looks like now, so the picker opens on it. */
  const shown = () => {
    if (!edit.from) return '#888888';
    const n = parseInt(edit.from.slice(1), 16);
    const px = new Uint8ClampedArray([n >> 16, (n >> 8) & 255, n & 255, 255]);
    recolor(px, { ...edit, contrast: 0 });
    return '#' + [...px.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const save = async () => {
    setState('saving');
    try {
      await saveEdit(id, edit);
      done(t('color_saved'));
      goBack();
    } catch (e) {
      console.warn(e);
      setState('ready');
      toast(t('full'));
    }
  };
  return (
    <main className="mx-auto max-w-xl pb-6">
      <PageHeader title={t('edit_color')}><button type="button" disabled={isPlain(edit)} onClick={() => setEdit({ ...NO_EDIT, from: edit.from })} className="min-h-11 px-3 underline underline-offset-4 disabled:opacity-40">{t('reset')}</button></PageHeader>
      <div className="sticky top-[calc(52px+env(safe-area-inset-top))] z-10 bg-tile p-4 text-on-tile">
        <canvas ref={canvas} role="img" aria-label={t('photo')} onClick={sample} className="mx-auto block h-[34dvh] w-full cursor-crosshair object-contain" />
        <IconButton label={t('turn')} onClick={() => set({ turn: (edit.turn + 90) % 360 })} className="absolute! bottom-2 start-3 bg-card text-ink"><RotateCw size={19} /></IconButton>
        <button type="button" aria-pressed={before} onPointerDown={() => setBefore(true)} onPointerUp={() => setBefore(false)} onPointerCancel={() => setBefore(false)} onPointerLeave={() => setBefore(false)}
          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') setBefore(true); }} onKeyUp={() => setBefore(false)} onContextMenu={(e) => e.preventDefault()}
          className="absolute bottom-2 end-3 flex min-h-11 select-none items-center gap-2 rounded-full bg-card px-4 text-ink [-webkit-touch-callout:none]"><Eye size={19} />{t('before')}</button>
      </div>
      <section className="px-5 pt-5">
        <h2 className="font-semibold">{t('real_color')}</h2>
        <p className="mt-0.5 text-sm text-muted">{t('real_color_hint')}</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex items-center gap-2"><span className="size-11 rounded-full border border-line" style={{ background: edit.from ?? 'transparent' }} />{t('in_photo')}</span>
          <ArrowRight size={19} className="text-muted rtl:rotate-180" />
          <label className="press relative flex min-h-12 items-center gap-2 rounded-full border border-line bg-card pe-4 ps-1 has-[:focus-visible]:outline-2">
            <span className="size-10 rounded-full border border-line" style={{ background: edit.to ?? shown() }} />{t('in_reality')}
            <input type="color" id="real" value={edit.to ?? shown()} onChange={(e) => set({ to: e.target.value })} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
        </div>
      </section>
      <section className="space-y-1 px-5 pt-6">
        {AMOUNTS.map((k) => (
          <label key={k} className="block">
            <span className="flex justify-between text-sm"><span>{t(k === 'warmth' ? 'warmth_tone' : k)}</span><span className="tabular-nums text-muted" dir="ltr">{edit[k] > 0 ? '+' : ''}{edit[k]}</span></span>
            <input id={k} type="range" dir="ltr" min={-100} max={100} value={edit[k]} onChange={(e) => { const v = +e.target.value; set({ [k]: Math.abs(v) < 4 ? 0 : v }); }} className="tone h-11 w-full" style={{ '--track': TRACK[k] } as React.CSSProperties} />
          </label>
        ))}
      </section>
      <div className="px-5 pt-4"><Button className="w-full" disabled={!base || state === 'saving'} onClick={() => void save()}>{t('save')}</Button></div>
    </main>
  );
}
