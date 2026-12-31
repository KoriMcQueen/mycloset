import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Heart, ImagePlus, Search, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { db, uid } from '../db';
import { t, term, useLang } from '../i18n';
import { SWATCH } from '../lib/color';
import { addPictures, categoryOf, changePieces, colorAt, findPieces, wishFor } from '../lib/inspo';
import { dress } from '../lib/match';
import { go, goBack } from '../nav';
import { CATEGORIES, COLORS, SUBCATEGORIES, type Category, type ClothingItem, type Inspiration, type Piece } from '../types';
import { FlatLook } from '../ui/FlatLook';
import { SPRING } from '../ui/motion';
import { labelOf, useWearable } from '../ui/Picker';
import { Button, Chip, ChipGroup, IconButton, PageHeader, Photo, Sheet, toast } from '../ui/parts';
import { SaveOutfit } from '../ui/SaveOutfit';

export const usePictures = () => useLiveQuery(async () => (await db.inspirations.toArray()).filter((i) => !i.deletedAt).sort((a, b) => b.createdAt - a.createdAt));

const Files = () => <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void addPictures(files); }} />;

export const AddPictures = () => <label aria-label={t('add_pictures')} className="press grid size-11 shrink-0 place-items-center rounded-full has-[:focus-visible]:outline-2"><ImagePlus size={22} /><Files /></label>;

