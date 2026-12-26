import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { countItems, itemTitle, t } from '../i18n';
import { openImport, type PendingImport } from '../lib/backup';
import { Button, Sheet, toast } from './parts';

export const useImport = create<{ pending?: PendingImport }>(() => ({}));

export const isFull = (e: unknown) => e instanceof Error && /quota/i.test(e.name + e.message);

export async function readImportFile(file: File | undefined) {
  if (!file) return;
  try {
    useImport.setState({ pending: await openImport(file) });
  } catch (e) {
    toast(t(e instanceof Error && e.message === 'newer-version' ? 'import_newer' : 'import_bad'));
  }
}

/** Shows what an import file holds before anything is saved. */
export function ImportSheet() {
  const { pending } = useImport();
  return pending ? <ImportReview key={pending.fresh[0]?.id ?? 'none'} pending={pending} /> : null;
}

function ImportReview({ pending }: { pending: PendingImport }) {
  const [chosen, setChosen] = useState(() => new Set(pending.fresh.map((i) => i.id)));
  const [ratio, setRatio] = useState<number>();
  const busy = ratio !== undefined;
  const close = () => { if (!busy) useImport.setState({ pending: undefined }); };
  const save = async () => {
    setRatio(0);
    try {
      const f = await pending.save(chosen, setRatio);
      toast(!chosen.size ? t('import_added') : f ? t('import_partial', { x: countItems(chosen.size - f), f }) : t('import_done', { x: countItems(chosen.size) }));
    } catch (e) {
      toast(t(isFull(e) ? 'full' : 'import_bad'));
    }
    useImport.setState({ pending: undefined });
  };
  const nothing = !pending.fresh.length && !pending.other;
  return (
    <Sheet title={t('import_title')} onClose={close}
      footer={nothing ? <Button className="w-full" onClick={close}>{t('close')}</Button>
        : <Button className="w-full" disabled={busy || (!chosen.size && !pending.other)} onClick={() => void save()}>{busy ? t('import_working', { n: Math.round(ratio * 100) }) : chosen.size ? t('import_add', { x: countItems(chosen.size) }) : t('import_go')}</Button>}>
      <p className="text-muted">{nothing ? t('import_nothing') : t('import_counts', { a: pending.fresh.length, b: pending.existing })}</p>
      {pending.other > 0 && <p className="text-muted">{t('import_other', { n: pending.other })}</p>}
      <ul className="mt-4 grid grid-cols-3 gap-2">
        {pending.fresh.map((i) => (
          <li key={i.id}>
            <button type="button" disabled={busy} aria-pressed={chosen.has(i.id)} aria-label={[i.brand, itemTitle(i)].filter(Boolean).join(' ')}
              onClick={() => setChosen((s) => { const n = new Set(s); if (!n.delete(i.id)) n.add(i.id); return n; })}
              className={`block w-full rounded bg-tile p-2 ${chosen.has(i.id) ? 'outline-2 outline-ink' : 'opacity-40'}`}>
              <PendingPhoto load={() => pending.photo(i.thumbId ?? i.imageId ?? i.originalImageId)} />
              <span className="block truncate text-start text-sm">{i.brand ?? itemTitle(i)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function PendingPhoto({ load }: { load: () => Promise<Blob | undefined> }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let gone = false;
    void load().then((b) => { if (b && !gone) setUrl((made = URL.createObjectURL(b))); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
    // The file does not change while the sheet is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <span className="block aspect-square">{url && <img src={url} alt="" className="size-full object-contain" />}</span>;
}

