import { Plus, Sparkles } from 'lucide-react';
import { t } from '../i18n';
import type { ClothingItem } from '../types';
import { Photo } from './parts';
import { useWearable } from './Picker';

/** The four ways to make an outfit, each shown with clothes from the closet. */
export function CreateWays({ onPick }: { onPick: (way: string) => void }) {
  const items = useWearable();
  const pick = (c: ClothingItem['category'], n = 0) => items?.filter((i) => i.category === c)[n];
  const [top, top2, outer, bottom, shoes] = [pick('top'), pick('top', 1), pick('outerwear'), pick('bottom'), pick('shoes')];
  const pic = (i: ClothingItem | undefined, className: string) => i && <Photo id={i.thumbId} alt="" className={`absolute block ${className}`} />;
  const cards = [
    ['free', t('create_free'), <>{pic(outer ?? top, 'left-[14%] top-[10%] h-[72%] w-[40%] -rotate-6')}<span className="absolute right-[12%] top-[14%] h-[74%] w-[36%] rotate-6 border border-dashed border-on-tile/50">{pic(bottom, 'inset-1 size-[calc(100%-8px)]')}</span></>],
    ['rows', t('create_rows'), <>{pic(top2, 'left-[4%] top-[30%] h-[42%] w-[24%] opacity-60')}{pic(top, 'left-[30%] top-[12%] h-[76%] w-[40%]')}{pic(pick('top', 2), 'right-[4%] top-[30%] h-[42%] w-[24%] opacity-60')}</>],
    ['layout', t('create_layout'), <>{pic(top, 'left-[14%] top-[6%] h-[44%] w-[32%]')}<span className="absolute left-[14%] top-[54%] grid h-[42%] w-[32%] place-items-center rounded border border-dashed border-on-tile/50"><Plus size={18} /></span><span className="absolute right-[14%] top-[6%] grid h-[52%] w-[34%] place-items-center rounded border border-dashed border-on-tile/50"><Plus size={18} /></span>{pic(shoes, 'right-[14%] top-[64%] h-[30%] w-[34%]')}</>],
    ['ideas', t('create_ideas'), <>{pic(outer ?? top, 'left-[10%] top-[8%] h-[50%] w-[36%]')}{pic(bottom, 'left-[12%] top-[52%] h-[46%] w-[32%]')}<Sparkles size={40} strokeWidth={1.3} className="absolute right-[18%] top-[28%]" /></>],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-3 pt-4">
      {cards.map(([id, title, art]) => (
        <button key={id} type="button" onClick={() => onPick(id)} className="rounded bg-tile p-3 text-start font-semibold text-on-tile">
          <span aria-hidden dir="ltr" className="relative mb-2 block aspect-[5/4] w-full">{art}</span>{title}
        </button>
      ))}
    </div>
  );
}