/** Two columns, every picture in its own shape. The next one goes where there is more room. */
export function Wall({ pictures }: { pictures?: Inspiration[] }) {
  if (!pictures) return null;
  if (!pictures.length) return (
    <section className="px-5 pt-16">
      <h2 className="font-display text-3xl">{t('inspo_empty')}</h2>
      <p className="mt-2 max-w-sm text-muted">{t('inspo_empty_body')}</p>
      <label className="press mt-6 inline-flex min-h-12 items-center gap-2 rounded bg-ink px-5 font-semibold text-on-ink"><ImagePlus size={20} />{t('add_pictures')}<Files /></label>
    </section>
  );
  const columns: { height: number; list: Inspiration[] }[] = [{ height: 0, list: [] }, { height: 0, list: [] }];
  for (const p of pictures) {
    const c = columns[columns[1].height < columns[0].height ? 1 : 0];
    c.list.push(p);
    c.height += 1 / p.ratio + 0.03;
  }
  return (
    <div className="mt-6 flex gap-2 px-2">
      {columns.map((c, n) => (
        <ul key={n} className="flex min-w-0 flex-1 flex-col gap-2">
          {c.list.map((p) => (
            <li key={p.id}>
              <button type="button" aria-label={t('inspo')} onClick={() => go(`inspo-${p.id}`)} style={{ aspectRatio: p.ratio }} className="tile relative block w-full overflow-hidden rounded bg-tile">
                <Photo id={p.thumbId} alt="" className="block size-full object-cover!" />
                {p.outfitId && <span className="absolute end-2 top-2 grid size-7 place-items-center rounded-full bg-ink text-on-ink"><Check size={16} aria-label={t('my_version')} /></span>}
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

type Draft = Piece & { fresh?: boolean };

/** One picture: its clothes are marked, and the closest ones from the closet are put together. */
export function Inspo({ id }: { id: string }) {
  useLang();
  const found = useLiveQuery(async () => ({ row: await db.inspirations.get(id) }), [id]);
  const outfit = useLiveQuery(async () => (found?.row?.outfitId ? await db.outfits.get(found.row.outfitId) : undefined), [found?.row?.outfitId]);
  const all = useWearable();
  const key = useLiveQuery(() => db.settings.get('app'))?.aiKey;
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  if (!found || !all) return null;
  const { row } = found;
  if (!row || row.deletedAt) return <main><PageHeader title={t('inspo')} /></main>;
  const header = <PageHeader title={t('inspo')}><IconButton label={t('delete_picture')} onClick={() => remove()}><Trash2 size={20} /></IconButton></PageHeader>;
  // A picture opens as a picture. Looking for its clothes in the closet is a step of its own.
  if (!finding) return (
    <main className="mx-auto max-w-xl pb-[max(24px,env(safe-area-inset-bottom))]">
      {header}
      <div style={{ aspectRatio: row.ratio }} className="mx-2 overflow-hidden rounded bg-tile"><Photo id={row.imageId} alt={t('inspo')} className="block size-full" /></div>
      <div className="px-5 pt-4"><Button kind="quiet" className="w-full" onClick={() => { setFinding(true); scrollTo(0, 0); }}><Search size={18} />{t('inspo_find')}</Button></div>
    </main>
  );
  const rows = dress(row.pieces, all.filter((i) => i.ownership === 'owned'));
  const worn = [...new Map(rows.flatMap((r) => (r.chosen ? [[r.chosen.id, r.chosen] as const] : []))).values()];
  const mine = outfit && !outfit.deletedAt ? { outfit, items: outfit.itemIds.flatMap((i) => all.find((x) => x.id === i) ?? []) } : undefined;
  const choose = (piece: Piece, itemId: string) => void changePieces(id, (list) => list.map((p) => (p.id === piece.id ? { ...p, itemId } : p.itemId === itemId && itemId ? { ...p, itemId: undefined } : p)));
  function remove() {
    void db.inspirations.update(id, { deletedAt: Date.now() });
    goBack('studio');
    toast(t('inspo_deleted'), () => void db.inspirations.update(id, { deletedAt: undefined }));
  }
  const findAll = async () => {
    if (!img.current || !key) return;
    setBusy(true);
    try {
      const pieces = await findPieces(row, img.current, key);
      if (pieces.length) await changePieces(id, () => pieces); else toast(t('find_none'));
    } catch (e) {
      console.warn(e);
      toast(t('find_failed'));
    }
    setBusy(false);
  };
  const save = ({ fresh, ...piece }: Draft) => {
    setDraft(undefined);
    void changePieces(id, (list) => (fresh ? [...list, piece] : list.map((p) => (p.id === piece.id ? piece : p))));
  };
  return (
    <main className="mx-auto max-w-xl pb-28">
      {header}
      {/* The picture stays in sight while the clothes below it are chosen. */}
      <div className="sticky top-[calc(max(8px,env(safe-area-inset-top))+48px)] z-10 bg-ground pb-2">
        <Marked row={row} img={img} tall={!row.pieces.length} onMark={(x, y) => setDraft({ id: uid(), x, y, category: 'top', subcategory: 'knit', ...colorAt(img.current!, x, y), fresh: true })} onOpen={setDraft} />
      </div>
      {!row.pieces.length && (
        <section className="px-5 pt-3 text-center">
          <p className="mx-auto max-w-xs">{busy ? t('finding') : t('inspo_tap')}</p>
          {key && !busy && <><Button kind="quiet" className="mt-4" onClick={() => void findAll()}><Sparkles size={18} />{t('find_all')}</Button><p className="pt-2 text-sm text-muted">{t('find_all_note')}</p></>}
        </section>
      )}
      <ul>
        {rows.map(({ piece, chosen, options, close }) => (
          <li key={piece.id} className="border-t border-line py-3">
            <div className="flex items-center justify-between gap-2 px-5">
              <button type="button" aria-label={t('change_piece', { x: nameOf(piece) })} onClick={() => setDraft(piece)} className="flex min-h-11 min-w-0 items-center gap-3 text-start">
                <span className="size-6 shrink-0 rounded-full border border-line" style={{ background: piece.hex }} />
                <span className="min-w-0"><span className="block truncate font-semibold leading-tight">{nameOf(piece)}</span>{!close && <span className="block text-sm leading-tight text-muted">{t('no_close')}</span>}</span>
              </button>
              {piece.wishId && all.some((i) => i.id === piece.wishId) ? <button type="button" onClick={() => go(`item-${piece.wishId}`)} className="flex min-h-11 shrink-0 items-center gap-2 text-sm"><Heart size={16} className="fill-current" />{t('in_wishlist')}</button>
                : !close && <Button kind="quiet" className="min-h-11! shrink-0 px-3! text-sm" onClick={() => void wishFor(row, piece)}><Heart size={16} />{t('to_wishlist')}</Button>}
            </div>
            {options.length > 0 && <Options label={nameOf(piece)} options={options} chosen={chosen} onPick={(i) => choose(piece, i.id === chosen?.id ? '' : i.id)} />}
          </li>
        ))}
      </ul>
      {mine && (
        <section className="border-t border-line px-5 pt-5">
          <h2 className="pb-3 font-semibold">{t('my_version')}</h2>
          <button type="button" aria-label={t('my_version')} onClick={() => go(`outfit-${mine.outfit.id}`)} className="block w-1/2 rounded bg-tile p-2"><FlatLook small items={mine.items} layout={mine.outfit.layout} className="aspect-[4/5]" /></button>
        </section>
      )}
      {row.pieces.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-xl border-t border-line bg-ground px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <Button className="w-full" disabled={!worn.length} onClick={() => setSaving(true)}>{t('save_mine')}</Button>
        </div>
      )}
      {draft && <PieceSheet draft={draft} onSave={save} onClose={() => setDraft(undefined)} onRemove={draft.fresh ? undefined : () => { setDraft(undefined); void changePieces(id, (list) => list.filter((p) => p.id !== draft.id)); }} />}
      {saving && <SaveOutfit items={worn} source="canvas" onClose={() => setSaving(false)} onSaved={(outfitId) => { setSaving(false); void db.inspirations.update(id, { outfitId, updatedAt: Date.now() }); }} />}
    </main>
  );
}

const nameOf = (p: Piece) => `${term(p.subcategory)}, ${term(p.color)}`;

function Options({ label, options, chosen, onPick }: { label: string; options: ClothingItem[]; chosen?: ClothingItem; onPick: (i: ClothingItem) => void }) {
  return (
    <ul aria-label={label} className="scroller gap-2 px-5 pt-2">
      {options.map((i) => {
        const on = i.id === chosen?.id;
        return (
          <li key={i.id} className="shrink-0">
            <button type="button" aria-label={labelOf(i)} aria-pressed={on} onClick={() => onPick(i)} className={`press relative block h-30 w-24 rounded bg-tile p-2 transition-opacity ${on ? 'outline-2 -outline-offset-2 outline-ink' : chosen ? 'opacity-60' : ''}`}>
              <Photo id={i.thumbId} alt="" className="block size-full" />
              {on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={SPRING} className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-ink text-on-ink"><Check size={14} /></motion.span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const GLASS = 120;
const ZOOM = 2.6;

/** The picture with a dot on every marked piece. While a finger is down, a magnifier shows what is under it. */
function Marked({ row, img, tall, onMark, onOpen }: { row: Inspiration; img: React.RefObject<HTMLImageElement | null>; tall: boolean; onMark: (x: number, y: number) => void; onOpen: (p: Piece) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number }>();
  const spot = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    const share = (v: number) => Math.max(0, Math.min(1, v));
    return { x: share((e.clientX - b.left) / b.width), y: share((e.clientY - b.top) / b.height) };
  };
  const size = box.current && { w: box.current.clientWidth, h: box.current.clientHeight };
  return (
    <div dir="ltr" ref={box} data-picture style={{ aspectRatio: row.ratio, height: `min(${tall ? 60 : 38}dvh, calc((min(100vw, 576px) - 40px) / ${row.ratio}))` }}
      className="relative mx-auto touch-none select-none bg-tile transition-[height] duration-300"
      onPointerDown={(e) => { if (!img.current || (e.target as Element).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); setAt(spot(e)); }}
      onPointerMove={(e) => { if (at) setAt(spot(e)); }}
      onPointerCancel={() => setAt(undefined)}
      onPointerUp={(e) => { if (!at) return; const p = spot(e); setAt(undefined); onMark(p.x, p.y); }}>
      <Photo id={row.imageId} alt={t('inspo')} onReady={(el) => { img.current = el; }} className="pointer-events-none block size-full rounded" />
      {row.pieces.map((p) => (
        <button key={p.id} type="button" aria-label={t('change_piece', { x: nameOf(p) })} onClick={() => onOpen(p)} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} className="absolute grid size-8 -translate-1/2 place-items-center">
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={SPRING} className="size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45)]" style={{ background: p.hex }} />
        </button>
      ))}
      {at && size && img.current && (
        <span aria-hidden className="pointer-events-none absolute z-20 rounded-full border-3 border-white shadow-xl after:absolute after:left-1/2 after:top-1/2 after:size-2 after:-translate-1/2 after:rounded-full after:border after:border-white after:bg-black/40"
          style={{
            width: GLASS, height: GLASS, left: at.x * size.w - GLASS / 2, top: Math.max(-40, at.y * size.h - GLASS - 28),
            backgroundImage: `url("${img.current.src}")`, backgroundSize: `${size.w * ZOOM}px ${size.h * ZOOM}px`, backgroundOrigin: 'border-box', backgroundRepeat: 'no-repeat',
            backgroundPosition: `${GLASS / 2 - at.x * size.w * ZOOM}px ${GLASS / 2 - at.y * size.h * ZOOM}px`,
          }} />
      )}
    </div>
  );
}

/** What a marked piece is. For a new one, choosing the kind is the last step. */
function PieceSheet({ draft, onSave, onRemove, onClose }: { draft: Draft; onSave: (p: Draft) => void; onRemove?: () => void; onClose: () => void }) {
  const [piece, setPiece] = useState(draft);
  const [category, setCategory] = useState<Category | undefined>(draft.fresh ? undefined : draft.category);
  return (
    <Sheet title={draft.fresh ? t('what_is_it') : nameOf(piece)} onClose={onClose}
      footer={onRemove && <div className="flex gap-2"><Button kind="danger" className="flex-1" onClick={onRemove}>{t('remove')}</Button><Button className="flex-1" onClick={() => onSave(piece)}>{t('save')}</Button></div>}>
      <div className="flex flex-col gap-5 pt-3">
        {/* The colour comes from the picture, so it is there only to be corrected, and before the kind that ends it. */}
        <div role="group" aria-label={t('color')} className="scroller -mx-5 gap-2 px-5">{[draft.color, ...COLORS.filter((c) => c !== draft.color)].map((c) => (
          <Chip key={c} on={piece.color === c} onClick={() => setPiece({ ...piece, color: c, hex: c === draft.color ? draft.hex : SWATCH[c], itemId: undefined })}>
            <span className="size-4 rounded-full border border-line" style={{ background: c === draft.color ? draft.hex : SWATCH[c] }} />{term(c)}
          </Chip>
        ))}</div>
        <ChipGroup label={t('category')}>{CATEGORIES.map((c) => <Chip key={c} on={category === c} onClick={() => setCategory(c)}>{term(c)}</Chip>)}</ChipGroup>
        {category && (
          <ChipGroup label={t('type')}>{SUBCATEGORIES[category].map((s) => (
            <Chip key={s} on={!draft.fresh && piece.subcategory === s} onClick={() => { const next = { ...piece, subcategory: s, category: categoryOf(s), ...(s === piece.subcategory ? {} : { itemId: undefined }) }; if (draft.fresh) onSave(next); else setPiece(next); }}>{term(s)}</Chip>
          ))}</ChipGroup>
        )}
      </div>
    </Sheet>
  );
}
