import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { db } from '../db';
import { t } from '../i18n';
import { useModelProgress } from '../lib/bg';
import type { Cut } from '../lib/cloth.worker';
import { addCut, findClothes, retryItem, useCut } from '../lib/upload';
import { setCategory } from './ItemFields';
import { Button, Sheet } from './parts';

/** The item whose photo is being looked at. */
export const useCutSheet = create<{ id?: string }>(() => ({}));

/** Takes the person out of a photo: shows the garments that were found, and one of them becomes the picture of the item. */
export function CutPerson() {
  const { id } = useCutSheet();
  return id ? <Finder key={id} id={id} /> : null;
}

function Finder({ id }: { id: string }) {
  const [found, setFound] = useState<(Cut & { url: string })[] | 'failed'>();
  const [saving, setSaving] = useState(false);
  const [run, setRun] = useState(0);
  const ratio = useModelProgress((s) => s.ratio);
  useEffect(() => {
    let gone = false;
    const urls: string[] = [];
    void (async () => {
      const item = await db.items.get(id);
      if (!item) return;
      const cuts = await findClothes(item);
      if (gone) return;
      setFound(cuts.map((c) => { const url = URL.createObjectURL(c.blob); urls.push(url); return { ...c, url }; }));
    })().catch((e) => { console.warn('Clothes not found', e); if (!gone) setFound('failed'); });
    return () => { gone = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [id, run]);

  const close = () => {
    useCutSheet.setState({ id: undefined });
    // Left without choosing: a photo that has no picture yet gets the usual background removal.
    void db.items.get(id).then((i) => { if (i && !i.imageId && !saving) void retryItem(id); });
  };
  const keep = async (cuts: Cut[]) => {
    setSaving(true);
    for (const [n, cut] of cuts.entries()) {
      const to = n ? await addCut(id, cut) : (await useCut(id, cut), id);
      const item = to && await db.items.get(to);
      // An upper half may be a shirt or a jacket, so that is left to the person.
      if (item && !item.category && cut.garment !== 'top') await setCategory(item, cut.garment);
    }
    useCutSheet.setState({ id: undefined });
  };

  return (
    <Sheet title={t(Array.isArray(found) && found.length ? 'cut_pick' : 'cut_person')} onClose={close}
      footer={Array.isArray(found) && found.length > 1 ? <Button className="w-full" disabled={saving} onClick={() => void keep(found)}>{t('cut_all')}</Button> : undefined}>
      {!found && (
        <div role="status" className="py-10">
          <p className="text-center">{ratio === undefined ? t('cut_working') : t('cut_model', { n: Math.round(ratio * 100) })}</p>
          <div className="mx-auto mt-4 h-1 max-w-60 overflow-hidden bg-line"><div className={`h-full bg-wine ${ratio === undefined ? 'w-full animate-pulse' : ''}`} style={ratio === undefined ? undefined : { width: `${ratio * 100}%` }} /></div>
        </div>
      )}
      {found === 'failed' && <div className="py-6"><p>{t('cut_failed')}</p><Button kind="quiet" className="mt-4" onClick={() => { setFound(undefined); setRun(run + 1); }}>{t('try_again')}</Button></div>}
      {Array.isArray(found) && !found.length && <p className="py-6">{t('cut_none')}</p>}
      {Array.isArray(found) && found.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 pt-3">
          {found.map((c) => (
            <li key={c.garment}>
              <button type="button" disabled={saving} onClick={() => void keep([c])} className="press block w-full text-start">
                <span className="block rounded bg-tile p-3"><img src={c.url} alt="" className="block aspect-[4/5] w-full object-contain" /></span>
                <span className="mt-1.5 block">{t(`garment_${c.garment}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
