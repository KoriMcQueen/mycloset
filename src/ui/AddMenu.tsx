import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarPlus, Camera, ImagePlus, FileArchive, Heart, Images, Layers, MessageCircle, Plus } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { db, today } from '../db';
import { t } from '../i18n';
import { addPictures } from '../lib/inspo';
import { addPhotos } from '../lib/upload';
import { go } from '../nav';
import { isFull, readImportFile } from './Import';
import { Magnetic, SPRING } from './motion';
import { CreateWays } from './CreateWays';
import { Sheet, toast } from './parts';
import { useView } from '../screens/Outfits';
import { useDay } from '../screens/Calendar';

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

  const addInspiration = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    close();
    if (!files.length) return;
    useView.setState({ side: 'inspo' });
    go('studio');
    await addPictures(files);
  };

  return (
    <>
      <AnimatePresence>
        {open && <motion.div key="shade" className="fixed inset-0 z-20 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />}
      </AnimatePresence>
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
        <Magnetic className="pointer-events-auto max-w-full">
          <motion.div initial={false} className="relative max-w-full overflow-hidden bg-wine text-on-wine"
            animate={{ width: open ? 340 : 52, height: open ? 'min(574px, calc(100dvh - 90px))' : 52, borderRadius: 26 }} transition={SPRING}>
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
                  <Row icon={<ImagePlus size={22} />} title={t('inspo')} hint={t('inspo_add_hint')}>
                    <input id="inspo" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void addInspiration(e.target.files)} />
                  </Row>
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
      {creating && (
        <Sheet title={t('create_title')} onClose={() => useAddMenu.setState({ creating: false })}>
          <CreateWays onPick={(way) => { useAddMenu.setState({ creating: false }); go(`create-${way}`); }} />
        </Sheet>
      )}
    </>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="pb-0.5 pt-2 text-sm text-on-wine/75">{children}</h2>;

function Row({ icon, title, hint, onClick, children }: { icon: ReactNode; title: string; hint?: string; onClick?: () => void; children?: ReactNode }) {
  const look = 'press relative flex min-h-13 w-full items-center gap-4 rounded text-start has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white';
  const body = <>{icon}<span><span className="block font-semibold leading-tight">{title}</span>{hint && <span className="block text-sm leading-tight text-on-wine/80">{hint}</span>}</span>{children}</>;
  return onClick ? <button type="button" onClick={onClick} className={look}>{body}</button> : <label className={look}>{body}</label>;
}
