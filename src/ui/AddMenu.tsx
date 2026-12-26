import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarPlus, Camera, FileArchive, Heart, Images, Layers, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { db, today } from '../db';
import { t } from '../i18n';
import { addPhotos } from '../lib/upload';
import { go } from '../nav';
import { isFull, readImportFile } from './Import';
import { Magnetic, SPRING } from './motion';
import { Photo, Sheet, toast } from './parts';
import { useWearable } from './Picker';
import { useDay } from '../screens/Calendar';
import type { ClothingItem } from '../types';

export const useAddMenu = create<{ open: boolean; creating: boolean }>(() => ({ open: false, creating: false }));
const close = () => useAddMenu.setState({ open: false });

/** The round button opens into the menu, and its plus turns into a cross. */
export function AddMenu() {
  const { open, creating } = useAddMenu();
  const currency = useLiveQuery(() => db.settings.get('app'))?.currency ?? 'ILS';
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open]);

  const addFiles = async (list: FileList | null, ownership?: 'wishlist') => {
    const files = [...(list ?? [])];
    close();
    if (!files.length) return;
    go('new');
    try {
      const n = await addPhotos(files, currency, ownership);
      if (n) toast(t('unreadable', { n }));
    } catch (e) {
      if (!isFull(e)) throw e;
      toast(t('full'));
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && <motion.div key="shade" className="fixed inset-0 z-20 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />}
      </AnimatePresence>
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
        <Magnetic className="pointer-events-auto max-w-full">
          <motion.div initial={false} className="relative max-w-full overflow-hidden bg-wine text-on-wine"
            animate={{ width: open ? 340 : 52, height: open ? 'min(520px, calc(100dvh - 90px))' : 52, borderRadius: 26 }} transition={SPRING}>
            <AnimatePresence>
              {open && (
                <motion.div key="menu" className="absolute inset-x-0 top-0 bottom-14 overflow-y-auto px-5 pt-3" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={SPRING}>
                  <Heading>{t('item')}</Heading>
                  <Row icon={<Images size={22} />} title={t('choose_photos')} hint={t('choose_hint')}>
                    <input id="photos" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void addFiles(e.target.files)} />
                  </Row>
                  <Row icon={<Camera size={22} />} title={t('take_photo')}>
                    <input id="camera" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void addFiles(e.target.files)} />
                  </Row>
                  <Row icon={<Heart size={22} />} title={t('add_wishlist')}>
                    <input id="wish" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void addFiles(e.target.files, 'wishlist')} />
                  </Row>
                  <Heading>{t('outfit')}</Heading>
                  <Row icon={<Layers size={22} />} title={t('create_outfit')} onClick={() => useAddMenu.setState({ open: false, creating: true })} />
                  <Row icon={<MessageCircle size={22} />} title={t('ask_stylist')} onClick={() => { close(); go('chat'); }} />
                  <Row icon={<CalendarPlus size={22} />} title={t('add_to_calendar')} onClick={() => { close(); useDay.setState({ day: today(), choosing: true }); go('calendar'); }} />
                  <Heading>{t('import_file')}</Heading>
                  <Row icon={<FileArchive size={22} />} title={t('import_hint')}>
                    <input id="import" type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => { close(); void readImportFile(e.target.files?.[0]); }} />
                  </Row>
                </motion.div>
              )}
            </AnimatePresence>
            <button type="button" aria-expanded={open} aria-label={t(open ? 'close' : 'add_title')} onClick={() => useAddMenu.setState({ open: !open })}
              className="absolute bottom-0 left-1/2 grid size-13 -translate-x-1/2 place-items-center rounded-full -outline-offset-4 focus-visible:outline-white">
              <motion.span initial={false} animate={{ rotate: open ? 135 : 0 }} transition={SPRING}><Plus size={26} /></motion.span>
            </button>
          </motion.div>
        </Magnetic>
      </div>
      {creating && <CreateSheet onClose={() => useAddMenu.setState({ creating: false })} />}
    </>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="pb-0.5 pt-2 text-sm text-on-wine/75">{children}</h2>;

function Row({ icon, title, hint, onClick, children }: { icon: ReactNode; title: string; hint?: string; onClick?: () => void; children?: ReactNode }) {
  const look = 'press relative flex min-h-13 w-full items-center gap-4 rounded text-start has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white';
  const body = <>{icon}<span><span className="block font-semibold leading-tight">{title}</span>{hint && <span className="block text-sm leading-tight text-on-wine/80">{hint}</span>}</span>{children}</>;
  return onClick ? <button type="button" onClick={onClick} className={look}>{body}</button> : <label className={look}>{body}</label>;
}

/** The four ways to make an outfit, each shown with clothes from the closet. */
function CreateSheet({ onClose }: { onClose: () => void }) {
  const items = useWearable();
  const pick = (c: ClothingItem['category'], n = 0) => items?.filter((i) => i.category === c)[n];
  const way = (id: string) => { onClose(); go(`create-${id}`); };
  const [top, top2, outer, bottom, shoes] = [pick('top'), pick('top', 1), pick('outerwear'), pick('bottom'), pick('shoes')];
  const pic = (i: ClothingItem | undefined, className: string) => i && <Photo id={i.thumbId} alt="" className={`absolute block ${className}`} />;
  const cards = [
    ['free', t('create_free'), <>{pic(outer ?? top, 'left-[14%] top-[10%] h-[72%] w-[40%] -rotate-6')}<span className="absolute right-[12%] top-[14%] h-[74%] w-[36%] rotate-6 border border-dashed border-on-tile/50">{pic(bottom, 'inset-1 size-[calc(100%-8px)]')}</span></>],
    ['rows', t('create_rows'), <>{pic(top2, 'left-[4%] top-[30%] h-[42%] w-[24%] opacity-60')}{pic(top, 'left-[30%] top-[12%] h-[76%] w-[40%]')}{pic(pick('top', 2), 'right-[4%] top-[30%] h-[42%] w-[24%] opacity-60')}</>],
    ['layout', t('create_layout'), <>{pic(top, 'left-[14%] top-[6%] h-[44%] w-[32%]')}<span className="absolute left-[14%] top-[54%] grid h-[42%] w-[32%] place-items-center rounded border border-dashed border-on-tile/50"><Plus size={18} /></span><span className="absolute right-[14%] top-[6%] grid h-[52%] w-[34%] place-items-center rounded border border-dashed border-on-tile/50"><Plus size={18} /></span>{pic(shoes, 'right-[14%] top-[64%] h-[30%] w-[34%]')}</>],
    ['ideas', t('create_ideas'), <>{pic(outer ?? top, 'left-[10%] top-[8%] h-[50%] w-[36%]')}{pic(bottom, 'left-[12%] top-[52%] h-[46%] w-[32%]')}<Sparkles size={40} strokeWidth={1.3} className="absolute right-[18%] top-[28%]" /></>],
  ] as const;
  return (
    <Sheet title={t('create_title')} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3 pt-4">
        {cards.map(([id, title, art]) => (
          <button key={id} type="button" onClick={() => way(id)} className="rounded bg-tile p-3 text-start font-semibold text-on-tile">
            <span aria-hidden dir="ltr" className="relative mb-2 block aspect-[5/4] w-full">{art}</span>{title}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
