import { createContext, useContext, useState } from 'react';
import { db, newOutfit, uid } from '../db';
import { showDay, t, vibeName } from '../i18n';
import { VIBES, vibeOf, type Vibe } from '../lib/vibe';
import { goBack } from '../nav';
import type { ClothingItem, Outfit, Placed } from '../types';
import { FlatLook } from './FlatLook';
import { Button, Chip, ChipGroup, Sheet, done } from './parts';

/** The calendar day an outfit is being made for. It is then put on that day too. */
export const ForDay = createContext<string | undefined>(undefined);

/** The last step of making or changing an outfit: see it, choose how it is described, save. */
export function SaveOutfit({ items, layout, source, existing, onClose, onSaved }: {
  items: ClothingItem[]; layout?: Placed[]; source: Outfit['source']; existing?: Outfit; onClose: () => void; onSaved: (id: string) => void;
}) {
  const day = useContext(ForDay);
  const guess = vibeOf(items);
  const [vibe, setVibe] = useState<Vibe>(existing?.vibe ?? guess);
  const save = async () => {
    // The app's own guess is not stored, so it follows later changes to the clothes.
    const patch = { itemIds: items.map((i) => i.id), layout, vibe: vibe === guess ? undefined : vibe };
    const row = existing ? { ...existing, ...patch, updatedAt: Date.now() } : newOutfit({ ...patch, source });
    if (day) {
      const now = Date.now();
      const log = { id: uid(), wornOn: day, outfitId: row.id, itemIds: row.itemIds, createdAt: now, updatedAt: now };
      await db.transaction('rw', db.outfits, db.logs, async () => { await db.outfits.put(row); await db.logs.add(log); });
      done(t('logged'), () => void db.transaction('rw', db.outfits, db.logs, async () => { await db.logs.delete(log.id); await db.outfits.delete(row.id); }));
      goBack('calendar');
      return;
    }
    await db.outfits.put(row);
    done(t('outfit_saved'));
    onSaved(row.id);
  };
  return (
    <Sheet title={t('save_outfit')} onClose={onClose} footer={<Button className="w-full" onClick={() => void save()}>{day ? t('log_for', { d: showDay(day) }) : t('save_outfit')}</Button>}>
      <FlatLook items={items} layout={layout} className="mt-3 h-[38dvh] rounded bg-tile" />
      <div className="pt-5">
        <ChipGroup label={t('description')}>{[guess, ...VIBES.filter((v) => v !== guess)].map((v) => <Chip key={v} on={vibe === v} onClick={() => setVibe(v)}>{vibeName(v)}</Chip>)}</ChipGroup>
      </div>
    </Sheet>
  );
}
