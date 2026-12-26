import { useState } from 'react';
import { db, newOutfit } from '../db';
import { t, vibeName } from '../i18n';
import { VIBES, vibeOf, type Vibe } from '../lib/vibe';
import type { ClothingItem, Outfit, Placed } from '../types';
import { FlatLook } from './FlatLook';
import { Button, Chip, ChipGroup, Sheet, toast } from './parts';

/** The last step of making or changing an outfit: see it, choose how it is described, save. */
export function SaveOutfit({ items, layout, source, existing, onClose, onSaved }: {
  items: ClothingItem[]; layout?: Placed[]; source: Outfit['source']; existing?: Outfit; onClose: () => void; onSaved: (id: string) => void;
}) {
  const guess = vibeOf(items);
  const [vibe, setVibe] = useState<Vibe>(existing?.vibe ?? guess);
  const save = async () => {
    // The app's own guess is not stored, so it follows later changes to the clothes.
    const patch = { itemIds: items.map((i) => i.id), layout, vibe: vibe === guess ? undefined : vibe };
    const row = existing ? { ...existing, ...patch, updatedAt: Date.now() } : newOutfit({ ...patch, source });
    await db.outfits.put(row);
    toast(t('outfit_saved'));
    onSaved(row.id);
  };
  return (
    <Sheet title={t('save_outfit')} onClose={onClose} footer={<Button className="w-full" onClick={() => void save()}>{t('save_outfit')}</Button>}>
      <FlatLook items={items} layout={layout} className="mt-3 h-[38dvh] rounded bg-tile" />
      <div className="pt-5">
        <ChipGroup label={t('description')}>{[guess, ...VIBES.filter((v) => v !== guess)].map((v) => <Chip key={v} on={vibe === v} onClick={() => setVibe(v)}>{vibeName(v)}</Chip>)}</ChipGroup>
      </div>
    </Sheet>
  );
}
