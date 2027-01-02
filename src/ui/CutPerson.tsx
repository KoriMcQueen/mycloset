import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { db, deleteItem, purgeDeleted, restoreItem, UNDO_TIME } from '../db';
import { countItems, t } from '../i18n';
import { stopCutting, useModelProgress } from '../lib/bg';
import type { Garment } from '../lib/cloth';
import type { Cut } from '../lib/cloth.worker';
import { addCut, findClothes, retryItem, useCut } from '../lib/upload';
import { go } from '../nav';
import { setCategory } from './ItemFields';
import { Button, Sheet, toast } from './parts';

/** The item whose photo is being looked at. */
export const useCutSheet = create<{ id?: string }>(() => ({}));

/** Takes the person out of a photo: shows the garments that were found, and the chosen ones become items. */
export function CutPerson() {
  const { id } = useCutSheet();
  return id ? <Finder key={id} id={id} /> : null;
}

/** Deletes a new item, with a moment to change one's mind. */
export function dropDraft(id: string, onUndo?: () => void) {
  void deleteItem(id);
  const timer = setTimeout(() => void purgeDeleted(), UNDO_TIME + 500);
  toast(t('deleted'), () => { clearTimeout(timer); void restoreItem(id).then(onUndo); });
}

type Found = Cut & { url: string };

function Finder({ id }: { id: string }) {
  const item = useLiveQuery(() => db.items.get(id), [id]);
  const [found, setFound] = useState<Found[] | 'failed'>();
  const [chosen, setChosen] = useState<Garment[]>([]);
  const [saving, setSaving] = useState(false);
  const [run, setRun] = useState(0);
  const ratio = useModelProgress((s) => s.ratio);
  useEffect(() => {
    let gone = false;
    const urls: string[] = [];
    void (async () => {
      const row = await db.items.get(id);
      if (!row) return;
      const cuts = await findClothes(row);
      if (gone) return;
      setFound(cuts.map((c) => { const url = URL.createObjectURL(c.blob); urls.push(url); return { ...c, url }; }));
      // An item that is in the closet already is one garment. A new photo may hold a whole outfit.
      const own = cuts.find((c) => c.garment === (row.category === 'bottom' ? 'bottom' : row.category === 'dress' ? 'dress' : 'top')) ?? cuts[0];
      setChosen(row.draft ? cuts.map((c) => c.garment) : own ? [own.garment] : []);
    })().catch((e) => { if (gone) return; console.warn('Clothes not found', e); setFound('failed'); });
    return () => { gone = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [id, run]);

  const close = () => {
    useCutSheet.setState({ id: undefined });
    if (!found) stopCutting();
    // A new photo that nothing was taken from is not an item yet, so leaving drops it.
    if (!saving && item?.draft && !item.imageId) dropDraft(id, () => useCutSheet.setState({ id }));
  };
  const remove = () => { useCutSheet.setState({ id: undefined }); if (!found) stopCutting(); dropDraft(id); };
  const whole = () => { useCutSheet.setState({ id: undefined }); void retryItem(id); };
  const keep = async () => {
    if (!Array.isArray(found) || !item) return;
    setSaving(true);
    for (const [n, cut] of found.filter((c) => chosen.includes(c.garment)).entries()) {
      const to = n ? await addCut(id, cut) : (await useCut(id, cut), id);
      const row = to && await db.items.get(to);
      // An upper half may be a shirt or a jacket, so that is left to the person.
      if (row && !row.category && cut.garment !== 'top') await setCategory(row, cut.garment);
    }
    useCutSheet.setState({ id: undefined });
    // The others wait with the new items, where each gets its details.
    if (!item.draft && chosen.length > 1) go('new');
  };

  const cuts = Array.isArray(found) ? found : [];
  return (
    <Sheet title={t(cuts.length ? 'cut_pick' : 'cut_person')} onClose={close}
      footer={(item?.draft || cuts.length > 0) && (
        <div className="flex gap-2">
          {item?.draft && <Button kind="danger" className={cuts.length ? 'px-4!' : 'flex-1'} disabled={saving} onClick={remove}>{cuts.length ? <Trash2 size={20} aria-label={t('delete')} /> : t('delete_it')}</Button>}
          {cuts.length > 0 && <Button className="flex-1" disabled={saving || !chosen.length} onClick={() => void keep()}>{chosen.length ? t('cut_keep', { x: countItems(chosen.length) }) : t('cut_pick')}</Button>}
        </div>
      )}>
      {!found && (
        <div role="status" className="py-10">
          <p className="text-center">{ratio === undefined ? t('cut_working') : t('cut_model', { n: Math.round(ratio * 100) })}</p>
          <div className="mx-auto mt-4 h-1 max-w-60 overflow-hidden bg-line"><div className={`h-full bg-wine ${ratio === undefined ? 'w-full animate-pulse' : ''}`} style={ratio === undefined ? undefined : { width: `${ratio * 100}%` }} /></div>
        </div>
      )}
      {found === 'failed' && <div className="py-6"><p>{t('cut_failed')}</p><Button kind="quiet" className="mt-4" onClick={() => { setFound(undefined); setRun(run + 1); }}>{t('try_again')}</Button></div>}
      {Array.isArray(found) && !found.length && <div className="py-6"><p>{t('cut_none')}</p>{item?.draft && !item.imageId && <Button kind="quiet" className="mt-4" onClick={whole}>{t('cut_whole')}</Button>}</div>}
      {cuts.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 pt-3">
          {cuts.map((c) => {
            const on = chosen.includes(c.garment);
            return (
              <li key={c.garment}>
                <button type="button" aria-pressed={on} disabled={saving} onClick={() => setChosen(on ? chosen.filter((g) => g !== c.garment) : [...chosen, c.garment])} className="press block w-full text-start">
                  <span className={`relative block rounded bg-tile p-3 transition-opacity ${on ? 'outline-2 -outline-offset-2 outline-ink' : 'opacity-55'}`}>
                    <img src={c.url} alt="" className="block aspect-[4/5] w-full object-contain" />
                    <span className={`absolute end-2 top-2 grid size-7 place-items-center rounded-full border ${on ? 'border-ink bg-ink text-on-ink' : 'border-on-tile/50'}`}>{on && <Check size={16} />}</span>
                  </span>
                  <span className="mt-1.5 block">{t(`garment_${c.garment}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
